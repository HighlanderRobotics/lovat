<script lang="ts">
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { tick, untrack } from 'svelte';
	import {
		Avatar,
		Button,
		Combobox,
		IconButton,
		Dialog,
		TextField,
		NumberField,
		SearchField,
		Select,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import ScoutingDesktop from './desktop/ScoutingDesktop.svelte';
	import Page from '#lib/shared/workspace/Page.svelte';
	import {
		copy,
		validateShifts,
		type FormShift,
	} from '#lib/features/forms/domain.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import { lovatAPI, raise } from '#lib/api/client.ts';
	import {
		addScouter,
		getScouts,
		scouterScheduleQuery,
	} from '#lib/api/endpoints.ts';
	let { session, onaction, desktop = false }: FeaturePageProps = $props();
	let shifts = $state<FormShift[]>([]),
		editing = $state<FormShift>(),
		people = $state<{ id: string; name: string }[]>([]),
		error = $state(''),
		notice = $state(''),
		loading = $state(false),
		dirty = $state(false);
	type Scouter = { id: string; name: string };
	// The API encodes stations as team1–team6 in red-first order.
	const stations = ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'];
	const stationPairs = [
		['B1', 'R1'],
		['B2', 'R2'],
		['B3', 'R3'],
	];
	const visibleStations = stationPairs.flat();
	const peopleById = $derived(
		new Map(people.map((person) => [person.id, person])),
	);
	const desktopStations = ['B1', 'B2', 'B3', 'R1', 'R2', 'R3'];
	const stationLabels = [
		'Blue 1',
		'Blue 2',
		'Blue 3',
		'Red 1',
		'Red 2',
		'Red 3',
	];
	let shiftQuery = $state('');
	let shiftFilter = $state<'all' | 'gaps'>('all');
	const shiftOptions = [
		{ value: 'all', label: 'All matches' },
		{ value: 'gaps', label: 'Unassigned positions' },
	];
	const matchedShifts = $derived(
		shifts.filter((shift) => {
			const search = shiftQuery.trim().toLowerCase();
			return (
				(shiftFilter === 'all' ||
					desktopStations.some((station) => !shift.slots[station]?.length)) &&
				(!search ||
					[
						shift.name,
						'Q' + shift.start,
						'Q' + shift.end,
						...Object.values(shift.slots)
							.flat()
							.map((id) => peopleById.get(id)?.name ?? ''),
					].some((term) => term.toLowerCase().includes(search)))
			);
		}),
	);
	const openPositions = $derived(
		matchedShifts.reduce(
			(count, shift) =>
				count +
				desktopStations.filter((station) => !shift.slots[station]?.length)
					.length,
			0,
		),
	);
	function shiftRange(shift: FormShift) {
		return (
			'Q' + shift.start + (shift.end === shift.start ? '' : '–Q' + shift.end)
		);
	}
	let pickerStation = $state<string>();
	let picker = $state<HTMLDivElement>();

	async function openPicker(station: string) {
		pickerStation = station;
		await tick();
		picker?.querySelector('input')?.focus();
	}

	async function pickScouter(id: string | null, station: string) {
		if (!id) return;
		assign(id, station);
		pickerStation = undefined;
		await tick();
		document
			.querySelector<HTMLButtonElement>(`[data-add-shift-station="${station}"]`)
			?.focus();
	}
	let adding = $state(false);
	let savingScouter = $state(false);
	let scouterName = $state('');
	let pool = $state<string[]>([]);
	async function addToPool() {
		const name = scouterName.trim();
		if (!editable || !name || savingScouter) return;
		savingScouter = true;
		error = '';
		try {
			const existing = people.find(
				(person) => person.name.toLowerCase() === name.toLowerCase(),
			);
			const person =
				existing ??
				(session.data.kind === 'api'
					? await addScouter(name)
					: { id: crypto.randomUUID(), name });
			if (!existing && session.data.kind === 'mock') {
				const added = loadDraft<typeof people>(
					'demo',
					'scouter-directory:added',
					[],
				);
				const failure = saveDraft('demo', 'scouter-directory:added', [
					...added,
					person,
				]);
				if (failure) throw new Error(failure);
			}
			if (!existing) people = [...people, person];
			assign(person.id, 'unassigned');
			adding = false;
			scouterName = '';
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Could not add scouter.';
		} finally {
			savingScouter = false;
		}
	}
	let dragged = $state<{ id: string; name: string; x: number; y: number }>();
	let target = $state<string>();
	function assign(id: string, station: string) {
		if (!editing || !editable) return;
		for (const slot of stations) {
			editing.slots[slot] = (editing.slots[slot] ?? []).filter(
				(value) => value !== id,
			);
		}
		if (stations.includes(station))
			editing.slots[station] = [...editing.slots[station], id];
		pool = [
			...pool.filter((value) => value !== id),
			...(station === 'unassigned' ? [id] : []),
		];
	}
	$effect(() => {
		void editing?.id;
		untrack(() => {
			pool = [];
			pickerStation = undefined;
			adding = false;
			scouterName = '';
		});
	});
	function moveScout(event: PointerEvent) {
		if (!dragged) return;
		dragged.x = event.clientX;
		dragged.y = event.clientY;
		target = document
			.elementFromPoint(event.clientX, event.clientY)
			?.closest<HTMLElement>('[data-shift-station]')?.dataset.shiftStation;
	}
	function dragScout(
		event: PointerEvent,
		person: { id: string; name: string },
	) {
		if (!editable || event.button !== 0) return;
		(event.currentTarget as HTMLElement | null)?.setPointerCapture(
			event.pointerId,
		);
		dragged = { ...person, x: event.clientX, y: event.clientY };
		moveScout(event);
	}
	function clearDrag() {
		dragged = undefined;
		target = undefined;
	}
	function dropScout(event: PointerEvent) {
		moveScout(event);
		if (dragged && target) assign(dragged.id, target);
		clearDrag();
	}

	const admin = $derived(session.user?.role === 'admin'),
		editable = $derived(admin && !loading);
	const partition = $derived(
		session.data.kind === 'mock'
			? 'demo'
			: `${session.user?.team}:${session.user?.email}`,
	);
	const key = $derived(`standard-scouting:${session.event?.id}`);
	let generation = 0;
	let serverHash = '';
	let saving = $state(false);
	$effect(() => {
		const event = session.event?.id;
		untrack(() => {
			if (!event) return;
			const id = ++generation;
			loading = true;
			void (async () => {
				try {
					if (session.data.kind === 'mock') {
						const archived = loadDraft<typeof people>(
							'demo',
							'scouter-directory:archive',
							[],
						);
						people = [
							...(await session.data.listScouters()),
							...loadDraft<typeof people>(
								'demo',
								'scouter-directory:added',
								[],
							),
						].filter((person) => !archived.some((row) => row.id === person.id));
						if (id !== generation) return;
						shifts = loadDraft<FormShift[]>(
							partition,
							`${key}:draft`,
							loadDraft(partition, key, []),
						);
					} else {
						const [roster, plan] = await Promise.all([
							getScouts(),
							scouterScheduleQuery(event).fn(),
						]);
						if (id !== generation) return;
						people = roster;
						serverHash = plan.hash;
						shifts = plan.shifts.map((shift, index) => ({
							id: shift.id ?? String(index),
							name: `Shift ${index + 1}`,
							level: 'qualification',
							start: shift.start,
							end: shift.end,
							slots: Object.fromEntries(
								stations.map((s, i) => [s, shift.teams[i].map((p) => p.id)]),
							),
						}));
					}
				} catch (e) {
					if (id === generation)
						error = e instanceof Error ? e.message : 'Could not load shifts.';
				} finally {
					if (id === generation) loading = false;
				}
			})();
		});
		return () => {
			generation++;
		};
	});
	function stage(next: FormShift[]) {
		if (!editable) return;
		const issue = validateShifts(next, 'match');
		if (issue) {
			error = issue;
			return;
		}
		shifts = next;
		dirty = true;
		editing = undefined;
		error = saveDraft(partition, `${key}:draft`, next) ?? '';
	}
	function create() {
		const start = Math.max(0, ...shifts.map((s) => s.end)) + 1;
		editing = {
			id: crypto.randomUUID(),
			name: `Shift ${shifts.length + 1}`,
			level: 'qualification',
			start,
			end: start,
			slots: {},
		};
	}
	function duplicate(shift: FormShift) {
		const start = Math.max(0, ...shifts.map((row) => row.end)) + 1;
		editing = {
			...copy(shift),
			id: crypto.randomUUID(),
			name: shift.name + ' copy',
			start,
			end: start + shift.end - shift.start,
		};
	}

	function fillOpenStations() {
		if (!editable || !people.length) return;
		const counts = new Map(people.map((person) => [person.id, 0]));
		for (const shift of shifts) {
			for (const id of Object.values(shift.slots).flat()) {
				counts.set(id, (counts.get(id) ?? 0) + shift.end - shift.start + 1);
			}
		}
		const next = shifts.map((shift) => {
			const result = copy(shift);
			const used = new Set(Object.values(result.slots).flat());
			for (const station of stations) {
				if (result.slots[station]?.length) continue;
				const person = people
					.filter(({ id }) => !used.has(id))
					.sort(
						(a, b) =>
							(counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0) ||
							a.name.localeCompare(b.name),
					)[0];
				if (!person) continue;
				result.slots[station] = [person.id];
				used.add(person.id);
				counts.set(
					person.id,
					(counts.get(person.id) ?? 0) + shift.end - shift.start + 1,
				);
			}
			return result;
		});
		stage(next);
	}

	function autoAssign() {
		if (!editable || !people.length) return;
		const counts = new Map(people.map((person) => [person.id, 0]));
		const next = shifts.map((shift) => {
			const used = new Set<string>();
			return {
				...copy(shift),
				slots: Object.fromEntries(
					stations.map((station) => {
						const selected = people
							.filter((p) => !used.has(p.id))
							.sort(
								(a, b) =>
									counts.get(a.id)! - counts.get(b.id)! ||
									a.name.localeCompare(b.name),
							)[0];
						if (!selected) return [station, []];
						used.add(selected.id);
						counts.set(
							selected.id,
							counts.get(selected.id)! + (shift.end - shift.start + 1),
						);
						return [station, [selected.id]];
					}),
				),
			};
		});
		stage(next);
	}
	async function save() {
		if (!editable) return;
		const issue = validateShifts(shifts, 'match');
		if (issue) {
			error = issue;
			return;
		}
		saving = true;
		try {
			if (session.data.kind === 'api') {
				const body = {
					expectedHash: serverHash,
					shifts: shifts.map((shift) => ({
						uuid: shift.id,
						startMatchOrdinalNumber: shift.start,
						endMatchOrdinalNumber: shift.end,
						...Object.fromEntries(
							stations.map((station, index) => [
								'team' + (index + 1),
								shift.slots[station] ?? [],
							]),
						),
					})),
				};
				const response = await lovatAPI.put(
					'/v1/manager/tournament/' +
						encodeURIComponent(session.event!.id) +
						'/scoutershifts',
					body,
				);
				if (!response.ok) raise(response, 'Could not save the event plan.');
				serverHash = response.json<{ hash: string }>().hash;
			}
			error = saveDraft(partition, key, shifts) ?? '';
			if (!error) {
				saveDraft(partition, `${key}:draft`, shifts);
				dirty = false;
				notice =
					session.data.kind === 'api'
						? 'Event shift plan saved for your team.'
						: 'Event shift plan saved on this device.';
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save the event plan.';
		} finally {
			saving = false;
		}
	}
</script>

{#if desktop}
	<ScoutingDesktop
		title="Manage scouting assignments"
		active="Schedule"
		{onaction}
	>
		{#snippet actions()}
			{#if admin}
				<IconButton
					label="Auto assignment"
					variant="tertiary"
					disabled={!editable || !people.length}
					onclick={fillOpenStations}
				>
					{#snippet icon()}<Icon name="auto_fix_high" />{/snippet}
				</IconButton>
				<Button disabled={!editable || !dirty || saving} onclick={save}
					>{saving ? 'Saving…' : 'Save assignments'}</Button
				>
			{/if}
		{/snippet}
		<div class="scout-tools">
			<div class="scout-search">
				<SearchField
					label="Search shifts"
					placeholder="All shifts"
					bind:value={shiftQuery}
				/>
			</div>
			<Select
				label="Match filter"
				items={shiftOptions}
				bind:value={
					() => shiftFilter,
					(value) => (shiftFilter = value === 'gaps' ? 'gaps' : 'all')
				}
			/>
		</div>
		{#if error}<p role="alert" class="notice danger">{error}</p>{/if}
		{#if notice}<p role="status" class="notice">{notice}</p>{/if}
		<section class="scout-panel assignments-panel">
			<h2><Icon name="group" size={16} />Assign scouters by station</h2>
			{#if loading}<SkeletonRows label="Loading shifts" />
			{:else if matchedShifts.length}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users can scroll this named region.) -->
				<div
					class="scout-table-scroll"
					tabindex="0"
					role="region"
					aria-label="Scouting shift assignments"
				>
					<table class="scout-table">
						<thead
							><tr
								><th scope="col">Match</th
								>{#each stationLabels as label (label)}<th scope="col"
										>{label}</th
									>{/each}{#if editable}<th scope="col" aria-label="Actions"
									></th>{/if}</tr
							></thead
						>
						<tbody>
							{#each matchedShifts as shift (shift.id)}
								<tr>
									<td
										>{#if editable}<button
												class="scout-link"
												onclick={() => (editing = copy(shift))}
												aria-label={'Edit ' + shift.name}
												>{shiftRange(shift)}</button
											>{:else}{shiftRange(shift)}{/if}</td
									>
									{#each desktopStations as station (station)}
										<td>
											<div class="assigned-list">
												{#each shift.slots[station] ?? [] as id (id)}
													{@const name =
														peopleById.get(id)?.name ?? 'Archived scouter'}
													{#if editable}
														<button
															class="assigned-person"
															class:blue={station.startsWith('B')}
															aria-label={'Edit ' +
																station +
																' of ' +
																shift.name +
																', ' +
																name}
															onclick={() => (editing = copy(shift))}
														>
															<Avatar {name} size={32} /><span title={name}
																>{name}</span
															>
														</button>
													{:else}
														<div
															class="assigned-person"
															class:blue={station.startsWith('B')}
														>
															<Avatar {name} size={32} /><span title={name}
																>{name}</span
															>
														</div>
													{/if}
												{/each}
											</div>
										</td>
									{/each}
									{#if editable}
										<td class="assignment-actions">
											<IconButton
												label={'Duplicate ' + shift.name}
												variant="tertiary"
												onclick={() => duplicate(shift)}
											>
												{#snippet icon()}<Icon
														name="content_copy"
														size={17}
													/>{/snippet}
											</IconButton>
											<IconButton
												label={'Delete ' + shift.name}
												variant="tertiary"
												onclick={() =>
													stage(shifts.filter((row) => row.id !== shift.id))}
											>
												{#snippet icon()}<Icon
														name="delete"
														size={17}
													/>{/snippet}
											</IconButton>
										</td>
									{/if}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<EmptyState
					title={shifts.length ? 'No matching shifts' : 'No shifts'}
				/>
			{/if}
		</section>
		<section class="scout-panel summary-desk">
			<h2>Shift details</h2>
			<div class="summary-desk-items">
				{#each matchedShifts as shift (shift.id)}
					<div>
						<div class="scout-meta">{shift.name}</div>
						<div>{shiftRange(shift)}</div>
					</div>
				{/each}
				{#if matchedShifts.length}<div>
						<div class="scout-meta">Unassigned</div>
						<div>
							{openPositions}
							{openPositions === 1 ? 'position' : 'positions'}
						</div>
					</div>{/if}
			</div>
			{#if editable}<Button variant="secondary" onclick={create}
					>Add shift</Button
				>{/if}
		</section>
	</ScoutingDesktop>
{:else}
	<Page
		title="Scouting assignments"
		fullscreen
		back={() => onaction({ type: 'navigation.back' })}
	>
		<div class="assignment-toolbar">
			<IconButton
				label="Exit assignments"
				variant="tertiary"
				onclick={() => onaction({ type: 'navigation.back' })}
				>{#snippet icon()}<Icon name="close" />{/snippet}</IconButton
			>
			<h1>Scouting assignments</h1>
			<IconButton
				label="Auto assignment"
				variant="tertiary"
				disabled={!editable || !people.length}
				onclick={autoAssign}
				>{#snippet icon()}<Icon name="auto_fix_high" />{/snippet}</IconButton
			>
		</div>

		{#if loading}<SkeletonRows label="Loading shifts" />{/if}{#if error}<p
				role="alert"
				class="notice danger"
			>
				{error}
			</p>{/if}{#if notice}<p role="status" class="notice">{notice}</p>{/if}
		{#each shifts as shift (shift.id)}
			<div class="card shift-summary">
				<h2>{shift.name || 'Shift'} · Q{shift.start}–Q{shift.end}</h2>
				<div class="shift-pairs">
					{#each stationPairs as pair (pair[0])}
						<div class="shift-pair">
							{#each pair as station (station)}
								<div class="shift-station" data-overview-station={station}>
									<span class="station-label">{station}</span>
									<div class="station-cards">
										{#each shift.slots[station] ?? [] as id (id)}
											{@const name =
												peopleById.get(id)?.name ?? 'Archived scouter'}
											<div class="shift-scout">
												<span class="shift-avatar" aria-hidden="true"
													><Avatar {name} size={32} /></span
												>
												<span class="shift-scout-name" title={name}>{name}</span
												>
											</div>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					{/each}
				</div>
				{#if editable}
					<div class="shift-actions">
						<Button variant="tertiary" onclick={() => (editing = copy(shift))}
							>Edit shift</Button
						>
						<Button variant="tertiary" onclick={() => duplicate(shift)}
							>Duplicate</Button
						>
						<Button
							variant="danger"
							onclick={() => stage(shifts.filter((s) => s.id !== shift.id))}
							>Delete shift</Button
						>
					</div>
				{/if}
			</div>
		{:else}
			{#if !loading}<EmptyState title="No shifts" />{/if}
		{/each}
		{#if editable}<Button variant="secondary" onclick={create}>Add shift</Button
			>{/if}
		{#snippet footer()}<Button
				disabled={!editable || !dirty || saving}
				onclick={save}>{saving ? 'Saving…' : 'Save assignments'}</Button
			>{/snippet}
	</Page>
{/if}
{#snippet editableScout(person: Scouter, station: string)}
	<div class="shift-scout">
		<button
			class="shift-grip"
			type="button"
			aria-label={'Drag ' + person.name}
			onpointerdown={(event) => dragScout(event, person)}
			onpointermove={moveScout}
			onpointerup={dropScout}
			onpointercancel={clearDrag}
		>
			<span class="shift-avatar" aria-hidden="true"
				><Avatar name={person.name} size={32} /></span
			>
		</button>
		<label class="shift-assign" title={person.name}>
			<span class="shift-scout-name">{person.name}</span>
			<Icon name="unfold_more" size={13} />
			<select
				aria-label={'Assign ' + person.name}
				value={station}
				onchange={(event) => assign(person.id, event.currentTarget.value)}
			>
				{#each ['unassigned', ...visibleStations] as option (option)}
					<option value={option}
						>{option === 'unassigned' ? 'Unassigned' : option}</option
					>
				{/each}
			</select>
		</label>
	</div>
{/snippet}

<Dialog
	open={!!editing}
	onclose={() => {
		editing = undefined;
		adding = false;
		scouterName = '';
	}}
	title="Edit shift"
	><div class="fields shift-fields" class:desktop-fields={desktop}>
		{#if editing}<TextField label="Shift name" bind:value={editing.name} />
			<div class="range">
				<NumberField
					label="First match"
					value={editing.start}
					min={1}
					oninput={(e) => {
						if (editing) editing.start = Number(e.currentTarget.value);
					}}
				/><NumberField
					label="Last match"
					value={editing.end}
					min={1}
					oninput={(e) => {
						if (editing) editing.end = Number(e.currentTarget.value);
					}}
				/>
			</div>
			<div class="shift-board">
				<section
					class="shift-pool"
					data-shift-station="unassigned"
					class:target={dragged && target === 'unassigned'}
				>
					<h2>Unassigned</h2>
					{#if adding}
						<div class="scouter-entry">
							<TextField label="Scouter name" bind:value={scouterName} />
							<Button
								disabled={savingScouter || !scouterName.trim()}
								onclick={addToPool}>Add</Button
							>
						</div>
					{:else}
						<Button variant="tertiary" onclick={() => (adding = true)}
							>Add scouters</Button
						>
					{/if}
					<div class="station-cards">
						{#each people.filter( (person) => pool.includes(person.id) ) as person (person.id)}
							{@render editableScout(person, 'unassigned')}
						{/each}
					</div>
				</section>
				<div class="shift-pairs">
					{#each stationPairs as pair (pair[0])}
						<div class="shift-pair">
							{#each pair as station (station)}
								<section
									class="shift-station"
									data-shift-station={station}
									aria-label={station}
									class:target={dragged && station === target}
								>
									<span class="station-label">{station}</span>
									<div class="station-cards">
										{#each people.filter( (person) => editing?.slots[station]?.includes(person.id) ) as person (person.id)}
											{@render editableScout(person, station)}
										{/each}
										{#if pickerStation === station}
											<div class="station-picker" bind:this={picker}>
												<Combobox
													label={'Add scout to ' + station}
													placeholder="Add scout"
													itemNoun="scouters"
													items={people
														.filter(
															(person) =>
																!editing?.slots[station]?.includes(person.id),
														)
														.map((person) => ({
															label: person.name,
															value: person.id,
														}))}
													bind:value={
														() => null, (id) => void pickScouter(id, station)
													}
												/>
											</div>
										{:else}
											<button
												class="shift-add shift-scout"
												type="button"
												data-add-shift-station={station}
												aria-label={'Add scout to ' + station}
												onclick={() => void openPicker(station)}
											>
												<span class="add-scout-icon"
													><img
														src="/design-assets/6a11d.svg"
														width="20"
														height="20"
														alt=""
													/></span
												>
												<span class="shift-scout-name">Add</span>
											</button>
										{/if}
									</div>
								</section>
							{/each}
						</div>
					{/each}
				</div>
			</div>
			{#if dragged}<div
					class="shift-float shift-scout"
					style:left={dragged.x + 'px'}
					style:top={dragged.y + 'px'}
					aria-hidden="true"
				>
					<span class="shift-avatar"
						><Avatar name={dragged.name} size={32} /></span
					>
					<span class="shift-scout-name">{dragged.name}</span>
				</div>{/if}
		{/if}{#if error}<p role="alert">{error}</p>{/if}
	</div>
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (editing = undefined)}>Cancel</Button
		><Button
			disabled={!editable}
			onclick={() => {
				if (editing)
					stage([...shifts.filter((s) => s.id !== editing!.id), copy(editing)]);
			}}>Stage shift</Button
		>{/snippet}</Dialog
>

<style>
	.assignments-panel {
		margin-bottom: 20px;
	}
	.assignments-panel table {
		min-width: 720px;
		table-layout: fixed;
	}
	.assignments-panel th:first-child {
		width: 74px;
	}
	.assignments-panel th:last-child:empty {
		width: 60px;
	}
	.assigned-list {
		display: grid;
		gap: 5px;
		min-height: 32px;
	}
	.assigned-person {
		display: flex;
		align-items: center;
		gap: 7px;
		border: 1px solid #793f3e;
		border-radius: 7px;
		background: var(--mg-overlay, #292929);
		color: inherit;
		text-align: start;
		min-width: 0;
		min-height: 45px;
		padding: 5px;
	}
	.assigned-person.blue {
		border-color: #364077;
	}
	button.assigned-person:hover {
		background: var(--mg-control-hover, #303030);
	}
	.assigned-person > span {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.assignment-actions :global(button) {
		min-width: 24px;
		width: 24px;
		min-height: 28px;
		height: 28px;
		padding: 0;
	}
	.summary-desk {
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.summary-desk h2 {
		margin: 0;
		flex: none;
	}
	.summary-desk-items {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px 24px;
		flex: 1;
	}
	:global(
		.design-viewport.desktop-layout dialog.mg2-dialog:has(.desktop-fields)
	) {
		width: min(780px, calc(100vw - 56px));
	}
	.desktop-fields .shift-pool .station-cards {
		grid-template-columns: repeat(auto-fit, minmax(144px, 1fr));
	}
	.assignment-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		position: sticky;
		top: 0;
		z-index: 2;
		padding: 12px 4px;
		background: #1f1f1f;
	}
	.assignment-toolbar h1 {
		font:
			500 17px/24px Roboto,
			sans-serif;
		text-align: center;
	}
	:global(.workspace-page:has(.assignment-toolbar) .workspace-body) {
		padding: 0 26px 110px;
	}
	.assignment-toolbar {
		margin-inline: -22px;
	}

	.fields {
		display: grid;
		gap: 16px;
	}
	.range {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}
	.shift-board,
	.station-cards {
		display: grid;
		gap: 8px;
		min-width: 0;
		align-content: start;
	}
	.shift-summary h2 {
		margin: 0 0 12px;
	}
	.shift-summary {
		box-sizing: border-box;
	}
	.shift-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 12px;
	}
	.shift-pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
		padding-block: 10px;
	}
	.shift-pair:first-child {
		padding-top: 0;
	}
	.shift-pair:last-child {
		padding-bottom: 0;
	}
	.shift-pair + .shift-pair {
		border-top: 4px solid var(--mg-line-subtle, #424242);
	}
	.shift-station {
		--station-line: var(--mg-line-subtle, #424242);
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		align-content: start;
		gap: 10px;
		min-width: 0;
		min-height: 46px;
		border-radius: 7px;
	}
	.shift-station:is([data-shift-station^='R'], [data-overview-station^='R']) {
		--station-line: #793f3e;
	}
	.shift-station:is([data-shift-station^='B'], [data-overview-station^='B']) {
		--station-line: #364077;
	}
	.station-label {
		display: grid;
		place-items: center;
		height: 46px;
		font:
			500 15px/20px Roboto,
			sans-serif;
	}
	.shift-pool {
		padding: 8px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 7px;
		background: var(--mg-overlay, #292929);
	}
	.shift-pool > h2 {
		margin: 0 0 4px;
		font:
			500 15px/20px Roboto,
			sans-serif;
	}
	.shift-pool .station-cards:not(:empty) {
		margin-top: 6px;
	}
	.target {
		outline: 2px solid var(--mg-line-accent, #b59aff);
		outline-offset: 2px;
	}
	.shift-scout {
		display: flex;
		align-items: center;
		gap: 7px;
		min-width: 0;
		min-height: 46px;
		padding: 6px;
		background: var(--mg-overlay, #292929);
		border: 1px solid var(--station-line, var(--mg-line-subtle, #424242));
		border-radius: 7px;
		color: var(--mg-fg-primary, #e0e0e0);
		font:
			500 16px/18px Heebo,
			sans-serif;
		text-align: start;
	}
	.shift-scout-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.shift-avatar,
	.add-scout-icon {
		display: grid;
		place-items: center;
		flex: 0 0 32px;
		width: 32px;
		height: 32px;
	}
	.shift-assign {
		position: relative;
		display: flex;
		align-items: center;
		gap: 2px;
		flex: 1;
		min-width: 0;
		align-self: stretch;
		border-radius: 4px;
	}
	.shift-assign > :global(.material-symbols-outlined) {
		flex: none;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.shift-assign:focus-within,
	.shift-grip:focus-visible,
	.shift-add:focus-visible {
		outline: 2px solid var(--mg-line-accent, #b59aff);
	}
	.shift-assign select {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}
	.shift-add {
		width: 100%;
		cursor: pointer;
	}
	.shift-add:hover {
		background: var(--mg-control-selected, #373737);
	}
	.station-picker :global(.mg-combobox > label) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.station-picker :global(input[role='combobox']) {
		min-width: 0;
		padding-inline-start: 7px;
	}
	@media (max-width: 375px) {
		.shift-station,
		.shift-pair {
			gap: 6px;
		}
		.shift-scout {
			gap: 4px;
			padding-inline: 4px;
		}
		.shift-assign > :global(.material-symbols-outlined) {
			display: none;
		}
	}
	.scouter-entry {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: 8px;
	}
	:global(
		.design-viewport:not(.reference-mode) dialog.mg2-dialog:has(.shift-fields)
	) {
		position: fixed;
		inset: 0;
		transform: none;
		margin: auto;
		width: min(393px, calc(100vw - 20px));
		padding-inline: 14px;
		height: fit-content;
		max-height: min(680px, calc(100dvh - 48px));
	}
	.shift-grip {
		flex: none;
		padding: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		touch-action: none;
		cursor: grab;
	}
	.shift-float {
		position: fixed;
		max-width: min(220px, 80vw);
		pointer-events: none;
		z-index: 5;
		transform: translate(-18px, -50%);
		box-shadow: 0 4px 12px #0008;
	}
</style>
