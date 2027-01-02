<script lang="ts">
	import { untrack, onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import type { TeamSummary } from '#lib/data/model.ts';
	import {
		acknowledgeWrite,
		DraftSyncError,
		prepareWrite,
		readSharedDraft,
		writeSharedDraft,
		type DraftJournal,
	} from './draft-sync.ts';
	import {
		Button,
		IconButton,
		Checkbox,
		Dialog,
		SearchField,
		Select,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import {
		csvCell,
		downloadText,
		loadDraft,
		saveDraft,
	} from '#lib/shared/workspace/storage.ts';
	import {
		availableRanks,
		canRecord,
		draftAlliances,
		draftStatus,
		draftTurn,
		projectedCaptains,
		prepareDraftTurn,
		type DraftAction,
		type DraftTeamContext,
		type DraftPlan,
		newDraft,
		parseDraft,
		recordDraft,
		undoDraft,
		upgradePracticeSetup,
		orderDraftTeams,
	} from './live-draft.ts';
	import { rankDelta, partnerRanks, type Assessments } from './planning.ts';

	interface Props {
		partition: string;
		eventId: string;
		shared: boolean;
		teams: number[];
		roster?: TeamSummary[];
		qualificationOrder?: number[];
		scores?: Record<number, number | undefined>;
		assessments: Assessments;
		context?: DraftTeamContext;
		editable: boolean;
		ourTeam?: number;
		sharedPartition?: string;
	}
	let {
		partition,
		eventId,
		shared,
		teams,
		roster,
		qualificationOrder,
		scores,
		assessments,
		context = {},
		editable,
		ourTeam,
		sharedPartition,
	}: Props = $props();
	// Local practice and shared drafts use separate account/event storage keys.
	const journalKey = 'shared-live-draft-outbox';
	let journal = $state<DraftJournal | null>(
		untrack(() =>
			shared ? loadDraft(sharedPartition ?? partition, journalKey, null) : null,
		),
	);
	function initialPracticePlan() {
		const saved = parseDraft(
			loadDraft(partition, 'live-draft', null),
			teams,
			roster ? [...teams, ...roster.map((row) => row.number)] : undefined,
			qualificationOrder,
		);
		const upgraded = upgradePracticeSetup(saved, qualificationOrder);
		if (saved !== upgraded) {
			const archived = saveDraft(partition, 'live-draft-legacy-setup', saved);
			if (archived) return saved;
			if (saveDraft(partition, 'live-draft', upgraded)) return saved;
		}
		return upgraded;
	}
	let plan = $state(
		untrack(
			() =>
				journal?.working ??
				(shared ? newDraft(teams, qualificationOrder) : initialPracticePlan()),
		),
	);
	let revision = $state(untrack(() => journal?.revision ?? 'new'));
	let loaded = $state(untrack(() => !!journal));
	let pending = $state(false);
	let conflict = $state(false);
	let alive = true;
	let generation = 0;
	let refreshBusy = false;
	const mayWrite = $derived(editable && loaded && !conflict);
	function storeJournal(value: DraftJournal | null) {
		journal = value;
		return saveDraft(sharedPartition ?? partition, journalKey, value);
	}
	async function refresh() {
		if (!shared || journal || !alive || refreshBusy) return;
		refreshBusy = true;
		const request = ++generation;
		try {
			const row = await readSharedDraft(eventId);
			if (!alive || journal || request !== generation) return;
			const nextRevision = row?.revision ?? 'new';
			if (loaded && revision !== nextRevision) selected = null;
			revision = nextRevision;
			plan = row
				? parseDraft(row.value, teams, undefined, qualificationOrder)
				: newDraft(teams, qualificationOrder);
			loaded = true;
			error = '';
		} catch (e) {
			if (!alive || request !== generation) return;
			error = loaded
				? 'Offline. Changes will sync when you reconnect.'
				: e instanceof Error
					? e.message
					: 'Could not load the shared draft.';
		} finally {
			refreshBusy = false;
		}
	}
	async function flush() {
		if (!alive || !editable || !journal || pending || conflict) return;
		pending = true;
		const sending = prepareWrite(journal, crypto.randomUUID());
		const storageError = storeJournal(sending);
		try {
			const saved = await writeSharedDraft(
				eventId,
				sending.sent.plan,
				sending.revision,
				sending.sent.commandId,
			);
			if (!alive || !journal) return;
			revision = saved.revision;
			const next = acknowledgeWrite(journal, revision);
			error = storeJournal(next) ?? '';
			if (!next)
				plan = parseDraft(saved.value, teams, undefined, qualificationOrder);
		} catch (e) {
			if (!alive) return;
			if (
				e instanceof DraftSyncError &&
				e.status < 500 &&
				e.status !== 429 &&
				e.status !== 408
			)
				conflict = true;
			error =
				storageError ??
				(conflict && e instanceof Error
					? e.message
					: 'Not synced yet. Your picks are queued on this device.');
		} finally {
			pending = false;
		}
	}
	function checkSync() {
		if (journal) void flush();
		else void refresh();
	}
	onMount(() => {
		if (shared) {
			checkSync();
			const timer = setInterval(checkSync, 3000);
			window.addEventListener('online', checkSync);
			return () => {
				alive = false;
				clearInterval(timer);
				window.removeEventListener('online', checkSync);
			};
		}
		loaded = true;
	});
	let query = $state('');
	let availableOnly = $state(false);
	let orderMode = $state<'qual' | 'picklist'>('qual');
	let selected = $state<number | null>(null);
	let settingsOpen = $state(false);
	let backupsOpen = $state(false);
	let historyOpen = $state(false);
	let team = $state<number | null>(null);
	let alliance = $state('1');
	let slot = $state('captain');
	let error = $state('');
	let confirmReset = $state(false);
	let confirmSkip = $state(false);
	let confirmDiscard = $state(false);
	let backupPick = $state<'first' | 'second' | null>(null);
	let backupTeam = $state('');

	const alliances = $derived(draftAlliances(plan));
	const ranks = $derived(availableRanks(plan, plan.baseline));
	const baseline = $derived(partnerRanks(plan.baseline));
	const identities = $derived(
		new Map((roster ?? []).map((row) => [row.number, row])),
	);
	const names = $derived(
		new Map((roster ?? []).map((row) => [row.number, row.name])),
	);
	const allTeams = $derived([
		...new Set([
			...plan.baseline,
			...teams,
			...(roster ?? []).map((row) => row.number),
			...plan.actions.flatMap((action) =>
				'team' in action ? [action.team] : [],
			),
		]),
	]);
	const officialOrder = $derived(
		plan.qualificationOrder?.length
			? plan.qualificationOrder
			: qualificationOrder,
	);
	const qualRanks = $derived(partnerRanks(officialOrder ?? []));
	const qualMode = $derived(orderMode === 'qual' && !!officialOrder?.length);
	const orderedTeams = $derived(
		qualMode ? orderDraftTeams(allTeams, officialOrder) : allTeams,
	);
	// Standings may load after the draft mounts. Do not rewrite the order of a started draft.
	$effect(() => {
		const order = qualificationOrder;
		if (
			order?.length &&
			loaded &&
			!journal &&
			!plan.actions.length &&
			(plan.format !== 'frc-sequential' ||
				plan.qualificationOrder?.join(',') !== order.join(','))
		) {
			plan = {
				...plan,
				...newDraft(plan.baseline, order),
				allianceCount: plan.allianceCount ?? 8,
			};
		}
	});
	const visible = $derived(
		orderedTeams.filter(
			(number) =>
				(!availableOnly ||
					(clock
						? canCurrentPick(number)
						: draftStatus(plan, number) === 'Available')) &&
				[number, names.get(number)].some((value) =>
					String(value ?? '')
						.toLowerCase()
						.includes(query.trim().toLowerCase()),
				),
		),
	);
	const preparedPlan = $derived(prepareDraftTurn(plan));
	const clock = $derived(draftTurn(preparedPlan));
	const projected = $derived(projectedCaptains(plan));
	const rankedDraft = $derived(
		plan.format === 'frc-sequential' && !!plan.qualificationOrder?.length,
	);
	const firstPickRecorded = $derived(
		alliances.some((row) => row.first !== undefined),
	);
	// A1 is known at the beginning; after the first selection the remaining provisional
	// captains fill from standings and shift as higher seeds are selected.
	const shownCaptains = $derived(
		rankedDraft && !firstPickRecorded
			? new Map([...projected].filter(([alliance]) => alliance === 1))
			: projected,
	);
	const historyActions = $derived(
		rankedDraft
			? plan.actions.filter((action) => action.slot !== 'captain')
			: plan.actions,
	);
	function planFor(action: DraftAction) {
		return 'alliance' in action && action.slot !== 'captain'
			? preparedPlan
			: plan;
	}
	const totalSlots = $derived(
		alliances.length *
			((rankedDraft ? 2 : 3) + Number(!!plan.fourTeamAlliances)),
	);
	const completedSlots = $derived(
		alliances.reduce(
			(sum, row) =>
				sum +
				Number(!rankedDraft && row.captain !== undefined) +
				Number(row.first !== undefined) +
				Number(row.second !== undefined) +
				Number(!!plan.fourTeamAlliances && row.third !== undefined),
			0,
		),
	);
	const remaining = $derived(
		allTeams.filter((number) =>
			clock
				? canCurrentPick(number)
				: draftStatus(plan, number) === 'Available',
		).length,
	);
	const phase = $derived(
		clock?.slot === 'captain'
			? 'Captain selection'
			: clock?.slot === 'first'
				? 'Round 1'
				: clock?.slot === 'second'
					? 'Round 2'
					: clock?.slot === 'third'
						? 'Round 3'
						: 'Complete',
	);
	const selectionAction: DraftAction | null = $derived(
		selected !== null && clock
			? { team: selected, slot: clock.slot, alliance: clock.alliance }
			: null,
	);
	const canSelect = $derived(
		!!selectionAction && canRecord(planFor(selectionAction), selectionAction),
	);
	function canCurrentPick(number: number) {
		return (
			!!clock &&
			canRecord(preparedPlan, {
				team: number,
				slot: clock.slot,
				alliance: clock.alliance,
			})
		);
	}
	function recordTeam(number: number | null) {
		if (number === null || !clock || !mayWrite || !allTeams.includes(number))
			return;
		const action: DraftAction = {
			team: number,
			slot: clock.slot,
			alliance: clock.alliance,
		};
		const before = planFor(action);
		if (!canRecord(before, action)) return;
		persist(recordDraft(before, action));
		selected = null;
		query = '';
	}
	function recordSelected() {
		recordTeam(selected);
	}
	function cross(number: number) {
		const action: DraftAction = { team: number, slot: 'crossed' };
		if (!mayWrite || !canRecord(plan, action)) return;
		persist(recordDraft(plan, action));
		if (selected === number) selected = null;
	}
	function actionLabel(action: DraftAction): string {
		if (action.slot === 'crossed') return 'Crossed off';
		if (action.slot === 'declined') return 'Declined';
		if (
			action.slot === 'skip-first' ||
			action.slot === 'skip-second' ||
			action.slot === 'skip-third'
		)
			return 'Skipped pick';
		return action.slot === 'captain'
			? 'Captain'
			: action.slot === 'first'
				? 'First pick'
				: action.slot === 'second'
					? 'Second pick'
					: 'Third pick';
	}
	const target: DraftAction | null = $derived(
		team === null
			? null
			: slot === 'crossed' || slot === 'declined'
				? { team, slot }
				: {
						team,
						slot: slot as 'captain' | 'first' | 'second' | 'third',
						alliance: Number(alliance),
					},
	);
	const rowIsOurs = (row: (typeof alliances)[number]) =>
		ourTeam !== undefined &&
		[row.captain, row.first, row.second, row.third].includes(ourTeam);
	function persist(next: DraftPlan) {
		if (!mayWrite) return;
		plan = next;
		if (!shared) {
			error = saveDraft(partition, 'live-draft', next) ?? '';
			return;
		}
		generation++;
		error = storeJournal({ ...(journal ?? { revision }), working: next }) ?? '';
		void flush();
	}
	function open(number: number) {
		team = number;
		slot = clock?.slot ?? 'crossed';
		alliance = String(clock?.alliance ?? 1);
	}
	function record() {
		if (
			!target ||
			!('team' in target) ||
			!allTeams.includes(target.team) ||
			!canRecord(planFor(target), target)
		)
			return;
		persist(recordDraft(planFor(target), target));
		if (selected === team) selected = null;
		team = null;
	}
	function skip() {
		if (clock && clock.slot !== 'captain')
			persist(
				recordDraft(preparedPlan, {
					slot:
						clock.slot === 'first'
							? 'skip-first'
							: clock.slot === 'second'
								? 'skip-second'
								: 'skip-third',
					alliance: clock.alliance,
				}),
			);
		confirmSkip = false;
		selected = null;
	}
	function changeBackup(pick: 'first' | 'second', next: number[]) {
		persist({
			...plan,
			backups: { first: [], second: [], ...plan.backups, [pick]: next },
		});
	}
	function printSheet() {
		const rows = [
			[
				'Alliance',
				'Captain',
				'Pick 1',
				'Pick 2',
				...(plan.fourTeamAlliances ? ['Pick 3'] : []),
				'Our alliance',
			],
			...alliances.map((row) => [
				row.alliance,
				row.captain,
				row.first,
				row.second,
				...(plan.fourTeamAlliances ? [row.third] : []),
				rowIsOurs(row) ? 'Yes' : '',
			]),
			[],
			['Backup candidates', ...(plan.backups?.first ?? [])],
			['Round 2 backups', ...(plan.backups?.second ?? [])],
		];
		downloadText(
			`alliance-selection-${eventId}${journal ? '-unsynced' : ''}.csv`,
			rows.map((row) => row.map(csvCell).join(',')).join('\n'),
			'text/csv',
		);
	}
	async function discardLocal() {
		if (pending) return;
		confirmDiscard = false;
		error = storeJournal(null) ?? '';
		conflict = false;
		loaded = false;
		plan = newDraft(teams, qualificationOrder);
		selected = null;
		await refresh();
	}
</script>

<section class="draft" aria-label="Live draft">
	<header class="draft-top">
		<div class="draft-heading">
			<span
				class="sync-label"
				class:online={shared && loaded && !conflict && !journal && !pending}
				><span class="sync-dot"></span>{shared
					? conflict
						? 'Sync paused'
						: pending
							? 'Saving…'
							: journal
								? 'Offline changes queued'
								: loaded
									? 'Team draft · Synced'
									: 'Connecting…'
					: 'Local practice draft'}</span
			>
		</div>
		<div class="draft-controls">
			<IconButton
				variant="tertiary"
				label="Undo last action"
				disabled={!mayWrite || !plan.actions.length}
				onclick={() => {
					persist(undoDraft(plan));
					selected = null;
				}}
			>
				{#snippet icon()}<Icon name="undo" size={24} />{/snippet}
			</IconButton>
			<IconButton
				variant="tertiary"
				label="Export print sheet"
				onclick={printSheet}
				>{#snippet icon()}<Icon
						name="download"
						size={24}
					/>{/snippet}</IconButton
			>
			<IconButton
				variant="tertiary"
				label="Draft settings"
				onclick={() => (settingsOpen = true)}
				>{#snippet icon()}<Icon
						name="settings"
						size={24}
					/>{/snippet}</IconButton
			>
		</div>
	</header>
	{#if conflict}
		<div class="sync-tools">
			<Button variant="secondary" onclick={() => (confirmDiscard = true)}
				>Use shared draft</Button
			><Button variant="secondary" onclick={printSheet}
				>Keep a copy of local picks</Button
			>
		</div>
	{/if}
	{#if error}<p class="draft-error" role="alert">{error}</p>{/if}
	{#if (plan.format !== 'frc-sequential' || (!plan.qualificationOrder?.length && qualificationOrder?.length)) && plan.actions.length}<p
			class="legacy-order"
		>
			This saved draft uses the older selection order.
			<Button
				variant="secondary"
				disabled={!mayWrite}
				onclick={() => (confirmReset = true)}>Start fresh</Button
			>
		</p>{/if}
	<section class="clock-bar" aria-label="On the clock">
		<div class="clock-title">
			<span class="phase">{phase}</span>
			<h2>
				{clock
					? `A${clock.alliance} · ${clock.slot === 'captain' ? 'Set captain' : clock.slot === 'first' ? 'First pick' : clock.slot === 'second' ? 'Second pick' : 'Third pick'}`
					: 'Draft complete'}
			</h2>
			{#if clock?.captain}<span class="clock-captain"
					>Captain {clock.captain} · {names.get(clock.captain) ?? ''}</span
				>{/if}
		</div>
		<div class="progress-block">
			<div class="progress-label">
				<span
					>{completedSlots} / {totalSlots}
					{rankedDraft ? 'picks' : 'slots'}</span
				><span>{remaining} available</span>
			</div>
			<div
				class="progress-track"
				role="progressbar"
				aria-label="Draft completion"
				aria-valuenow={completedSlots}
				aria-valuemax={totalSlots}
			>
				<span style:width={(100 * completedSlots) / totalSlots + '%'}></span>
			</div>
			<div class="phase-steps">
				<span
					class:current-phase={clock?.slot === 'captain' ||
						clock?.slot === 'first'}>Round 1 · A1–A{alliances.length}</span
				><Icon name="chevron_right" size={14} /><span
					class:current-phase={clock?.slot === 'second'}
					>Round 2 · A{alliances.length}–A1</span
				>{#if plan.fourTeamAlliances}<Icon
						name="chevron_right"
						size={14}
					/><span class:current-phase={clock?.slot === 'third'}
						>Round 3 · A1–A{alliances.length}</span
					>{/if}
			</div>
		</div>
		<div class="record-block">
			{#if selected !== null}
				<div class="selected-team">
					<TeamLogo
						number={selected}
						src={identities.get(selected)?.branding.logo}
						color={identities.get(selected)?.branding.color ?? 'transparent'}
						size={30}
						imageSize={26}
					/><strong>{selected}</strong><button
						class="plain"
						aria-label="Clear selected team"
						onclick={() => (selected = null)}
						><Icon name="close" size={16} /></button
					>
				</div>
			{:else}<span class="select-hint">Select a team</span>{/if}
			{#if clock}<Button
					disabled={!mayWrite || !canSelect}
					onclick={recordSelected}
					>{clock.slot === 'captain' ? 'Set captain' : 'Record pick'}</Button
				>{/if}
			{#if clock && clock.slot !== 'captain'}<IconButton
					variant="tertiary"
					label="Skip this pick"
					disabled={!mayWrite}
					onclick={() => (confirmSkip = true)}
					>{#snippet icon()}<Icon
							name="skip_next"
							size={22}
						/>{/snippet}</IconButton
				>{/if}
		</div>
	</section>
	<div class="split">
		<section class="ranking" aria-label="Draft rankings">
			<div class="table-toolbar">
				<SearchField
					label="Search draft teams"
					placeholder="Search teams"
					bind:value={query}
				/>
				{#if officialOrder?.length}<div
						class="view-toggle"
						role="group"
						aria-label="Draft team order"
					>
						<button
							class:chosen={qualMode}
							aria-pressed={qualMode}
							onclick={() => (orderMode = 'qual')}>Qual rank</button
						>
						<button
							class:chosen={!qualMode}
							aria-pressed={!qualMode}
							onclick={() => (orderMode = 'picklist')}>Picklist</button
						>
					</div>{/if}
				<div class="view-toggle" role="group" aria-label="Team visibility">
					<button
						class:chosen={!availableOnly}
						aria-pressed={!availableOnly}
						onclick={() => (availableOnly = false)}>All</button
					><button
						class:chosen={availableOnly}
						aria-pressed={availableOnly}
						onclick={() => (availableOnly = true)}
						>Available <span>{remaining}</span></button
					>
				</div>
			</div>
			<div class="table-scroll">
				{#if visible.length}
					<table class="rank-table">
						<thead
							><tr
								><th
									scope="col"
									class="rank"
									aria-sort={qualMode ? 'ascending' : undefined}
									>{qualMode ? 'Qual' : 'Pick'}</th
								><th scope="col" class="team-title">Team</th><th
									scope="col"
									class="draft-center"
									title={qualMode || !officialOrder?.length
										? 'Original picklist ranking'
										: 'Qualification ranking'}
									>{qualMode || !officialOrder?.length
										? 'List rank'
										: 'Qual rank'}</th
								><th scope="col" class="draft-center" title="Picklist score"
									>Score</th
								><th scope="col">Status</th>{#if editable}<th
										scope="col"
										class="row-actions-heading"
										><span class="sr-only">Actions</span></th
									>{/if}</tr
							></thead
						>
						<tbody
							>{#each visible as number (number)}
								{@const status = draftStatus(plan, number)}
								{@const delta = rankDelta(
									baseline.get(number),
									ranks.get(number),
								)}
								{@const identity = identities.get(number)}
								<tr
									class:unavailable={status !== 'Available'}
									class:selected={selected === number}
									data-team={number}
									ondblclick={(event) => {
										const button = (event.target as Element).closest('button');
										if (!button || button.classList.contains('team-button'))
											recordTeam(number);
									}}
								>
									<td class="rank"
										><span
											>{(qualMode ? qualRanks : ranks).get(number) ?? '—'}</span
										>{#if !qualMode && delta !== null && delta !== 0 && status === 'Available'}<small
												class="rank-delta"
												title="Rank change"
												>{delta > 0 ? '+' + delta : delta}</small
											>{/if}</td
									>
									<td
										><button
											class="team-button"
											aria-label={'Select team ' + number}
											aria-pressed={selected === number}
											title={canCurrentPick(number) && mayWrite
												? 'Double-click to record pick'
												: undefined}
											onclick={() =>
												(selected = selected === number ? null : number)}
										>
											<TeamLogo
												{number}
												src={identity?.branding.logo}
												color={identity?.branding.color ?? 'transparent'}
												size={36}
												imageSize={32}
											/>
											<span class="team-identity"
												><span class="team-number"
													>{identity?.displayNumber ||
														number}{#if assessments[number]?.tier}<span
															class="tier">{assessments[number].tier}</span
														>{/if}</span
												><small>{names.get(number) ?? ''}</small
												>{#if assessments[number]?.dnpReason}<small
														class="dnp-note"
														title={assessments[number].dnpReason}
														>{assessments[number].dnpReason}</small
													>{/if}</span
											>
										</button></td
									>
									<td class="draft-center secondary"
										>{(qualMode || !officialOrder?.length
											? baseline
											: qualRanks
										).get(number) ?? '—'}</td
									><td class="draft-center"
										>{scores?.[number]?.toFixed(1) ?? '—'}</td
									>
									<td
										><span
											class="team-status"
											class:taken={status !== 'Available'}
											>{status === 'Available' && clock?.captain === number
												? 'Captain · A' + clock.alliance
												: status === 'Available' &&
													  [...shownCaptains.values()].includes(number)
													? 'Alliance lead'
													: status}</span
										></td
									>
									{#if editable}<td class="row-actions"
											><button
												class="plain cross"
												title="Cross off team"
												aria-label={'Cross off team ' + number}
												disabled={!mayWrite || status !== 'Available'}
												onclick={() => cross(number)}
												><Icon name="close" size={19} /></button
											>
											<button
												class="plain"
												title="More draft actions"
												aria-label={'Record draft action for ' + number}
												disabled={!mayWrite ||
													(status !== 'Available' && !canCurrentPick(number))}
												onclick={() => open(number)}
												><Icon name="more_horiz" size={22} /></button
											></td
										>{/if}
								</tr>
								{#if selected === number && (context[number]?.notes.length || context[number]?.metrics.length)}
									<tr class="selection-notes"
										><td colspan={editable ? 6 : 5}
											><div class="selection-notes-content">
												{#if context[number]?.metrics.length}
													<div
														class="draft-metrics"
														aria-label="Picklist metrics"
													>
														{#each context[number].metrics as metric}<div>
																<small>{metric.title}</small><strong
																	>{metric.value}</strong
																>
															</div>{/each}
													</div>
												{/if}
												{#each context[number]?.notes ?? [] as note}<div>
														<strong>{note.title}</strong><span>{note.text}</span
														>
													</div>{/each}
											</div></td
										></tr
									>
								{/if}
							{/each}</tbody
						>
					</table>
				{:else}<EmptyState title="No matching teams" />{/if}
			</div>
		</section>
		<aside>
			<section class="alliance-picks" aria-label="Alliance picks">
				<div class="panel-heading">
					<h2>Alliances</h2>
					<span>{alliances.length} alliances</span>
				</div>
				<table class="alliance-table" class:four-team={plan.fourTeamAlliances}>
					<thead
						><tr
							><th scope="col" class="alliance-number">#</th><th scope="col"
								>Captain</th
							><th scope="col">Pick 1</th><th scope="col">Pick 2</th
							>{#if plan.fourTeamAlliances}<th scope="col">Pick 3</th>{/if}</tr
						></thead
					>
					<tbody
						>{#each alliances as row (row.alliance)}
							<tr
								class:active={row.alliance === clock?.alliance}
								class:ours={rowIsOurs(row)}
							>
								<td class="alliance-number"
									><strong>A{row.alliance}</strong>{#if rowIsOurs(row)}<small
											>Ours</small
										>{/if}</td
								>
								{#each plan.fourTeamAlliances ? ['captain', 'first', 'second', 'third'] : ['captain', 'first', 'second'] as key}
									{@const pick = key as
										'captain' | 'first' | 'second' | 'third'}
									{@const projectedLead =
										pick === 'captain' && row.captain === undefined
											? shownCaptains.get(row.alliance)
											: undefined}
									{@const number = row[pick] ?? projectedLead}
									{@const active =
										row.alliance === clock?.alliance && clock.slot === pick}
									<td
										class="slot"
										class:active-slot={active}
										class:projected-lead={projectedLead !== undefined &&
											row.alliance !== clock?.alliance}
										title={projectedLead !== undefined
											? 'Provisional alliance lead; updates after accepted first picks'
											: undefined}
									>
										{#if typeof number === 'number'}{@const identity =
												identities.get(number)}<span class="alliance-team"
												><TeamLogo
													{number}
													src={identity?.branding.logo}
													color={identity?.branding.color ?? 'transparent'}
													size={26}
													imageSize={23}
												/><strong>{identity?.displayNumber || number}</strong
												></span
											>
										{:else if number === 'skipped'}<span class="secondary"
												>Skip</span
											>
										{:else if active}<span class="slot-next"
												><Icon name="add" size={18} />Next</span
											>
										{:else}<span class="secondary">—</span>{/if}
									</td>
								{/each}
							</tr>
						{/each}</tbody
					>
				</table>
			</section>
			<section class="small-panel" aria-label="Recent actions">
				<button
					class="panel-heading expandable"
					aria-expanded={historyOpen}
					onclick={() => (historyOpen = !historyOpen)}
					><span><Icon name="schedule" size={19} /> Recent actions</span><span
						>{historyActions.length}<Icon
							name={historyOpen ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
							size={20}
						/></span
					></button
				>
				{#if historyOpen}
					{#if historyActions.length}<ol class="history-list">
							{#each [...historyActions].reverse().slice(0, 12) as action}
								<li>
									<span>{'team' in action ? action.team : '—'}</span><span
										>{actionLabel(action)}{'alliance' in action
											? ' · A' + action.alliance
											: ''}</span
									>
								</li>
							{/each}
						</ol>{:else}<p class="panel-empty">No actions yet</p>{/if}
				{/if}
			</section>
			<section class="small-panel" aria-label="Backup candidates">
				<button
					class="panel-heading expandable"
					aria-expanded={backupsOpen}
					onclick={() => (backupsOpen = !backupsOpen)}
					><span><Icon name="list-ordered" size={19} /> Backup candidates</span
					><span
						>{(plan.backups?.first.length ?? 0) +
							(plan.backups?.second.length ?? 0)}<Icon
							name={backupsOpen ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
							size={20}
						/></span
					></button
				>
				{#if backupsOpen}{#each ['first', 'second'] as pick}
						{@const round = pick === 'first' ? 'first' : 'second'}
						<div class="backup">
							<strong>{round === 'first' ? 'Pick 1' : 'Pick 2'}</strong>
							{#each plan.backups?.[round] ?? [] as number (number)}
								<div class="backup-item">
									<span
										>{number}
										{names.get(number) ?? ''} · {draftStatus(
											plan,
											number,
										)}</span
									><button
										class="plain"
										aria-label={'Remove backup ' + number}
										disabled={!mayWrite}
										onclick={() =>
											changeBackup(
												round,
												(plan.backups?.[round] ?? []).filter(
													(team) => team !== number,
												),
											)}><Icon name="close" size={17} /></button
									>
								</div>
							{/each}
							<Button
								variant="secondary"
								disabled={!mayWrite ||
									(plan.backups?.[round]?.length ?? 0) >= 6}
								onclick={() => {
									backupTeam = '';
									backupPick = round;
								}}>Add backup</Button
							>
						</div>
					{/each}{/if}
			</section>
		</aside>
	</div>
</section>

<Dialog bind:open={settingsOpen} title="Draft settings">
	{#if !plan.actions.length && !!plan.format}
		<Select
			label="Alliance count"
			items={Array.from({ length: 8 }, (_, i) => ({
				value: String(i + 1),
				label: String(i + 1),
			}))}
			bind:value={
				() => String(plan.allianceCount ?? 8),
				(value) => {
					if (value) persist({ ...plan, allianceCount: Number(value) });
				}
			}
		/>
		{#if !plan.qualificationOrder?.length}<Checkbox
				label="Event rules let declined teams become captains"
				checked={!!plan.allowDeclinedCaptains}
				disabled={!mayWrite}
				onchange={(event) =>
					persist({
						...plan,
						allowDeclinedCaptains: (event.currentTarget as HTMLInputElement)
							.checked,
					})}
			/>{/if}
	{/if}
	{#if plan.format}<Checkbox
			label="Four-team alliances"
			checked={!!plan.fourTeamAlliances}
			disabled={!mayWrite ||
				plan.actions.some(
					(action) => action.slot === 'third' || action.slot === 'skip-third',
				)}
			onchange={(event) =>
				persist({
					...plan,
					fourTeamAlliances: (event.currentTarget as HTMLInputElement).checked,
				})}
		/>{/if}
	<p class="secondary">
		{plan.format === 'frc-sequential'
			? plan.qualificationOrder?.length
				? 'Captains are projected from qualification standings. First picks A1 onward, then second picks in reverse.'
				: 'Qualification ranks unavailable. Confirm each announced captain, then record their first pick. Second picks run in reverse.'
			: plan.format === 'serpentine'
				? 'Legacy captain setup. Reset to use corrected order.'
				: 'Manual draft. Reset to use turn order.'}
		{#if plan.fourTeamAlliances}
			Third picks go from A1 through A{alliances.length}.{/if}
	</p>
	<Button
		variant="secondary"
		disabled={!mayWrite}
		onclick={() => {
			settingsOpen = false;
			confirmReset = true;
		}}>Reset draft</Button
	>
	{#snippet actions()}<Button onclick={() => (settingsOpen = false)}
			>Done</Button
		>{/snippet}
</Dialog>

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
			...(!rankedDraft
				? [{ value: 'captain', label: 'Alliance captain' }]
				: []),
			{ value: 'first', label: 'First pick' },
			{ value: 'second', label: 'Second pick' },
			...(plan.fourTeamAlliances
				? [{ value: 'third', label: 'Third pick' }]
				: []),
			{ value: 'declined', label: 'Record declined invitation' },
			{ value: 'crossed', label: 'Cross off team' },
		]}
		bind:value={() => slot, (value) => (slot = value ?? 'crossed')}
	/>
	{#if !plan.format && slot !== 'crossed' && slot !== 'declined'}<Select
			label="Alliance"
			items={alliances.map((row) => ({
				value: String(row.alliance),
				label: 'Alliance ' + row.alliance,
			}))}
			bind:value={() => alliance, (value) => (alliance = value ?? '1')}
		/>{/if}
	{#if target && !canRecord(planFor(target), target)}<small
			>This team or slot is not eligible for the current turn.</small
		>{/if}
	{#snippet actions()}<Button variant="secondary" onclick={() => (team = null)}
			>Cancel</Button
		><Button
			disabled={!mayWrite || !target || !canRecord(planFor(target), target)}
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
				persist({
					...newDraft(teams, qualificationOrder),
					allianceCount: plan.allianceCount ?? 8,
					...(plan.fourTeamAlliances ? { fourTeamAlliances: true } : {}),
				});
				selected = null;
				confirmReset = false;
			}}>Reset</Button
		>{/snippet}
</Dialog>

<Dialog bind:open={confirmSkip} title="Skip the current pick?">
	<p>
		Record an empty slot only if the event has confirmed the alliance will not
		receive this pick. Do not use this for a temporary pick-timer delay.
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (confirmSkip = false)}
			>Cancel</Button
		>
		<Button disabled={!mayWrite} onclick={skip}>Record skip</Button>
	{/snippet}
</Dialog>
<Dialog bind:open={confirmDiscard} title="Discard unsynced local picks?">
	<p>
		This loads the shared draft without overwriting anyone’s picks. Export your
		local picks first if you need them.
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (confirmDiscard = false)}
			>Cancel</Button
		>
		<Button variant="danger" disabled={pending} onclick={discardLocal}
			>Discard local picks</Button
		>
	{/snippet}
</Dialog>
<Dialog
	open={backupPick !== null}
	onclose={() => (backupPick = null)}
	title="Add backup candidate"
>
	{#if backupPick}
		{@const pick = backupPick}
		<Select
			label="Team"
			items={allTeams
				.filter((number) => !(plan.backups?.[pick] ?? []).includes(number))
				.map((number) => ({
					value: String(number),
					label: `${number} ${names.get(number) ?? ''} · ${draftStatus(plan, number)}`,
				}))}
			bind:value={() => backupTeam, (value) => (backupTeam = value ?? '')}
		/>
	{/if}
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (backupPick = null)}
			>Cancel</Button
		>
		<Button
			disabled={!mayWrite || !backupTeam || !backupPick}
			onclick={() => {
				const pick = backupPick;
				if (!pick) return;
				changeBackup(pick, [
					...(plan.backups?.[pick] ?? []),
					Number(backupTeam),
				]);
				backupPick = null;
			}}>Add</Button
		>
	{/snippet}
</Dialog>

<style>
	.draft {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		gap: 12px;
		height: 100%;
		padding: 0 0 12px;
		box-sizing: border-box;
	}
	.draft-top,
	.draft-heading,
	.draft-controls,
	.sync-tools,
	.selected-team,
	.phase-steps,
	.table-toolbar,
	.backup-item {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.draft-top {
		justify-content: space-between;
		min-height: 40px;
		flex-shrink: 0;
	}
	.sync-label,
	.secondary,
	.phase,
	.clock-captain,
	.select-hint,
	.panel-heading > span {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
	}
	.sync-label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		white-space: nowrap;
	}
	.sync-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #8c8c8c;
	}
	.sync-label.online .sync-dot {
		background: #68bd8e;
	}
	.draft-controls {
		gap: 4px;
	}
	.clock-bar {
		display: grid;
		grid-template-columns: minmax(170px, 1fr) minmax(180px, 1.15fr) minmax(
				220px,
				auto
			);
		align-items: center;
		gap: 24px;
		padding: 16px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #252525);
		flex-shrink: 0;
	}
	.clock-title {
		display: grid;
		gap: 5px;
	}
	.phase {
		text-transform: uppercase;
		font-weight: 600;
		letter-spacing: 0.045em;
		color: var(--mg-primary, #b59aff);
	}
	.clock-title h2 {
		font-size: 20px;
		margin: 0;
		font-weight: 600;
		white-space: nowrap;
	}
	.progress-block {
		display: grid;
		gap: 7px;
		min-width: 0;
	}
	.progress-label {
		display: flex;
		justify-content: space-between;
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-variant-numeric: tabular-nums;
	}
	.progress-track {
		height: 5px;
		background: var(--mg-line-subtle, #424242);
		border-radius: 4px;
		overflow: hidden;
	}
	.progress-track span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--mg-primary, #b59aff);
		transition: width 0.2s ease;
	}
	.phase-steps {
		gap: 4px;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 11px;
		justify-content: center;
	}
	.current-phase {
		color: var(--mg-fg-primary, #e6e6e6);
		font-weight: 600;
	}
	.record-block {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 7px;
	}
	.selected-team {
		border-radius: 6px;
		border: 1px solid var(--mg-line-subtle, #424242);
		padding: 5px 7px;
		gap: 6px;
	}
	.select-hint {
		white-space: nowrap;
	}
	.split {
		display: grid;
		grid-template-columns: minmax(0, 1.65fr) minmax(350px, 1fr);
		flex: 1;
		min-height: 0;
		gap: 16px;
	}
	.ranking {
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
	}
	.table-toolbar {
		flex-wrap: wrap;
		padding: 10px;
		justify-content: space-between;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		flex-shrink: 0;
	}
	.table-toolbar :global(.mg2-search) {
		max-width: 260px;
		flex: 1;
		min-width: 100px;
	}
	.view-toggle {
		display: flex;
		background: var(--mg-surface, #252525);
		padding: 3px;
		gap: 3px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 6px;
	}
	.view-toggle button {
		background: transparent;
		border: none;
		border-radius: 4px;
		color: var(--mg-fg-secondary, #b7b7b7);
		font: inherit;
		font-size: 12px;
		padding: 6px 9px;
		cursor: pointer;
		white-space: nowrap;
	}
	.view-toggle button.chosen {
		background: var(--mg-control-selected, #383838);
		color: var(--mg-fg-primary, #e6e6e6);
	}
	.view-toggle button span {
		opacity: 0.72;
		margin-left: 4px;
	}
	.table-scroll {
		flex: 1;
		min-height: 0;
		overflow: auto;
	}
	table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		font-size: 13px;
		line-height: 19px;
		font-variant-numeric: tabular-nums;
	}
	th {
		position: sticky;
		top: 0;
		background: var(--mg-surface, #252525);
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
		font-weight: 500;
		z-index: 1;
	}
	th,
	td {
		padding: 9px 10px;
		text-align: left;
		border-bottom: 1px solid var(--mg-line-subtle, #373737);
		vertical-align: middle;
	}
	.rank-table tbody tr:hover td {
		background: var(--mg-surface, #252525);
	}
	.rank-table tbody tr.selected td {
		background: color-mix(
			in srgb,
			var(--mg-base, #1f1f1f) 89%,
			var(--mg-primary, #b59aff)
		);
	}
	.rank-table tbody tr.selected td:first-child {
		box-shadow: inset 2px 0 var(--mg-primary, #b59aff);
	}
	.draft-center,
	.rank {
		text-align: center;
		white-space: nowrap;
	}
	.rank {
		min-width: 46px;
		font-weight: 500;
	}
	.rank-delta {
		display: block;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 10px;
		line-height: 13px;
	}
	.team-button {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 0;
		background: transparent;
		border: none;
		text-align: left;
		color: inherit;
		font: inherit;
		min-width: 120px;
		cursor: pointer;
	}
	.team-identity {
		display: grid;
		min-width: 0;
		gap: 1px;
	}
	.team-number {
		font-weight: 600;
		font-size: 16px;
		display: flex;
		align-items: center;
		gap: 5px;
	}
	.team-identity small {
		font-size: 11px;
		line-height: 15px;
		color: var(--mg-fg-secondary, #b7b7b7);
		overflow-wrap: anywhere;
	}
	.team-identity .dnp-note {
		color: #da9c9c;
	}
	.tier {
		border: 1px solid var(--mg-line-subtle, #424242);
		font-size: 10px;
		font-weight: 500;
		padding: 0 4px;
		border-radius: 3px;
	}
	.unavailable .team-number {
		text-decoration: line-through;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.unavailable .team-button :global(.logo) {
		opacity: 0.45;
	}
	.team-status {
		white-space: nowrap;
		font-size: 12px;
		color: var(--mg-fg-primary, #e6e6e6);
	}
	.team-status.taken {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.row-actions {
		white-space: nowrap;
		text-align: right;
		padding-inline: 4px 8px;
	}
	.row-actions-heading {
		width: 64px;
	}
	.plain {
		border: none;
		background: transparent;
		color: var(--mg-fg-secondary, #b7b7b7);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 29px;
		height: 29px;
		border-radius: 4px;
		cursor: pointer;
	}
	.plain:hover:not(:disabled) {
		background: var(--mg-control-selected, #353535);
		color: var(--mg-fg-primary, #e6e6e6);
	}
	.plain:disabled {
		opacity: 0.24;
		cursor: default;
	}
	aside {
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
		overflow-y: auto;
	}
	.alliance-picks,
	.small-panel {
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		overflow: hidden;
		flex-shrink: 0;
	}
	.panel-heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 12px 13px;
		gap: 8px;
	}
	.panel-heading h2 {
		margin: 0;
		font-size: 16px;
		font-weight: 600;
	}
	.panel-heading.expandable {
		width: 100%;
		background: transparent;
		border: none;
		text-align: left;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.panel-heading.expandable > span {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.panel-heading.expandable > span:first-child {
		font-weight: 500;
		font-size: 13px;
		color: var(--mg-fg-primary, #e6e6e6);
	}
	.alliance-table.four-team .alliance-team {
		gap: 4px;
	}
	.alliance-table.four-team td {
		padding-inline: 3px;
	}
	.alliance-table {
		table-layout: fixed;
	}
	.alliance-table th,
	.alliance-table td {
		padding: 9px 7px;
		text-align: center;
	}
	.alliance-table td {
		height: 49px;
	}
	.alliance-table tr:last-child td {
		border-bottom: none;
	}
	.alliance-number {
		width: 48px;
	}
	.alliance-number strong {
		display: block;
		font-size: 13px;
	}
	.alliance-number small {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 10px;
		line-height: 12px;
	}
	.alliance-table tr.active {
		background: var(--mg-surface, #252525);
	}
	.alliance-table .slot {
		border-left: 1px solid transparent;
		border-right: 1px solid transparent;
	}
	.alliance-table .active-slot {
		background: color-mix(
			in srgb,
			var(--mg-base, #1f1f1f) 85%,
			var(--mg-primary, #b59aff)
		);
		border: 1px solid var(--mg-primary, #b59aff);
	}
	.alliance-team,
	.slot-next {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 5px;
		font-size: 12px;
	}
	.slot-next {
		color: var(--mg-primary, #b59aff);
	}
	.history-list {
		margin: 0;
		padding: 0 12px 10px;
		list-style: none;
	}
	.history-list li {
		display: flex;
		justify-content: space-between;
		padding: 7px 0;
		font-size: 12px;
		border-top: 1px solid var(--mg-line-subtle, #373737);
	}
	.panel-empty {
		font-size: 12px;
		margin: 0 12px 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.backup {
		display: grid;
		gap: 6px;
		padding: 8px 12px 12px;
	}
	.backup-item {
		justify-content: space-between;
		font-size: 12px;
	}
	.draft-error {
		font-size: 13px;
		color: #e29b9b;
		margin: 0;
	}
	.selection-notes td {
		padding: 0 12px 12px;
		background: color-mix(
			in srgb,
			var(--mg-base, #1f1f1f) 89%,
			var(--mg-primary, #b59aff)
		);
	}
	.selection-notes-content {
		display: grid;
		gap: 7px;
		border-left: 2px solid var(--mg-line-subtle, #424242);
		padding: 8px 12px;
	}
	.selection-notes-content > div {
		display: grid;
		gap: 3px;
	}
	.selection-notes-content .draft-metrics {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
		gap: 8px;
	}
	.draft-metrics > div {
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 6px 8px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 4px;
	}
	.draft-metrics > div strong {
		color: var(--mg-fg-primary, #e6e6e6);
		font-size: 15px;
		font-variant-numeric: tabular-nums;
	}
	.draft-metrics small {
		font-size: 11px;
		line-height: 15px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.selection-notes-content strong {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.selection-notes-content span {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font-size: 13px;
	}
	.projected-lead {
		opacity: 0.67;
	}
	.legacy-order {
		margin: 0;
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		clip-path: inset(50%);
		overflow: hidden;
		white-space: nowrap;
	}
	@media (max-width: 1150px) {
		.clock-bar {
			gap: 12px;
			grid-template-columns: minmax(155px, 1fr) minmax(140px, 1fr) minmax(
					180px,
					auto
				);
		}
		.split {
			grid-template-columns: minmax(0, 1.3fr) minmax(310px, 1fr);
		}
		.rank-table th,
		.rank-table td {
			padding-inline: 6px;
		}
	}
	@media (max-width: 960px) {
		.clock-bar {
			grid-template-columns: 1fr 1fr;
		}
		.record-block {
			grid-column: 1/-1;
			justify-content: flex-end;
		}
	}
	@media (max-width: 850px) {
		.split {
			display: flex;
			flex-direction: column;
			overflow: auto;
		}
		.ranking {
			min-height: 360px;
		}
		aside {
			overflow: visible;
		}
		.clock-bar {
			display: flex;
			flex-wrap: wrap;
		}
		.clock-title,
		.progress-block {
			flex: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.progress-track span {
			transition: none;
		}
	}
</style>
