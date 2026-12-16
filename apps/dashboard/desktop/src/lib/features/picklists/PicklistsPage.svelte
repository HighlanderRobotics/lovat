<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import {
		Button,
		Dialog,
		TextField,
		SearchField,
		IconButton,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import { picklistWeights } from '#lib/metrics.ts';
	import { isTauri, operatingSystem } from '#lib/config.ts';
	import { tickSelection } from './selectionHaptics.ts';
	import { downloadText, csvCell } from '#lib/shared/workspace/storage.ts';
	import { copy } from '#lib/features/forms/domain.ts';
	let { session, route, onaction }: FeaturePageProps = $props();
	const store = $derived(session.picklists),
		current = $derived(store.picklist),
		admin = $derived(session.user?.role === 'admin'),
		library = $derived(['picklists.list', 'picklists.empty'].includes(route)),
		editing = $derived(route === 'picklists.create'),
		teamPage = $derived(route === 'picklists.team');
	const appleNativeAppearance =
		isTauri && ['ios', 'macos'].includes(operatingSystem());
	const minWeight = 0,
		maxWeight = 10;
	const weightPosition = (step: number) =>
		`${((step - minWeight) * 100) / (maxWeight - minWeight)}%`;
	let query = $state(''),
		name = $state(''),
		weights = $state<Record<string, number>>({}),
		error = $state(''),
		notice = $state(''),
		busy = $state(false),
		settings = $state(false),
		confirmation = $state<'unlock' | 'reset' | 'delete' | null>(null),
		dragged = $state<number>();
	const hasWeight = $derived(
		picklistWeights.some((metric) => (weights[metric.localizedName] ?? 3) > 0),
	);
	type Preview = Awaited<ReturnType<typeof store.getWeightedRankings>>;
	let preview = $state<{ weights: typeof weights; rankings: Preview }>();
	let previewStatus = $state<'loading' | 'error' | 'idle'>('idle');
	$effect(() => {
		if (!editing || !admin) return;
		const snapshot = weights;
		const selectedEvent = session.event?.id;
		const canRank = hasWeight;
		const data = session.data;
		const picklists = store;
		// Don't request intermediate slider positions. Ignore an old response when
		// weights, tournament or route change before it arrives.
		const canRequest = canRank && (data.kind !== 'api' || !!selectedEvent);
		untrack(() => {
			preview = undefined;
			previewStatus = canRequest ? 'loading' : 'idle';
		});
		if (!canRequest) return;
		let cancelled = false;
		const timer = setTimeout(
			() => {
				void picklists.getWeightedRankings(data, snapshot).then(
					(rankings) => {
						if (cancelled) return;
						preview = { weights: snapshot, rankings };
						previewStatus = 'idle';
					},
					() => {
						if (!cancelled) previewStatus = 'error';
					},
				);
			},
			data.kind === 'api' ? 300 : 0,
		);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	});
	const connectedList = $derived(
		session.data.kind === 'api' &&
			(current?.source === 'shared' || current?.source === 'mutable'),
	);

	let pointerId: number | null = null;
	let originalOrder: number[] = [];
	let dragX = 0,
		dragY = 0,
		scrollFrame = 0;
	let dragBody: HTMLElement | null = null;
	function moveAtPointer() {
		if (
			pointerId === null ||
			dragged === undefined ||
			!current ||
			!admin ||
			!current.unlocked
		)
			return;
		const row = document
			.elementFromPoint(dragX, dragY)
			?.closest<HTMLTableRowElement>('tr[data-team]');
		const target = Number(row?.dataset.team);
		if (
			Number.isSafeInteger(target) &&
			target > 0 &&
			current.teams.includes(target)
		)
			store.moveTeam(dragged, target);
	}
	function scrollWhileDragging() {
		if (pointerId === null) return;
		if (dragBody) {
			const rect = dragBody.getBoundingClientRect();
			const delta =
				dragY < rect.top + 44 ? -8 : dragY > rect.bottom - 44 ? 8 : 0;
			if (delta) {
				dragBody.scrollTop += delta;
				moveAtPointer();
			}
		}
		scrollFrame = requestAnimationFrame(scrollWhileDragging);
	}
	function startDrag(number: number, e: PointerEvent) {
		if (
			!admin ||
			!current?.unlocked ||
			busy ||
			e.button !== 0 ||
			pointerId !== null
		)
			return;
		e.preventDefault();
		pointerId = e.pointerId;
		dragged = number;
		originalOrder = [...current.teams];
		dragX = e.clientX;
		dragY = e.clientY;
		const handle = e.currentTarget as HTMLButtonElement;
		dragBody = handle.closest<HTMLElement>('.workspace-body');
		handle.closest('table')!.setPointerCapture(e.pointerId);
		scrollFrame = requestAnimationFrame(scrollWhileDragging);
	}
	function moveDrag(e: PointerEvent) {
		if (e.pointerId !== pointerId) return;
		e.preventDefault();
		dragX = e.clientX;
		dragY = e.clientY;
		moveAtPointer();
	}
	function finishDrag(e: PointerEvent, cancel = false) {
		if (e.pointerId !== pointerId) return;
		cancelAnimationFrame(scrollFrame);
		const number = dragged;
		pointerId = null;
		dragged = undefined;
		dragBody = null;
		if (cancel && current) current.teams = [...originalOrder];
		else if (current && number !== undefined) {
			store.persist();
			notice = `Team ${number} moved to position ${current.teams.indexOf(number) + 1}. Save order to sync.`;
		}
	}
	onDestroy(() => {
		cancelAnimationFrame(scrollFrame);
		if (pointerId !== null && current) current.teams = [...originalOrder];
	});
	const rows = $derived(
		store.picklists.filter((item) =>
			item.name.toLowerCase().includes(query.toLowerCase()),
		),
	);
	const back = () => onaction({ type: 'navigation.back' });
	async function run(fn: () => void | Promise<void>) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await fn();
		} catch (e) {
			error =
				e instanceof Error
					? e.message
					: 'Could not save. Your draft has been kept.';
		} finally {
			busy = false;
		}
	}
	function create() {
		name = '';
		weights = {};
		store.editingPicklist = false;
		onaction({ type: 'navigation.open', route: 'picklists.create' });
	}
	function choose(id: string) {
		void run(async () => {
			store.picklistId = id;
			await store.loadSelected(session.data);
			store.persist();
			onaction({
				type: 'navigation.open',
				route: store.picklist?.unlocked
					? 'picklists.unlocked'
					: 'picklists.detail',
				params: { list: id },
			});
		});
	}
	const teamName = (number: number) =>
		session.roster?.find((team) => team.number === number)?.name ??
		`Team ${number}`;
	const shown = (value: number | undefined) =>
		value === undefined
			? '—'
			: value.toLocaleString(undefined, {
					minimumFractionDigits: 1,
					maximumFractionDigits: 1,
				});
	function exportList() {
		if (!current) return;
		downloadText(
			'picklist.csv',
			[
				['Rank', 'Team', 'Name', 'Score'].map(csvCell).join(','),
				...current.teams.map((number, index) =>
					[index + 1, number, teamName(number), current.scores?.[number] ?? '']
						.map(csvCell)
						.join(','),
				),
			].join('\r\n'),
			'text/csv',
		);
	}
</script>

<Page
	title={library
		? 'Picklists'
		: editing
			? store.editingPicklist
				? 'Edit Picklist'
				: 'Create Picklist'
			: teamPage
				? `${current?.name ?? 'Picklist'} - ${store.picklistTeam}`
				: (current?.name ?? 'Picklist')}
	large={library}
	{library}
	docked={library}
	back={library ? undefined : back}
>
	{#snippet actions()}{#if library && admin}<IconButton
				label="Create picklist"
				variant="tertiary"
				onclick={create}
				>{#snippet icon()}<img
						src="/design-assets/6a11d.svg"
						width="20"
						height="20"
						alt=""
					/>{/snippet}</IconButton
			>{:else if !editing && current}<IconButton
				label="Picklist settings"
				variant="tertiary"
				onclick={() => (settings = true)}
				>{#snippet icon()}<img
						src="/design-assets/f1391.svg"
						width="24"
						height="24"
						alt=""
					/>{/snippet}</IconButton
			>{/if}{/snippet}
	{#if error}<p role="alert" class="notice danger">
			{error}
		</p>{/if}{#if notice}<p role="status" class="notice">{notice}</p>{/if}
	{#if library}
		<SearchField
			label="Search picklists"
			placeholder="Search picklists"
			bind:value={query}
		/>{#each rows as item}<button
				class="list-row"
				onclick={() => choose(item.id)}
				><span class="text"
					><strong>{item.name}</strong><small>{item.byline}</small></span
				><img
					src="/design-assets/111c6.svg"
					width="16"
					height="16"
					alt=""
				/></button
			>{/each}{#if !rows.length}<EmptyState
				title={query ? 'No matching picklists' : 'No picklists yet'}
				body={admin
					? 'Create a picklist to compare your event teams.'
					: 'Picklists shared with your team appear here.'}
			/>{/if}
	{:else if editing}
		{#if !admin}<EmptyState
				title="Read-only access"
				body="An Admin creates or changes picklists."
			/>{:else}<div class="fields">
				<div class="picklist-name">
					<TextField label="Name" bind:value={name} />
				</div>
				<h2>Metric weights</h2>
				{#each picklistWeights as metric (metric.path)}
					{@const weight = weights[metric.localizedName] ?? 3}
					<label class="weight">
						<span>{metric.localizedName}</span>
						<output>{weight}</output>
						<span
							class="weight-control"
							class:platform-appearance={appleNativeAppearance}
							style:--weight-progress={weightPosition(weight)}
						>
							<input
								type="range"
								min={minWeight}
								max={maxWeight}
								step="1"
								aria-label={metric.localizedName}
								value={weight}
								oninput={(event) => {
									const next = event.currentTarget.valueAsNumber;
									if (next === weight) return;
									weights = { ...weights, [metric.localizedName]: next };
									if (event.isTrusted) tickSelection();
								}}
							/>
							{#if !appleNativeAppearance}
								<span class="weight-rail" aria-hidden="true">
									<span class="weight-fill"></span>
									<span class="weight-thumb"></span>
								</span>
							{/if}
						</span>
					</label>
				{/each}
				<section class="ranking-preview" aria-label="Weighted ranking preview">
					<h2>Weighted ranking preview</h2>
					{#if store.editingPicklist && current?.unlocked}
						<small>Saving weights won’t change your manual order.</small>
					{/if}
					{#if preview?.rankings.teams.length}
						<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users can scroll the ranking list.) -->
						<ol aria-label="Ranked teams" tabindex="0">
							{#each preview.rankings.teams as number (number)}
								<li data-team={number}>
									<span>{number}</span>
									<strong>{shown(preview.rankings.scores[number])}</strong>
								</li>
							{/each}
						</ol>
					{:else}
						<p role="status">
							{!hasWeight
								? 'Set at least one weight above zero.'
								: previewStatus === 'loading'
									? 'Recalculating…'
									: previewStatus === 'error'
										? 'Ranking preview unavailable.'
										: 'No team data to rank.'}
						</p>
					{/if}
				</section>
			</div>{/if}
	{:else if teamPage && current}
		{@const selectedTeam = session.roster?.find(
			(team) => team.number === store.picklistTeam,
		)}
		{@const standing = session.standings.find(
			(row) => row.team.number === store.picklistTeam,
		)}
		{@const contribution = current.contributions?.find(
			(row) => row.teamNumber === store.picklistTeam,
		)}
		<div class="picked-team" use:teamColor={selectedTeam?.number ?? 0}>
			{#if selectedTeam?.branding.logo}<img
					src={selectedTeam.branding.logo}
					width="38"
					height="38"
					alt=""
				/>{/if}
			<h2>
				<strong>{store.picklistTeam}</strong><span
					>{teamName(store.picklistTeam)}</span
				>
			</h2>
			{#if standing}<span class="picked-standing"
					><strong>#{standing.rank ?? '—'}</strong><small
						>{standing.record ?? '—'}</small
					></span
				>{/if}
		</div>
		<section class="weighted-summary">
			<div>
				<span>Weighted Score</span><strong
					>{shown(current.scores?.[store.picklistTeam])}</strong
				>
			</div>
			{#if contribution}<div class="weighted-parts">
					{#each contribution.zScoresWeighted as item}<span
							><strong>{shown(item.result)}</strong><small
								>{picklistWeights.find((metric) => metric.path === item.type)
									?.localizedName ?? item.type}</small
							></span
						>{/each}
				</div>{/if}
		</section>
		<h2 class="breakdowns-title">Breakdowns</h2>
		{#if contribution}{#each contribution.zScoresWeighted as item}<button
					class="contribution-row"
					onclick={() =>
						onaction({ type: 'lookup.team', team: store.picklistTeam })}
					><span
						>{picklistWeights.find((metric) => metric.path === item.type)
							?.localizedName ?? item.type}</span
					><strong>{shown(item.result)}</strong><img
						src="/design-assets/ee233.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>{/each}{:else}<p class="notice">
				Per-metric contribution details are unavailable for this snapshot.
			</p>{/if}
	{:else if current}
		<table
			class:unlocked={current?.unlocked}
			onpointermove={moveDrag}
			onpointerup={(e) => finishDrag(e)}
			onpointercancel={(e) => finishDrag(e, true)}
			onlostpointercapture={(e) => finishDrag(e, true)}
		>
			<thead
				><tr
					><th>Rank</th><th>Team</th><th>Score</th
					>{#if current.unlocked && admin}<th>Move</th>{/if}</tr
				></thead
			><tbody
				>{#each current.teams as number, index (number)}<tr
						data-team={number}
						class:dragging={dragged === number}
						draggable={!!current.unlocked && admin}
						ondragstart={(e) => {
							if (!admin || !current.unlocked) {
								e.preventDefault();
								return;
							}
							dragged = number;
							e.dataTransfer?.setData('text/plain', String(number));
							if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
						}}
						ondragend={() => {
							if (pointerId === null) dragged = undefined;
						}}
						ondragover={(e) => {
							if (admin && current.unlocked) e.preventDefault();
						}}
						ondrop={() => {
							if (admin && dragged) {
								store.moveTeam(dragged, number);
								store.persist();
							}
							dragged = undefined;
						}}
						onkeydown={(e) => {
							if (
								admin &&
								current.unlocked &&
								e.altKey &&
								['ArrowUp', 'ArrowDown'].includes(e.key)
							) {
								e.preventDefault();
								const target =
									current.teams[index + (e.key === 'ArrowUp' ? -1 : 1)];
								if (target !== undefined) store.moveTeam(number, target);
							}
						}}
						tabindex={current.unlocked && admin ? 0 : undefined}
						><td>{index + 1}</td><td
							><button
								class="team-button"
								use:teamColor={number}
								onclick={() => {
									store.picklistTeam = number;
									onaction({
										type: 'navigation.open',
										route: 'picklists.team',
									});
								}}
								>{#if session.roster?.find((team) => team.number === number)?.branding.logo}<img
										src={session.roster?.find((team) => team.number === number)
											?.branding.logo}
										width="38"
										height="38"
										alt=""
									/>{/if}<span>{number}<small>{teamName(number)}</small></span
								></button
							></td
						><td class="score"
							>{shown(current.scores?.[number])}<img
								src="/design-assets/ef89b.svg"
								width="16"
								height="16"
								alt=""
							/></td
						>{#if current.unlocked && admin}<td
								><div class="move-controls">
									<button
										class="drag-handle"
										aria-label={`Drag team ${number} to reorder`}
										aria-pressed={dragged === number}
										onpointerdown={(e) => startDrag(number, e)}
										ondragstart={(e) => {
											e.preventDefault();
											e.stopPropagation();
										}}><span aria-hidden="true">⠿</span></button
									><button
										aria-label={`Move ${number} up`}
										disabled={index === 0}
										onclick={() =>
											store.moveTeam(number, current.teams[index - 1])}
										>↑</button
									><button
										aria-label={`Move ${number} down`}
										disabled={index === current.teams.length - 1}
										onclick={() =>
											store.moveTeam(number, current.teams[index + 1])}
										>↓</button
									>
								</div></td
							>{/if}</tr
					>{/each}</tbody
			>
		</table>
		{#if !current.teams.length}<EmptyState
				title="No team data"
				body="Teams appear when observations are available for this event."
			/>{/if}{#if current.unlocked && admin}<Button
				disabled={busy}
				onclick={() =>
					run(async () => {
						await store.saveOrder(session.data, session.user?.role);
						notice = 'Order saved';
					})}>Save order</Button
			>{/if}
	{:else}<EmptyState
			title="Picklist unavailable"
			body="It may have been removed or is no longer shared."
		/>{/if}
	{#snippet footer()}{#if teamPage && current}<Button
				onclick={() =>
					onaction({ type: 'lookup.team', team: store.picklistTeam })}
				>View in Team Lookup</Button
			><Button
				variant="secondary"
				onclick={() =>
					onaction({
						type: 'navigation.open',
						route: 'scouting.matches.team',
						params: { team: String(store.picklistTeam) },
					})}>View matches</Button
			>{:else if editing && admin}<Button
				disabled={busy}
				onclick={() =>
					run(async () => {
						const title = name.trim();
						if (!title) throw new Error('Enter a picklist name.');
						if (!hasWeight)
							throw new Error('Set at least one weight above zero.');
						const snapshot = weights;
						const eventId = session.event?.id;
						const target = store.editingPicklist ? current : undefined;
						const rankings =
							preview?.weights === snapshot
								? preview.rankings
								: await store.getWeightedRankings(session.data, snapshot);
						if (!editing || eventId !== session.event?.id) return;
						store.weights = snapshot;
						if (target) {
							target.name = title;
							target.weights = copy(snapshot);
							store.applyRankings(target, rankings);
						} else store.addPicklist(title, false, rankings);
						store.persist();
						onaction({
							type: 'navigation.open',
							route: store.picklist?.unlocked
								? 'picklists.unlocked'
								: 'picklists.detail',
							params: { list: store.picklistId },
						});
					})}
				>{store.editingPicklist ? 'Save changes' : 'Create Picklist'}</Button
			>{/if}{/snippet}
</Page>
<Dialog bind:open={settings} title="Picklist settings"
	>{#if current}<div class="fields">
			{#if admin}<Button
					variant="secondary"
					onclick={() => {
						if (connectedList) store.addPicklist(current.name + ' copy', true);
						name = store.picklist!.name;
						weights = copy(store.picklist!.weights);
						store.editingPicklist = true;
						settings = false;
						onaction({ type: 'navigation.open', route: 'picklists.create' });
					}}
					>{connectedList
						? 'Edit a local copy'
						: 'Edit weights and name'}</Button
				><Button
					variant="secondary"
					onclick={() => {
						settings = false;
						confirmation = current.unlocked ? 'reset' : 'unlock';
					}}
					>{current.unlocked
						? 'Reset to weighted order'
						: 'Unlock Picklist'}</Button
				><Button
					variant="secondary"
					onclick={() =>
						run(async () => {
							await store.share(session.data, session.user?.role);
							notice = 'Shared with team';
							settings = false;
						})}>Share with team</Button
				><Button
					variant="secondary"
					onclick={() => {
						store.addPicklist(current.name + ' copy', true);
						store.persist();
						settings = false;
					}}>Duplicate</Button
				><Button
					variant="danger"
					disabled={current.source === 'shared' || current.source === 'mutable'}
					onclick={() => {
						settings = false;
						confirmation = 'delete';
					}}>Delete picklist</Button
				>{/if}<Button variant="secondary" onclick={exportList}
				>Export CSV</Button
			>
		</div>{/if}{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (settings = false)}>Done</Button
		>{/snippet}</Dialog
>
<Dialog
	open={!!confirmation}
	onclose={() => (confirmation = null)}
	title={confirmation === 'unlock'
		? 'Unlock picklist?'
		: confirmation === 'reset'
			? 'Reset manual order?'
			: 'Delete picklist?'}
	><p>
		{confirmation === 'unlock'
			? 'This freezes the current weighted order into a manually editable snapshot.'
			: confirmation === 'reset'
				? 'Your manual changes will be replaced by the current weighted order.'
				: 'This removes this local picklist.'}
	</p>
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (confirmation = null)}>Cancel</Button
		><Button
			onclick={() =>
				run(async () => {
					if (!admin) throw new Error('Read-only access.');
					if (current) {
						if (confirmation === 'unlock') {
							if (session.data.kind === 'api' && current.source === 'shared')
								store.addPicklist(current.name + ' manual', true);
							store.picklist!.unlocked = true;
						}
						if (confirmation === 'reset') {
							await store.analyze(session.data);
							store.resetOrder();
						}
						if (confirmation === 'delete')
							store.picklists = store.picklists.filter(
								(item) => item.id !== current.id,
							);
						store.persist();
						onaction({
							type: 'navigation.open',
							route:
								confirmation === 'delete'
									? 'picklists.list'
									: current.unlocked
										? 'picklists.unlocked'
										: 'picklists.detail',
							params:
								confirmation === 'delete' ? {} : { list: store.picklistId },
						});
					}
					confirmation = null;
				})}
			>{confirmation === 'unlock'
				? 'Unlock'
				: confirmation === 'reset'
					? 'Reset'
					: 'Delete'}</Button
		>{/snippet}</Dialog
>

<style>
	.move-controls {
		display: grid;
		grid-template-columns: 28px 24px;
		grid-template-rows: 22px 22px;
		width: 52px;
	}
	.move-controls button {
		color: inherit;
		background: transparent;
		min-width: 24px;
		padding: 0;
	}
	.move-controls .drag-handle {
		grid-row: 1 / 3;
		min-width: 28px;
	}
	.drag-handle {
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		cursor: grab;
		min-width: 32px;
		min-height: 44px;
		font-size: 24px;
	}
	.drag-handle[aria-pressed='true'] {
		cursor: grabbing;
		color: var(--mg-primary, #b59aff);
	}
	tr.dragging {
		outline: 1px solid var(--mg-primary, #b59aff);
		outline-offset: -1px;
		background: #b59aff14;
	}
	.team-button {
		border-radius: 7px;
	}

	.picked-team {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 62px;
		margin-bottom: 10px;
	}
	.picked-team h2 {
		flex: 1;
		display: grid;
		margin: 0;
		min-width: 0;
	}
	.picked-team h2 strong {
		font:
			500 28px/36px Heebo,
			sans-serif;
	}
	.picked-team h2 span {
		font:
			400 18px/26px Heebo,
			sans-serif;
	}
	.picked-standing {
		display: grid;
		text-align: end;
	}
	.picked-standing strong {
		font:
			500 20px/26px Heebo,
			sans-serif;
	}
	.weighted-summary {
		border: 1px solid #424242;
		border-radius: 7px;
		background: #292929;
		overflow: hidden;
	}
	.weighted-summary > div:first-child {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px;
		min-height: 40px;
	}
	.weighted-summary strong {
		font:
			500 16px/21px Heebo,
			sans-serif;
	}
	.weighted-parts {
		display: flex;
		overflow: auto;
	}
	.weighted-parts > span {
		flex: 1;
		min-width: 70px;
		display: grid;
		padding: 7px 12px;
		background: #424242;
		border-right: 2px solid #292929;
	}
	.weighted-parts > span:first-child {
		background: #b59aff;
		color: #1f1f1f;
	}
	.weighted-parts small {
		color: inherit;
	}
	.breakdowns-title {
		margin: 10px 0;
		font:
			500 20px/32px Heebo,
			sans-serif;
	}
	.contribution-row {
		display: flex;
		width: 100%;
		gap: 10px;
		align-items: center;
		margin: 10px 0;
		min-height: 46px;
		padding: 10px 14px;
		border: 1px solid #424242;
		border-radius: 7px;
		background: #292929;
		color: inherit;
		text-align: start;
	}
	.contribution-row span {
		flex: 1;
		font:
			400 14px/21px Heebo,
			sans-serif;
	}
	.contribution-row strong {
		font:
			500 18px/26px Heebo,
			sans-serif;
	}

	table {
		border-spacing: 0 10px;
		border-collapse: separate;
	}
	table thead th {
		padding: 0 5px;
		border: 0;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	tbody td {
		height: 52px;
		padding: 0;
		border: 0;
	}
	tbody td:first-child {
		width: 43px;
		font:
			500 28px/36px Heebo,
			sans-serif;
		padding-left: 10px;
	}
	tbody td:nth-child(2) {
		background: #292929;
		border: 1px solid #424242;
		border-right: 0;
		border-radius: 7px 0 0 7px;
	}
	tbody td.score {
		width: 82px;
		background: #292929;
		border: 1px solid #424242;
		border-left: 0;
		border-radius: 0 7px 7px 0;
		text-align: end;
		padding-right: 10px;
		white-space: nowrap;
		font:
			500 28px/36px Heebo,
			sans-serif;
	}
	tbody td.score img {
		margin-left: 4px;
	}
	.team-button img {
		flex-shrink: 0;
		border-radius: 4px;
	}
	.team-button span {
		display: grid;
		min-width: 0;
	}
	.team-button small {
		font:
			400 10px/15px Heebo,
			sans-serif;
		white-space: nowrap;
		text-overflow: ellipsis;
		overflow: hidden;
		max-width: 145px;
	}

	.picklist-name {
		order: -2;
	}
	.ranking-preview {
		order: -1;
		position: sticky;
		top: 0;
		z-index: 1;
		padding: 12px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #292929);
	}
	.ranking-preview h2 {
		margin: 0 0 6px;
	}
	.ranking-preview ol {
		display: grid;
		max-height: 95px;
		overflow-y: auto;
		margin: 4px 0 0;
		padding-inline: 22px 8px;
		list-style: decimal;
		font-variant-numeric: tabular-nums;
	}
	.ranking-preview li {
		display: list-item;
		padding: 4px 0;
	}
	.ranking-preview li strong {
		float: inline-end;
	}
	.ranking-preview p {
		margin: 0;
	}
	.weight {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: 3px 10px;
		min-height: 52px;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	/* Mirror Apple's capsule on the web and other native platforms while
	   keeping the system-styled range on iOS/macOS Tauri. */
	.weight-control {
		--weight-thumb-width: 32px;
		--weight-thumb-height: 21px;
		--weight-track: #545056;
		--weight-fill: var(--mg-primary, #b59aff);
		--weight-knob: #faf7ff;
		position: relative;
		grid-column: 1 / -1;
		height: 44px;
	}
	.weight-control input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
	}
	.weight-control:not(.platform-appearance) input {
		appearance: none;
		-webkit-appearance: none;
		padding: 0;
		border: 0;
		opacity: 0;
		cursor: pointer;
	}
	.weight-control.platform-appearance {
		height: 24px;
	}
	.platform-appearance input {
		accent-color: var(--mg-primary, #b59aff);
	}
	/* Align the native hit/drag geometry with the painted thumb. Do not
	   combine vendor pseudo-elements; one unknown selector drops the rule. */
	.weight-control:not(.platform-appearance) input::-webkit-slider-thumb {
		appearance: none;
		-webkit-appearance: none;
		width: var(--weight-thumb-width);
		height: var(--weight-thumb-height);
		border: 0;
	}
	.weight-control:not(.platform-appearance) input::-moz-range-thumb {
		width: var(--weight-thumb-width);
		height: var(--weight-thumb-height);
		border: 0;
	}
	.weight-rail {
		position: absolute;
		inset-inline: calc(var(--weight-thumb-width) / 2);
		top: 50%;
		height: 6px;
		transform: translateY(-50%);
		border-radius: 999px;
		pointer-events: none;
	}
	/* The rail spans the full width; its value line is inset by half the thumb. */
	.weight-rail::before {
		content: '';
		position: absolute;
		inset-block: 0;
		inset-inline: calc(var(--weight-thumb-width) / -2);
		border-radius: inherit;
		background: var(--weight-track);
	}
	.weight-fill {
		position: absolute;
		inset: 0;
		inset-inline-start: calc(var(--weight-thumb-width) / -2);
		inline-size: calc(var(--weight-progress) + var(--weight-thumb-width) / 2);
		border-radius: inherit;
		background: var(--weight-fill);
	}
	.weight-thumb {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		border-radius: 999px;
		inset-inline-start: var(--weight-progress);
		width: var(--weight-thumb-width);
		height: var(--weight-thumb-height);
		margin-inline-start: calc(var(--weight-thumb-width) / -2);
		background: var(--weight-knob);
		box-shadow:
			0 2px 5px rgb(0 0 0 / 38%),
			inset 0 0 0 1px rgb(255 255 255 / 55%);
	}
	.weight input:focus-visible + .weight-rail .weight-thumb {
		outline: 2px solid var(--weight-fill);
		outline-offset: 3px;
	}
	@media (forced-colors: active) {
		.weight-rail {
			--weight-track: GrayText;
			--weight-fill: Highlight;
			--weight-knob: CanvasText;
			forced-color-adjust: none;
		}
	}
	table {
		width: 100%;
		border-collapse: separate;
		text-align: start;
		font:
			400 14px/20px Roboto,
			sans-serif;
	}
	th,
	td {
		text-align: start;
		padding: 10px 6px;
		border-bottom: 0;
	}
	th {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-weight: 400;
	}
	.team-button {
		display: flex;
		align-items: center;
		gap: 7px;
		min-height: 50px;
		min-width: 90px;
		text-align: start;
		padding: 6px;
		background: linear-gradient(
			90deg,
			color-mix(in srgb, var(--team-primary, #292929) 45%, #292929),
			#292929
		);
		color: inherit;
	}
	td > button {
		background: transparent;
		color: inherit;
		min-width: 32px;
		min-height: 44px;
	}
	.fields {
		display: grid;
		gap: 14px;
	}
	tr[draggable='true'] {
		cursor: grab;
	}
</style>
