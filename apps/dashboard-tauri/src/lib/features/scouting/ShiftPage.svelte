<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { untrack } from 'svelte';
	import {
		Button,
		IconButton,
		Dialog,
		TextField,
		NumberField,
		Checkbox,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import {
		copy,
		validateShifts,
		type FormShift,
	} from '#lib/features/forms/domain.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import { lovatAPI, raise } from '#lib/api/client.ts';
	import { getScouts, scouterScheduleQuery } from '#lib/api/endpoints.ts';
	let { session, onaction }: FeaturePageProps = $props();
	let shifts = $state<FormShift[]>([]),
		editing = $state<FormShift>(),
		people = $state<{ id: string; name: string }[]>([]),
		error = $state(''),
		notice = $state(''),
		loading = $state(false),
		dirty = $state(false);
	const stations = ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'];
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
						people = await session.data.listScouters();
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

	{#if loading}<p role="status">Loading shifts…</p>{/if}{#if error}<p
			role="alert"
			class="notice danger"
		>
			{error}
		</p>{/if}{#if notice}<p role="status" class="notice">{notice}</p>{/if}
	{#each shifts as shift}<div class="card">
			<h2>{shift.name || 'Shift'} · Q{shift.start}–Q{shift.end}</h2>
			{#each stations as station}<p>
					{station} · {(shift.slots[station] ?? [])
						.map(
							(id) =>
								people.find((p) => p.id === id)?.name ?? 'Archived scouter',
						)
						.join(', ') || 'Unassigned'}
				</p>{/each}{#if editable}<Button
					variant="tertiary"
					onclick={() => (editing = copy(shift))}>Edit shift</Button
				><Button
					variant="tertiary"
					onclick={() => {
						const start = Math.max(0, ...shifts.map((s) => s.end)) + 1;
						editing = {
							...copy(shift),
							id: crypto.randomUUID(),
							name: shift.name + ' copy',
							start,
							end: start + (shift.end - shift.start),
						};
					}}>Duplicate</Button
				><Button
					variant="danger"
					onclick={() => stage(shifts.filter((s) => s.id !== shift.id))}
					>Delete shift</Button
				>{/if}
		</div>{:else}<EmptyState
			title="No shifts"
			body="Scouting stations remain unassigned until an event plan is saved."
		/>{/each}
	{#if editable}<Button variant="secondary" onclick={create}>Add shift</Button
		>{/if}
	{#snippet footer()}<Button
			disabled={!editable || !dirty || saving}
			onclick={save}>{saving ? 'Saving…' : 'Save assignments'}</Button
		>{/snippet}
</Page>
<Dialog
	open={!!editing}
	onclose={() => (editing = undefined)}
	title="Edit shift"
	><div class="fields">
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
			{#each stations as station}<fieldset>
					<legend>{station}</legend>{#each people as person}<Checkbox
							label={person.name}
							checked={editing.slots[station]?.includes(person.id) ?? false}
							onchange={(e) => {
								if (!editing) return;
								editing.slots[station] = (e.currentTarget as HTMLInputElement)
									.checked
									? [...(editing.slots[station] ?? []), person.id]
									: (editing.slots[station] ?? []).filter(
											(id) => id !== person.id,
										);
							}}
						/>{/each}
				</fieldset>{/each}{/if}{#if error}<p role="alert">{error}</p>{/if}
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
	fieldset {
		border: 0;
		padding: 0;
		display: grid;
		gap: 8px;
	}
</style>
