<script lang="ts">
	import { untrack, onMount } from 'svelte';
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
		type DraftAction,
		type DraftPlan,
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
		ourTeam?: number;
		sharedPartition?: string;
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
	let plan = $state(
		untrack(
			() =>
				journal?.working ??
				parseDraft(
					shared ? null : loadDraft(partition, 'live-draft', null),
					teams,
					roster ? [...teams, ...roster.map((row) => row.number)] : undefined,
				),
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
			revision = row?.revision ?? 'new';
			plan = row ? parseDraft(row.value, teams, undefined) : newDraft(teams);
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
			if (!next) plan = parseDraft(saved.value, teams, undefined);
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
	const ranks = $derived(availableRanks(plan, teams));
	const baseline = $derived(partnerRanks(plan.baseline));
	const names = $derived(
		new Map((roster ?? []).map((row) => [row.number, row.name])),
	);
	const allTeams = $derived([
		...new Set([
			...teams,
			...(roster ?? []).map((row) => row.number),
			...plan.actions.flatMap((action) =>
				'team' in action ? [action.team] : [],
			),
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
	const clock = $derived(draftTurn(plan));
	const target: DraftAction | null = $derived(
		team === null
			? null
			: slot === 'crossed' || slot === 'declined'
				? { team, slot }
				: {
						team,
						slot: slot as 'captain' | 'first' | 'second',
						alliance: Number(alliance),
					},
	);
	const rowIsOurs = (row: (typeof alliances)[number]) =>
		ourTeam !== undefined &&
		[row.captain, row.first, row.second].includes(ourTeam);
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
			!canRecord(plan, target)
		)
			return;
		persist(recordDraft(plan, target));
		team = null;
	}
	function skip() {
		if (clock?.slot === 'first' || clock?.slot === 'second')
			persist(
				recordDraft(plan, {
					slot: clock.slot === 'first' ? 'skip-first' : 'skip-second',
					alliance: clock.alliance,
				}),
			);
		confirmSkip = false;
	}
	function changeBackup(pick: 'first' | 'second', next: number[]) {
		persist({
			...plan,
			backups: { first: [], second: [], ...plan.backups, [pick]: next },
		});
	}
	function printSheet() {
		const rows = [
			['Alliance', 'Captain', 'Pick 1', 'Pick 2', 'Our alliance'],
			...alliances.map((row) => [
				row.alliance,
				row.captain,
				row.first,
				row.second,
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
		plan = newDraft(teams);
		await refresh();
	}
</script>

<section class="draft" aria-label="Live draft">
	<div class="toolbar">
		<div>
			<strong>Alliance selection</strong><small
				>{shared
					? conflict
						? 'Sync paused · local draft preserved'
						: pending
							? 'Saving…'
							: journal
								? 'Offline changes queued'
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
		<Button variant="secondary" onclick={printSheet}>Export print sheet</Button>
	</div>
	{#if conflict}
		<div class="sync-tools">
			<Button variant="secondary" onclick={() => (confirmDiscard = true)}
				>Use shared draft</Button
			>
			<Button variant="secondary" onclick={printSheet}
				>Keep a copy of local picks</Button
			>
		</div>
	{/if}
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
							<tr
								class:unavailable={status !== 'Available'}
								class:ours={number === ourTeam}
							>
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
											disabled={!mayWrite ||
												(status !== 'Available' &&
													!(
														status === 'Declined' &&
														!!plan.allowDeclinedCaptains &&
														(clock?.slot === 'captain' || !plan.format)
													))}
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
						? `A${clock.alliance} · ${clock.slot === 'captain' ? 'Set captain' : clock.slot === 'first' ? 'First pick' : 'Second pick'}`
						: 'Draft complete'}
				</h2>
				{#if clock?.captain}<p>
						Captain · {clock.captain}
						{names.get(clock.captain) ?? ''}
					</p>{/if}
				{#if clock && clock.slot !== 'captain'}
					<Button
						variant="secondary"
						disabled={!mayWrite}
						onclick={() => (confirmSkip = true)}>Skip this pick</Button
					>
				{/if}
				{#if !plan.actions.length}
					{#if plan.format === 'serpentine'}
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
					{/if}
					<Checkbox
						label="Event rules let declined teams become captains"
						checked={!!plan.allowDeclinedCaptains}
						disabled={!mayWrite}
						onchange={(event) =>
							persist({
								...plan,
								allowDeclinedCaptains: (event.currentTarget as HTMLInputElement)
									.checked,
							})}
					/>
				{/if}
				<p class="draft-format">
					{plan.format === 'serpentine'
						? 'First round forward · second round reversed. Verify the tournament’s rules.'
						: 'Legacy manual draft. Reset to use turn order.'}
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
							<tr
								class:active={row.alliance === clock?.alliance}
								class:ours={rowIsOurs(row)}
								><td
									>A{row.alliance}{#if rowIsOurs(row)}
										· Ours{/if}</td
								><td>{row.captain ?? '—'}</td><td>{row.first ?? '—'}</td><td
									>{row.second ?? '—'}</td
								></tr
							>
						{/each}</tbody
					>
				</table>
			</section>
			<section class="surface status" aria-label="Backup candidates">
				<h2>Backup candidates</h2>
				{#each ['first', 'second'] as pick}
					{@const round = pick === 'first' ? 'first' : 'second'}
					<div class="backup">
						<strong>{round === 'first' ? 'Pick 1' : 'Pick 2'}</strong>
						{#each plan.backups?.[round] ?? [] as number (number)}
							<div class="backup-item">
								<span
									>{number}
									{names.get(number) ?? ''} · {draftStatus(plan, number)}</span
								>
								<button
									class="draft-action"
									aria-label={'Remove backup ' + number}
									disabled={!mayWrite}
									onclick={() =>
										changeBackup(
											round,
											(plan.backups?.[round] ?? []).filter(
												(team) => team !== number,
											),
										)}>×</button
								>
							</div>
						{/each}
						<Button
							variant="secondary"
							disabled={!mayWrite || (plan.backups?.[round]?.length ?? 0) >= 6}
							onclick={() => {
								backupTeam = '';
								backupPick = round;
							}}>Add backup</Button
						>
					</div>
				{/each}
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
			{ value: 'declined', label: 'Record declined invitation' },
			{ value: 'crossed', label: 'Cross off team' },
		]}
		bind:value={() => slot, (value) => (slot = value ?? 'crossed')}
	/>
	{#if plan.format !== 'serpentine' && slot !== 'crossed' && slot !== 'declined'}<Select
			label="Alliance"
			items={alliances.map((row) => ({
				value: String(row.alliance),
				label: 'Alliance ' + row.alliance,
			}))}
			bind:value={() => alliance, (value) => (alliance = value ?? '1')}
		/>{/if}
	{#if target && !canRecord(plan, target)}<small
			>This team or slot is not eligible for the current turn.</small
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

<Dialog bind:open={confirmSkip} title="Skip the current pick?">
	<p>
		This records an empty pick and moves to the next turn. Use it only when the
		event confirms the skip.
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
	tr.ours td:first-child {
		border-left: 3px solid var(--mg-line-accent, #b59aff);
	}
	.backup {
		display: grid;
		gap: 6px;
		margin-top: 12px;
	}
	.backup-item,
	.sync-tools {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.draft-format {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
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
