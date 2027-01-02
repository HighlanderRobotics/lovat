<script lang="ts">
	import SegmentedChoice from '#lib/shared/components/SegmentedChoice.svelte';
	import { Button, SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type {
		RankSimulationData,
		RankSimulationOutcome,
	} from '@lovat/contracts';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import { rankSimulationQuery } from '#lib/api/endpoints.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import {
		demoRankSimulation,
		focusedTeamScenarios,
		matchRankImpacts,
		simulateRanks,
		type Overrides,
		type MatchRankImpact,
	} from './model.ts';
	import MatchOutcomeRow from './MatchOutcomeRow.svelte';
	import RankingsTable from './RankingsTable.svelte';
	import SeedDistribution from './SeedDistribution.svelte';

	let { session, onaction, desktop = false }: FeaturePageProps = $props();
	const eventId = $derived(session.event?.id);
	const ownTeam = $derived(session.user?.team ?? undefined);
	const teams = $derived(session.roster ?? []);
	const names = $derived(new Map(teams.map((t) => [t.number, t.name])));
	let data = $state<RankSimulationData | null>(null);
	let overrides = $state<Record<string, RankSimulationOutcome>>({});
	let loading = $state(false),
		error = $state(''),
		refresh = $state(0);
	let loadedEvent: string | undefined;
	const filters = ['Upcoming', 'My team', 'Changed', 'Played'] as const;
	let filter = $state<(typeof filters)[number]>('Upcoming');
	let showImpact = $state(false);
	let showStress = $state(false);
	let showDistribution = $state(false);
	let focusTeam = $state<number | undefined>();
	let matchSearch = $state(''),
		teamSearch = $state('');

	$effect(() => {
		const id = eventId;
		const scenario = session.data.kind;
		session.dataRevision;
		refresh;
		let active = true;
		untrack(() => {
			if (loadedEvent !== id) {
				data = null;
				overrides = {};
				filter = 'Upcoming';
				showImpact = false;
				showStress = false;
				showDistribution = false;
				focusTeam = undefined;
				matchSearch = teamSearch = '';
				loadedEvent = id;
			}
			error = '';
			loading = false;
			if (!id || !id.startsWith('2026')) {
				data = null;
				return;
			}
			loading = true;
			void (async () => {
				try {
					let result: RankSimulationData;
					if (scenario === 'mock') {
						await session.loadSchedule();
						if (session.schedule?.eventId !== id)
							throw new Error('Schedule unavailable');
						result = demoRankSimulation(session.schedule, session.standings);
					} else {
						result = await rankSimulationQuery(id).fn();
					}
					if (!active || eventId !== id) return;
					data = result;
					const valid = new Set(
						result.matches.filter((m) => !m.completed).map((m) => m.key),
					);
					overrides = Object.fromEntries(
						Object.entries(overrides).filter(([key]) => valid.has(key)),
					);
				} catch (cause) {
					if (active)
						error =
							cause instanceof Error
								? cause.message
								: 'Could not load rank simulation';
				} finally {
					if (active) loading = false;
				}
			})();
		});
		return () => {
			active = false;
		};
	});

	const matches = $derived(data?.matches ?? []);
	const baseline = $derived(simulateRanks(matches));
	const result = $derived(simulateRanks(matches, overrides as Overrides));
	const original = $derived(
		new Map(baseline.rows.map((r) => [r.teamNumber, r.rank])),
	);
	const changedCount = $derived(Object.keys(overrides).length);
	const own = $derived(result.rows.find((r) => r.teamNumber === ownTeam));
	const ownBaseline = $derived(ownTeam ? original.get(ownTeam) : undefined);
	const impactTeam = $derived(
		focusTeam ?? ownTeam ?? result.rows[0]?.teamNumber,
	);
	const stress = $derived(
		showStress && impactTeam != null
			? focusedTeamScenarios(matches, overrides, impactTeam)
			: [],
	);
	const impacts = $derived(
		showImpact && impactTeam != null && filter !== 'Played'
			? matchRankImpacts(matches, overrides, impactTeam)
			: new Map<string, MatchRankImpact>(),
	);
	const visibleMatches = $derived.by(() => {
		const filtered = matches.filter((match) => {
			if (filter === 'Played' ? !match.completed : match.completed)
				return false;
			if (
				filter === 'My team' &&
				![...match.red.teams, ...match.blue.teams].includes(ownTeam ?? -1)
			)
				return false;
			if (filter === 'Changed' && !overrides[match.key]) return false;
			const query = matchSearch.trim().toLowerCase();
			const teams = [...match.red.teams, ...match.blue.teams];
			return (
				!query ||
				`Q${match.number} ${teams.map((team) => team + ' ' + (names.get(team) ?? '')).join(' ')}`
					.toLowerCase()
					.includes(query)
			);
		});
		return showImpact && filter !== 'Played'
			? filtered.sort(
					(a, b) =>
						(impacts.get(b.key)?.spread ?? -1) -
							(impacts.get(a.key)?.spread ?? -1) || a.number - b.number,
				)
			: filtered;
	});
	const visibleRankings = $derived(
		result.rows.filter(
			(row) =>
				!teamSearch ||
				`${row.teamNumber} ${names.get(row.teamNumber) ?? ''}`
					.toLowerCase()
					.includes(teamSearch.trim().toLowerCase()),
		),
	);
	const upcoming = $derived(matches.filter((m) => !m.completed).length);
	function change(key: string, outcome?: RankSimulationOutcome) {
		if (outcome) overrides = { ...overrides, [key]: outcome };
		else {
			const next = { ...overrides };
			delete next[key];
			overrides = next;
		}
	}
	const signed = (n: number) => (n > 0 ? '+' + n : String(n));
</script>

<Page
	title="RankSim"
	large={desktop}
	titleRowActions={desktop}
	back={() => onaction({ type: 'navigation.back' })}
>
	{#snippet actions()}
		<Button
			variant="secondary"
			disabled={loading || !eventId}
			onclick={() => refresh++}>Refresh</Button
		>
	{/snippet}
	{#if !eventId}
		<EmptyState title="Select a tournament" />
	{:else if !eventId.startsWith('2026')}
		<EmptyState title="RankSim unavailable for this season" />
	{:else if !data && loading}
		<div class="empty" role="status">Loading match predictions…</div>
	{:else if !data && error}
		<div class="empty" role="alert">
			<p>{error}</p>
			<Button variant="secondary" onclick={() => refresh++}>Retry</Button>
		</div>
	{:else if data && !matches.length}
		<EmptyState title="No qualification matches" />
	{:else if data}
		<div class="summary">
			<div>
				<span class="eyebrow">{session.event?.name ?? 'Tournament'}</span>
				<strong
					>{upcoming} remaining <span class="muted">·</span>
					{changedCount} changed</strong
				>
			</div>
			<div class="own-summary" aria-live="polite" aria-atomic="true">
				{#if ownTeam}
					<small>#{ownTeam} projected rank</small>
					<strong data-testid="ranksim-own-rank"
						>{own?.rank == null ? '—' : '#' + own.rank}
						{#if ownBaseline != null && own?.rank != null && ownBaseline !== own.rank}
							<span
								class:positive={ownBaseline > own.rank}
								class:negative={ownBaseline < own.rank}
								>{signed(ownBaseline - own.rank)}</span
							>
						{/if}
					</strong>
				{/if}
			</div>
			<Button
				variant="secondary"
				disabled={!changedCount}
				onclick={() => (overrides = {})}>Reset scenario</Button
			>
		</div>
		{#if desktop}
			<div class="stress-controls">
				<Button
					variant="secondary"
					disabled={impactTeam == null || !upcoming}
					onclick={() => (showStress = !showStress)}
					>{showStress ? 'Hide stress tests' : 'Stress test'}</Button
				>
				<Button
					variant="secondary"
					onclick={() => (showDistribution = !showDistribution)}
					>{showDistribution
						? 'Hide seed distribution'
						: 'Seed distribution'}</Button
				>
				{#if showStress || showDistribution}<span
						>#{impactTeam} · select a focus team in the standings</span
					>{/if}
			</div>
			{#if showDistribution}
				<SeedDistribution
					{data}
					user={session.user ?? undefined}
					{overrides}
					focus={impactTeam}
					{names}
					mock={session.data.kind === 'mock'}
				/>
			{/if}
			{#if showStress}
				<section class="stress-panel" aria-label="Focused team stress tests">
					<p>
						Only this team's remaining counted matches change. All other
						results, scores and bonus RPs remain fixed. These are conditional
						scenarios, not likelihoods or guaranteed rank bounds.
					</p>
					<div class="stress-grid">
						{#each stress as scenario (scenario.label)}
							<div class="stress-case">
								<small
									>{scenario.label} · {scenario.changedMatches} matches</small
								>
								<strong
									>{scenario.rank == null ? '—' : '#' + scenario.rank}</strong
								>
								<span>{scenario.rankingPoints ?? '—'} projected RP</span>
								<Button
									variant="secondary"
									onclick={() => (overrides = { ...scenario.overrides })}
									>Apply {scenario.label.toLowerCase()}</Button
								>
							</div>
						{:else}<p>
								No remaining counted matches for the selected team.
							</p>{/each}
					</div>
				</section>
			{/if}
		{/if}
		{#if error}<p role="alert" class="message">
				Could not refresh: {error}
			</p>{/if}
		{#if result.incompleteMatches}<p class="message" role="status">
				{result.incompleteMatches} match{result.incompleteMatches === 1
					? ''
					: 'es'} lack complete prediction or result data. Rankings are partial; unknown
				bonuses are not counted.
			</p>{/if}
		<div class="simulation-grid" class:desktop>
			<section class="panel" aria-label="Match outcomes">
				<div class="panel-heading">
					<h2>Match outcomes</h2>
					<span>{visibleMatches.length} matches</span>
				</div>
				<SearchField
					label="Search matches"
					placeholder="Search match or team"
					bind:value={matchSearch}
				/>
				{#if desktop}
					<SegmentedChoice
						label="Match filter"
						items={filters.map((value) => ({ value, label: value }))}
						bind:value={
							() => filter,
							(value) =>
								(filter =
									filters.find((choice) => choice === value) ?? 'Upcoming')
						}
					/>
				{:else}
					<div class="filters" role="group" aria-label="Match filter">
						{#each filters as choice}
							<button
								type="button"
								aria-pressed={filter === choice}
								onclick={() => (filter = choice)}>{choice}</button
							>
						{/each}
					</div>
				{/if}
				{#if desktop}
					<div class="impact-controls">
						<Button
							variant="secondary"
							disabled={filter === 'Played' || impactTeam == null}
							onclick={() => (showImpact = !showImpact)}
							>{showImpact ? 'Schedule order' : 'Rank impact'}</Button
						>
						{#if showImpact && impactTeam != null && filter !== 'Played'}
							<span role="status">Sorted by rank swing for #{impactTeam}</span>
						{/if}
					</div>
					{#if showImpact && filter !== 'Played'}
						<p class="impact-help">
							Estimated ranks if only this match changes. Use Focus in the
							rankings to select another team. Scores and bonus RP stay fixed.
						</p>
					{/if}
				{/if}
				<div class="matches-list">
					{#each visibleMatches as match (match.key)}
						<MatchOutcomeRow
							{match}
							eventId={data.eventId}
							{teams}
							override={overrides[match.key]}
							{ownTeam}
							impact={showImpact ? impacts.get(match.key) : undefined}
							{impactTeam}
							onchange={(next) => change(match.key, next)}
						/>
					{:else}<EmptyState
							title={matchSearch
								? 'No matching matches'
								: filter === 'Changed'
									? 'No changes yet'
									: 'No matches'}
						/>{/each}
				</div>
			</section>
			<section class="panel rankings" aria-label="Simulated rankings">
				<div class="panel-heading">
					<h2>Simulated rankings</h2>
					<span>{result.rows.length} teams</span>
				</div>
				<SearchField
					label="Search projected teams"
					placeholder="Search teams"
					bind:value={teamSearch}
				/>
				<RankingsTable
					compact={desktop}
					{visibleRankings}
					{original}
					{ownTeam}
					{names}
					onfocus={desktop &&
					(showDistribution ||
						showStress ||
						(showImpact && filter !== 'Played'))
						? (team) => (focusTeam = team)
						: undefined}
					{impactTeam}
					onlookup={(team) => onaction({ type: 'lookup.team', team })}
				/>
				<div class="footnote">
					Select an alliance to change its outcome. Scores and bonus RPs remain
					fixed. Δ vs. automatic forecast. Ranked by RP/match; scores
					approximate tiebreaks and bonus RPs are estimates.{session.data
						.kind === 'mock'
						? ' Sample data.'
						: ''}
				</div>
			</section>
		</div>
	{/if}
</Page>

<style>
	.summary {
		display: flex;
		gap: 18px;
		align-items: center;
		justify-content: space-between;
		padding: 12px 16px;
		margin-bottom: 12px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		background: var(--mg-surface, #292929);
	}
	.summary > div {
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.summary strong {
		font-weight: 500;
		font-size: 18px;
	}
	.eyebrow,
	.muted,
	.own-summary small {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
	}
	.own-summary strong {
		font:
			600 22px/1.2 Heebo,
			sans-serif;
	}
	.own-summary strong span {
		font-size: 13px;
		margin-left: 5px;
	}
	.message {
		margin: 0 0 10px;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
		line-height: 1.4;
	}
	.simulation-grid {
		display: grid;
		gap: 14px;
		grid-template-columns: minmax(0, 1fr);
	}
	.simulation-grid.desktop {
		grid-template-columns: minmax(0, 1fr) minmax(255px, 30%);
		align-items: stretch;
		height: max(380px, calc(100dvh - 245px));
	}
	.panel {
		padding: 12px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		background: var(--mg-surface, #252525);
		display: flex;
		flex-direction: column;
		gap: 9px;
		min-width: 0;
		min-height: 0;
	}
	.panel-heading {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 10px;
	}
	.panel-heading h2 {
		margin: 0;
		font:
			600 17px/1.4 Heebo,
			sans-serif;
	}
	.panel-heading span {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
		white-space: nowrap;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
	.filters button {
		background: none;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 6px;
		padding: 5px 9px;
		color: var(--mg-fg-secondary, #bbb);
		cursor: pointer;
		font:
			500 12px/16px Heebo,
			sans-serif;
	}
	.filters button[aria-pressed='true'] {
		background: var(--mg-control-selected, #414141);
		color: var(--mg-fg-primary, #eee);
	}
	.filters button:focus-visible {
		outline: 2px solid var(--mg-fg-primary, #eee);
		outline-offset: 2px;
	}
	.matches-list {
		display: grid;
		gap: 8px;
		align-content: start;
		overflow: auto;
		flex: 1;
		min-height: 0;
		scrollbar-gutter: stable;
	}
	.impact-controls {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.impact-controls span,
	.impact-help {
		font-size: 12px;
		color: var(--mg-fg-secondary, #aaa);
	}
	.impact-help {
		margin: 0;
		line-height: 1.4;
	}
	.positive {
		color: #8ddca0;
		font-weight: 600;
	}
	.negative {
		color: #f39794;
		font-weight: 600;
	}
	.footnote {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 11px;
		line-height: 1.4;
		padding-top: 3px;
	}
	.empty {
		min-height: 150px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		flex-direction: column;
		color: var(--mg-fg-secondary, #aaa);
	}
	@media (max-width: 999px) {
		.simulation-grid.desktop {
			grid-template-columns: 1fr;
			height: auto;
		}
		.panel {
			max-height: 70dvh;
		}
	}
	@media (max-width: 560px) {
		.summary {
			flex-wrap: wrap;
			gap: 10px;
		}
		.panel {
			padding: 9px;
		}
	}

	.stress-controls {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 12px;
	}
	.stress-controls span,
	.stress-panel p,
	.stress-case small,
	.stress-case span {
		font-size: 12px;
		color: var(--mg-fg-secondary, #aaa);
	}
	.stress-panel {
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #252525);
		border-radius: 12px;
		padding: 12px;
		margin-bottom: 12px;
	}
	.stress-panel p {
		margin: 0 0 12px;
		line-height: 1.5;
	}
	.stress-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.stress-case {
		display: grid;
		gap: 5px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		padding: 10px;
	}
	.stress-case strong {
		font-size: 24px;
	}
	@media (max-width: 760px) {
		.stress-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
