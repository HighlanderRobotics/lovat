<script lang="ts">
	import { untrack, onMount } from 'svelte';
	import { readSharedDraft, writeSharedDraft } from './draft-sync.ts';
	import {
		Button,
		Dialog,
		SearchField,
		Select,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import {
		availableRanks,
		canRecord,
		draftAlliances,
		draftStatus,
		newDraft,
		parseDraft,
		recordDraft,
		undoDraft,
	} from './live-draft.ts';
	import { rankDelta, partnerRanks, type Assessments } from './planning.ts';

	interface Props {
		partition: string;
		eventId: string;
		shared: boolean;
		teams: number[];
		roster?: { number: number; name: string }[];
		scores?: Record<number, number | undefined>;
		assessments: Assessments;
		editable: boolean;
	}
	let {
		partition,
		eventId,
		shared,
		teams,
		roster,
		scores,
		assessments,
		editable,
	}: Props = $props();
	// The caller keys this component by account, event and picklist.
	let plan = $state(
		untrack(() =>
			parseDraft(
				shared ? null : loadDraft(partition, 'live-draft', null),
				teams,
				roster ? [...teams, ...roster.map((row) => row.number)] : undefined,
			),
		),
	);
	let revision = $state('new');
	let loaded = $state(false);
	let pending = $state(false);
	let alive = true;
	let generation = 0;
	let refreshBusy = false;
	const mayWrite = $derived(editable && loaded && !pending);
	let timer: ReturnType<typeof setInterval> | undefined;
	async function refresh() {
		if (!shared || pending || !alive || refreshBusy) return;
		refreshBusy = true;
		const request = ++generation;
		try {
			const row = await readSharedDraft(eventId);
			if (!alive || pending || request !== generation) return;
			revision = row?.revision ?? 'new';
			plan = row ? parseDraft(row.value, teams, undefined) : newDraft(teams);
			loaded = true;
			error = '';
		} catch (e) {
			if (!alive || request !== generation) return;
			loaded = false;
			error =
				e instanceof Error ? e.message : 'Could not load the shared draft.';
		} finally {
			refreshBusy = false;
		}
	}
	onMount(() => {
		if (shared) {
			void refresh();
			timer = setInterval(refresh, 3000);
		} else {
			loaded = true;
			if (editable && !loadDraft(partition, 'live-draft', null))
				error = saveDraft(partition, 'live-draft', plan) ?? '';
		}
		return () => {
			alive = false;
			clearInterval(timer);
		};
	});
	let query = $state('');
	let team = $state<number | null>(null);
	let alliance = $state('1');
	let slot = $state('captain');
	let error = $state('');
	let confirmReset = $state(false);
	const alliances = $derived(draftAlliances(plan));
	const ranks = $derived(availableRanks(plan, teams));
	const baseline = $derived(partnerRanks(plan.baseline));
	const names = $derived(
		new Map((roster ?? []).map((row) => [row.number, row.name])),
	);
	const allTeams = $derived([
		...new Set([
			...teams,
			...(roster ?? []).map((row) => row.number),
			...plan.actions.map((action) => action.team),
		]),
	]);
	const visible = $derived(
		allTeams.filter((number) =>
			[number, names.get(number)].some((value) =>
				String(value ?? '')
					.toLowerCase()
					.includes(query.trim().toLowerCase()),
			),
		),
	);
	const target = $derived(
		team === null
			? null
			: slot === 'crossed'
				? ({ team, slot: 'crossed' } as const)
				: {
						team,
						slot: slot as 'captain' | 'first' | 'second',
						alliance: Number(alliance),
					},
	);
	const clock = $derived(
		alliances.find((row) => row.captain && row.first === undefined) ??
			[...alliances]
				.reverse()
				.find((row) => row.captain && row.second === undefined),
	);
	async function persist(next: typeof plan) {
		if (!mayWrite) return;
		if (!shared) {
			plan = next;
			error = saveDraft(partition, 'live-draft', plan) ?? '';
			return;
		}
		pending = true;
		generation++;
		const commandId = crypto.randomUUID();
		try {
			const saved = await writeSharedDraft(eventId, next, revision, commandId);
			if (!alive) return;
			plan = parseDraft(saved.value, teams, undefined);
			revision = saved.revision;
			error = '';
		} catch (e) {
			if (!alive) return;
			loaded = false;
			error =
				(e instanceof Error ? e.message : 'Save failed') +
				' Reload before recording another action.';
		} finally {
			pending = false;
		}
	}
	function open(number: number) {
		team = number;
		slot = 'crossed';
	}
	function record() {
		if (!target || !allTeams.includes(target.team) || !canRecord(plan, target))
			return;
		persist(recordDraft(plan, target));
		team = null;
	}
</script>

<section class="draft" aria-label="Live draft">
	<div class="toolbar">
		<div>
			<strong>Alliance selection</strong><small
				>{shared
					? pending
						? 'Saving…'
						: loaded
							? 'Shared with your team · Updates every 3 seconds'
							: 'Waiting for shared draft'
					: 'Local practice draft'}</small
			>
		</div>
		<SearchField
			label="Search draft teams"
			placeholder="Search teams"
			bind:value={query}
		/>
		<Button
			variant="secondary"
			disabled={!mayWrite || !plan.actions.length}
			onclick={() => persist(undoDraft(plan))}>Undo last action</Button
		>
		<Button
			variant="secondary"
			disabled={!mayWrite}
			onclick={() => (confirmReset = true)}>Reset draft</Button
		>
	</div>
	{#if error}<p role="alert">{error}</p>{/if}
	<div class="split">
		<section class="surface ranking" aria-label="Draft rankings">
			{#if visible.length}
				<table>
					<thead
						><tr
							><th scope="col">Pre-draft rank</th><th scope="col"
								>Available rank</th
							><th scope="col">Δ rank</th><th scope="col">Team</th><th
								scope="col">Score</th
							><th scope="col">Tier</th><th scope="col">DNP reason</th><th
								scope="col">Draft status</th
							>{#if editable}<th scope="col">Action</th>{/if}</tr
						></thead
					>
					<tbody
						>{#each visible as number (number)}
							{@const status = draftStatus(plan, number)}
							{@const delta = rankDelta(
								baseline.get(number),
								ranks.get(number),
							)}
							<tr class:unavailable={status !== 'Available'}>
								<td>{baseline.get(number) ?? '—'}</td>
								<td>{ranks.get(number) ?? '—'}</td>
								<td>{delta === null ? '—' : delta > 0 ? `+${delta}` : delta}</td
								>
								<td><strong>{number}</strong> {names.get(number) ?? ''}</td>
								<td>{scores?.[number]?.toFixed(1) ?? '—'}</td>
								<td>{assessments[number]?.tier || '—'}</td>
								<td class="reason">{assessments[number]?.dnpReason || '—'}</td>
								<td>{status}</td>
								{#if editable}<td
										><button
											class="draft-action"
											disabled={!mayWrite || status !== 'Available'}
											onclick={() => open(number)}
											aria-label={'Record draft action for ' + number}
											>Record</button
										></td
									>{/if}
							</tr>
						{/each}</tbody
					>
				</table>
			{:else}<EmptyState title="No matching teams" />{/if}
		</section>
		<aside>
			<section class="surface status" aria-label="On the clock">
				<h2>
					{clock
						? `Next open pick · Alliance ${clock.alliance}`
						: 'Alliance captains'}
				</h2>
				<p>
					{clock
						? `Captain · ${clock.captain} ${names.get(clock.captain!) ?? ''}`
						: 'Record captains to begin.'}
				</p>
			</section>
			<section class="surface alliance-picks" aria-label="Alliance picks">
				<h2>Alliance picks</h2>
				<table>
					<thead
						><tr
							><th scope="col">Alliance</th><th scope="col">Captain</th><th
								scope="col">Pick 1</th
							><th scope="col">Pick 2</th></tr
						></thead
					>
					<tbody
						>{#each alliances as row (row.alliance)}
							<tr class:active={row.alliance === clock?.alliance}
								><td>A{row.alliance}</td><td>{row.captain ?? '—'}</td><td
									>{row.first ?? '—'}</td
								><td>{row.second ?? '—'}</td></tr
							>
						{/each}</tbody
					>
				</table>
			</section>
		</aside>
	</div>
</section>

<Dialog
	open={team !== null}
	onclose={() => {
		team = null;
	}}
	title={'Draft action · ' + (team ?? '')}
>
	<Select
		label="Action"
		items={[
			{ value: 'captain', label: 'Alliance captain' },
			{ value: 'first', label: 'First pick' },
			{ value: 'second', label: 'Second pick' },
			{ value: 'crossed', label: 'Cross off team' },
		]}
		bind:value={() => slot, (value) => (slot = value ?? 'crossed')}
	/>
	{#if slot !== 'crossed'}<Select
			label="Alliance"
			items={alliances.map((row) => ({
				value: String(row.alliance),
				label: 'Alliance ' + row.alliance,
			}))}
			bind:value={() => alliance, (value) => (alliance = value ?? '1')}
		/>{/if}
	{#if target && !canRecord(plan, target)}<small
			>Choose an open slot. Captains and earlier picks must be recorded first.</small
		>{/if}
	{#snippet actions()}<Button variant="secondary" onclick={() => (team = null)}
			>Cancel</Button
		><Button
			disabled={!mayWrite || !target || !canRecord(plan, target)}
			onclick={record}>Record action</Button
		>{/snippet}
</Dialog>
<Dialog bind:open={confirmReset} title="Reset draft?">
	<p>
		This clears the recorded picks for this tournament and replaces the
		pre-draft snapshot with the current picklist.
	</p>
	{#snippet actions()}<Button
			variant="secondary"
			onclick={() => (confirmReset = false)}>Cancel</Button
		><Button
			variant="danger"
			onclick={() => {
				persist(newDraft(teams));
				confirmReset = false;
			}}>Reset</Button
		>{/snippet}
</Dialog>

<style>
	.toolbar {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 18px;
	}
	.toolbar > div:first-child {
		flex: 1;
		min-width: 180px;
	}
	.toolbar small {
		display: block;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
	}
	.split {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(220px, 1fr);
		gap: 20px;
		align-items: start;
	}
	.surface {
		overflow: auto;
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #252525);
		border-radius: 10px;
	}
	.ranking {
		max-height: calc(100dvh - 235px);
	}
	aside {
		min-width: 0;
		display: grid;
		gap: 12px;
	}
	.status {
		padding: 14px;
	}
	.status h2,
	.alliance-picks h2 {
		font-size: 16px;
		margin: 0 0 8px;
	}
	.status p {
		margin: 0;
	}
	.alliance-picks h2 {
		padding: 8px 14px;
		margin: 0;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: start;
		font-size: 12px;
		line-height: 18px;
		font-variant-numeric: tabular-nums;
	}
	th {
		position: sticky;
		top: 0;
		background: var(--mg-surface, #2d2b33);
		font-weight: 500;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	th,
	td {
		padding: 8px;
		white-space: nowrap;
		border-bottom: 1px solid var(--mg-line-subtle, #373737);
	}
	.reason {
		max-width: 180px;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	tr.unavailable td:nth-child(4) {
		text-decoration: line-through;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	tr.active {
		background: var(--mg-line-subtle, #373737);
	}
	.draft-action {
		border: 1px solid var(--mg-line-subtle, #424242);
		background: transparent;
		color: inherit;
		border-radius: 4px;
		font: inherit;
		padding: 4px 8px;
		cursor: pointer;
	}
	.draft-action:disabled {
		opacity: 0.4;
		cursor: default;
	}
	@media (max-width: 1000px) {
		.split {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
