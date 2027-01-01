<script lang="ts">
	import {
		Button,
		NumberField,
		SearchField,
		Select,
		TextArea,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import ForecastHistory from '../forecast-history/ForecastHistory.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { getTournamentMetricRanks } from '#lib/api/endpoints.ts';
	import {
		allianceStrength,
		generateSchedule,
		parseRoster,
		parseAssumedRatings,
		qualifiedMatches,
		scheduleStrength,
		hypotheticalStandings,
		type Phase,
		type SandboxMatch,
		type Strength,
	} from './model.ts';

	let { session, onaction, desktop = false }: FeaturePageProps = $props();
	const eventId = $derived(session.event?.id);
	const names = $derived(
		new Map((session.roster ?? []).map((team) => [team.number, team.name])),
	);
	const eventRoster = $derived(
		(session.roster ?? []).map((team) => team.number),
	);
	const schedule = $derived(
		session.schedule?.eventId === eventId ? session.schedule : undefined,
	);
	let eventRatings = $state(new Map<number, number>());
	let assumptions = $state(new Map<number, number>());
	let assumptionText = $state('');
	let assumptionError = $state('');
	let loadError = $state('');
	let ratingError = $state('');
	let loading = $state(false);
	let reload = $state(0);
	let loadedKey: string | undefined;
	let phase = $state<Phase>('all');
	let sort = $state('opponents');
	let query = $state('');
	let rosterText = $state('');
	let matchesPerTeam = $state(10);
	let seed = $state(8033);
	let generated = $state<SandboxMatch[]>([]);
	let generatedRoster = $state<number[]>([]);
	let generationLabel = $state('');
	let generationError = $state('');
	let generatedQuery = $state('');
	let lineup = $state<(number | null)[]>(Array(6).fill(null));

	$effect(() => {
		const id = eventId;
		const revision = session.dataRevision;
		const kind = session.data.kind;
		reload;
		let active = true;
		untrack(() => {
			const key = id + ':' + revision;
			if (loadedKey !== key) {
				loadedKey = key;
				assumptions = new Map();
				assumptionText =
					assumptionError =
					loadError =
					ratingError =
					generationError =
						'';
				rosterText = eventRoster.join(', ');
				generated = [];
				generatedRoster = [];
				generationLabel = generatedQuery = query = '';
				lineup = Array(6).fill(null);
			}
			eventRatings = new Map();
			if (!id) {
				loading = false;
				return;
			}
			loading = true;
			loadError = ratingError = '';
			void Promise.allSettled([
				session.loadSchedule(),
				id.startsWith('2026') && kind === 'api'
					? getTournamentMetricRanks(id, ['totalPoints'])
					: Promise.resolve(undefined),
			]).then(([scheduleResult, ratings]) => {
				if (!active || id !== eventId) return;
				if (scheduleResult.status === 'rejected')
					loadError = 'Could not load the event schedule.';
				if (ratings.status === 'fulfilled' && ratings.value) {
					eventRatings = new Map(
						(ratings.value.totalPoints ?? [])
							.filter(
								(row) =>
									typeof row.team === 'number' && Number.isFinite(row.value),
							)
							.map((row) => [row.team, row.value]),
					);
				} else if (ratings.status === 'rejected') {
					ratingError = 'Adjusted scouting scores could not be loaded.';
				}
				loading = false;
			});
		});
		return () => {
			active = false;
		};
	});

	const officialMatches = $derived(
		qualifiedMatches(schedule?.matches ?? [], phase),
	);
	const visibleStrength = $derived(
		[
			...new Set([
				...eventRoster,
				...officialMatches.flatMap((match) => [...match.red, ...match.blue]),
			]),
		]
			.filter((team) =>
				(team + ' ' + (names.get(team) ?? ''))
					.toLowerCase()
					.includes(query.trim().toLowerCase()),
			)
			.map((team) => scheduleStrength(officialMatches, team, eventRatings))
			.sort((a, b) => {
				if (sort === 'team') return a.team - b.team;
				const metric = sort === 'partners' ? 'partners' : 'opponents';
				const left = a[metric].average,
					right = b[metric].average;
				if (left == null && right != null) return 1;
				if (right == null && left != null) return -1;
				return (right ?? 0) - (left ?? 0) || a.team - b.team;
			}),
	);
	const hypotheticalRatings = $derived(
		new Map([...eventRatings, ...assumptions]),
	);
	const lineupTeams = $derived(
		[
			...new Set([...eventRoster, ...generatedRoster, ...assumptions.keys()]),
		].sort((a, b) => a - b),
	);
	const teamItems = $derived([
		{ label: 'Choose team', value: '' },
		...lineupTeams.map((team) => ({
			label: team + (names.has(team) ? ' · ' + names.get(team) : ''),
			value: String(team),
		})),
	]);
	const duplicateLineup = $derived(
		lineup.filter((team) => team != null).length !==
			new Set(lineup.filter((team) => team != null)).size,
	);
	const red = $derived(
		lineup.slice(0, 3).filter((team): team is number => team != null),
	);
	const blue = $derived(
		lineup.slice(3).filter((team): team is number => team != null),
	);
	const redStrength = $derived(allianceStrength(red, hypotheticalRatings));
	const blueStrength = $derived(allianceStrength(blue, hypotheticalRatings));
	const standings = $derived(
		hypotheticalStandings(generated, hypotheticalRatings),
	);
	const visibleGenerated = $derived(
		generated.filter(
			(match) =>
				!generatedQuery.trim() ||
				[...match.red, ...match.blue].some((team) =>
					String(team).includes(generatedQuery.trim()),
				),
		),
	);

	function generate() {
		generationError = '';
		try {
			const roster = parseRoster(rosterText);
			generated = generateSchedule(roster, matchesPerTeam, seed);
			generatedRoster = roster;
			generationLabel =
				roster.length +
				' teams · ' +
				matchesPerTeam +
				' counted matches/team · seed ' +
				seed;
		} catch (error) {
			generationError =
				error instanceof Error ? error.message : 'Invalid sandbox settings.';
		}
	}
	function applyAssumptions() {
		assumptionError = '';
		try {
			assumptions = parseAssumedRatings(assumptionText);
		} catch (error) {
			assumptionError =
				error instanceof Error ? error.message : 'Invalid assumptions.';
		}
	}
	function choose(index: number, value: string | null | undefined) {
		lineup = lineup.map((team, i) =>
			i === index ? (value ? Number(value) : null) : team,
		);
	}
	const format = (value: number | null) =>
		value == null ? '—' : value.toFixed(1);
	const coverage = (strength: Strength) =>
		strength.known + '/' + strength.total;
	const display = (team: number) =>
		team + (names.has(team) ? ' · ' + names.get(team) : '');
</script>

<Page
	title="Strategy sandbox"
	large={desktop}
	titleRowActions={desktop}
	back={() => onaction({ type: 'navigation.back' })}
>
	{#snippet actions()}<Button
			variant="secondary"
			disabled={loading || !eventId}
			onclick={() => reload++}>Refresh</Button
		>{/snippet}
	<div class="page-intro">
		<strong>{session.event?.name ?? 'No tournament selected'}</strong>
		<p>
			Compare scheduled partners and opponents, test a hypothetical 3v3, or
			generate a practice schedule. Sandbox results never modify the tournament.
		</p>
	</div>
	{#if eventId}
		<section class="panel" aria-label="Event schedule strength">
			<div class="panel-heading">
				<h2>Event schedule strength</h2>
				<span
					>{officialMatches.length} qualification matches · {eventRatings.size} rated
					teams</span
				>
			</div>
			<p class="description">
				Mean adjusted Lovat scoring per scheduled partner or opponent station,
				using selected scouting sources at this event. Coverage shows rated
				stations / all stations, not report counts. A repeated partner counts
				each appearance.
			</p>
			{#if loading}<p role="status">Loading event data…</p>{/if}
			{#if loadError}<p role="alert">{loadError}</p>{/if}
			{#if ratingError}<p role="alert">
					{ratingError}
				</p>{:else if !loading && !eventRatings.size}<p role="status">
					No authorized adjusted scoring observations are available. Strength
					values are unavailable.
				</p>{/if}
			<div class="toolbar">
				<SearchField
					label="Search schedule strength"
					placeholder="Search event teams"
					bind:value={query}
				/>
				<Select
					label="Match window"
					items={[
						{ label: 'All qualifications', value: 'all' },
						{ label: 'Played', value: 'completed' },
						{ label: 'Remaining', value: 'remaining' },
					]}
					bind:value={
						() => phase,
						(value) => {
							if (
								value === 'all' ||
								value === 'completed' ||
								value === 'remaining'
							)
								phase = value;
						}
					}
				/>
				<Select
					label="Sort teams"
					items={[
						{ label: 'Strongest opponents', value: 'opponents' },
						{ label: 'Strongest partners', value: 'partners' },
						{ label: 'Team number', value: 'team' },
					]}
					bind:value={() => sort, (value) => (sort = value ?? 'opponents')}
				/>
			</div>
			<div class="table-scroll">
				<table aria-label="Schedule strength table">
					<thead
						><tr
							><th>Team</th><th>Matches</th><th>Partner avg.</th><th
								>Coverage</th
							><th>Opponent avg.</th><th>Coverage</th></tr
						></thead
					>
					<tbody
						>{#each visibleStrength as row (row.team)}
							<tr class:own={row.team === session.user?.team}
								><td
									><button
										class="team-link"
										onclick={() =>
											onaction({ type: 'lookup.team', team: row.team })}
										>{display(row.team)}</button
									></td
								><td>{row.appearances}</td><td
									>{format(row.partners.average)}</td
								><td>{coverage(row.partners)}</td><td
									>{format(row.opponents.average)}</td
								><td>{coverage(row.opponents)}</td></tr
							>
						{/each}</tbody
					>
				</table>
				{#if !visibleStrength.length && !loading}<EmptyState
						title="No matching event teams"
					/>{/if}
			</div>
		</section>
	{/if}
	<div class="layout">
		<section class="panel" aria-label="Hypothetical schedule controls">
			<h2>Hypothetical tournament</h2>
			<p class="description">
				Paste any roster. This deterministic planning heuristic balances counted
				appearances and minimizes repeated pairings where possible. It is not
				the official FMS scheduler.
			</p>
			<TextArea
				label="Roster (team numbers)"
				placeholder="8033, 8433, 1678, …"
				bind:value={rosterText}
			/>
			{#if eventRoster.length}<Button
					variant="secondary"
					onclick={() => (rosterText = eventRoster.join(', '))}
					>Use event roster</Button
				>{/if}
			<div class="toolbar">
				<NumberField
					label="Matches per team"
					bind:value={
						() => matchesPerTeam,
						(value) => (matchesPerTeam = value ?? Number.NaN)
					}
					min={1}
					max={20}
				/>
				<NumberField
					label="Schedule seed"
					bind:value={() => seed, (value) => (seed = value ?? Number.NaN)}
					min={0}
					max={4294967295}
				/>
			</div>
			<Button onclick={generate}>Generate schedule</Button>
			{#if generationError}<p role="alert">{generationError}</p>{/if}
			{#if generated.length}
				<div class="panel-heading">
					<h3>{generated.length} hypothetical matches</h3>
					<span>{generationLabel}</span>
				</div>
				<p class="description">
					* Surrogate: plays this match without counting toward the requested
					appearances.
				</p>
				<SearchField
					label="Filter hypothetical matches"
					placeholder="Find a team"
					bind:value={generatedQuery}
				/>
				<div class="table-scroll generated">
					<table aria-label="Generated hypothetical schedule">
						<thead
							><tr
								><th>Match</th><th>Red alliance</th><th>Blue alliance</th><th
									>Red estimate</th
								><th>Blue estimate</th></tr
							></thead
						>
						<tbody
							>{#each visibleGenerated as match (match.number)}
								<tr
									><td>H{match.number}</td><td class="red"
										>{match.red
											.map(
												(team) =>
													String(team) +
													(match.surrogateTeams.includes(team) ? '*' : ''),
											)
											.join(' / ')}</td
									><td class="blue"
										>{match.blue
											.map(
												(team) =>
													String(team) +
													(match.surrogateTeams.includes(team) ? '*' : ''),
											)
											.join(' / ')}</td
									><td
										>{format(
											allianceStrength(match.red, hypotheticalRatings).average,
										)}</td
									><td
										>{format(
											allianceStrength(match.blue, hypotheticalRatings).average,
										)}</td
									></tr
								>
							{/each}</tbody
						>
					</table>
					{#if !visibleGenerated.length}<EmptyState
							title="No matching hypothetical matches"
						/>{/if}
				</div>
				<h3>Hypothetical standings</h3>
				<p class="description">
					Rank is only available when every counted match has all six ratings.
					Teams sort by estimated win fraction (ties count as half). This is not
					FMS seeding or a predicted RP ranking.
				</p>
				<div class="table-scroll">
					<table aria-label="Hypothetical tournament standings">
						<thead
							><tr
								><th>Rank</th><th>Team</th><th>Modeled / scheduled</th><th
									>W-L-T</th
								><th>Win fraction</th></tr
							></thead
						>
						<tbody
							>{#each standings as row (row.team)}
								<tr
									><td>{row.rank ?? '—'}</td><td>{row.team}</td><td
										>{row.modeled}/{row.appearances}</td
									><td
										>{row.modeled
											? [row.wins, row.losses, row.ties].join('-')
											: '—'}</td
									><td
										>{row.winFraction == null
											? '—'
											: (row.winFraction * 100).toFixed(1) + '%'}</td
									></tr
								>
							{/each}</tbody
						>
					</table>
				</div>
			{/if}
		</section>
		<section class="panel" aria-label="Hypothetical alliance comparison">
			<h2>Hypothetical 3v3</h2>
			<p class="description">
				Simple additive scoring, not a win probability or the Lovat match
				prediction model. All three ratings are required for an alliance
				estimate. Assumptions only affect this local sandbox.
			</p>
			<TextArea
				label="Optional score assumptions"
				placeholder={'One team and score per line\n8033 120\n8433 95'}
				bind:value={assumptionText}
			/>
			<Button variant="secondary" onclick={applyAssumptions}
				>Apply assumptions</Button
			>
			{#if assumptionError}<p role="alert">{assumptionError}</p>{/if}
			{#if assumptions.size}<p role="status">
					{assumptions.size} manually assumed ratings active.
				</p>{/if}
			<div class="alliances">
				{#each [{ label: 'Red', offset: 0, score: redStrength }, { label: 'Blue', offset: 3, score: blueStrength }] as side}
					<div
						class="lineup"
						class:red={side.offset === 0}
						class:blue={side.offset === 3}
					>
						<h3>{side.label} alliance</h3>
						{#each [0, 1, 2] as station}
							{@const index = side.offset + station}
							<Select
								label={side.label + ' station ' + (station + 1)}
								items={teamItems}
								bind:value={
									() => String(lineup[index] ?? ''),
									(value) => choose(index, value)
								}
							/>
							{#if lineup[index] != null}<small
									>{format(hypotheticalRatings.get(lineup[index]!) ?? null)} points
									{assumptions.has(lineup[index]!)
										? '· assumed'
										: hypotheticalRatings.has(lineup[index]!)
											? '· scouted'
											: '· unavailable'}</small
								>{/if}
						{/each}
						<div class="estimate">
							<strong
								>{duplicateLineup ? '—' : format(side.score.average)}</strong
							><small>{side.score.known}/3 ratings</small>
						</div>
					</div>
				{/each}
			</div>
			{#if duplicateLineup}<p role="alert">
					Choose six distinct teams.
				</p>{:else if redStrength.average != null && blueStrength.average != null}
				<p class="margin" role="status">
					{redStrength.average === blueStrength.average
						? 'Equal additive estimates'
						: (redStrength.average > blueStrength.average ? 'Red' : 'Blue') +
							' estimate ahead by ' +
							format(Math.abs(redStrength.average - blueStrength.average)) +
							' points'}
				</p>
			{/if}
			<div class="toolbar">
				<Button
					variant="secondary"
					onclick={() => (lineup = [...lineup.slice(3), ...lineup.slice(0, 3)])}
					>Swap alliances</Button
				><Button
					variant="secondary"
					onclick={() => (lineup = Array(6).fill(null))}>Clear lineup</Button
				>
			</div>
		</section>
	</div>
	<ForecastHistory {session} />
</Page>

<style>
	.page-intro {
		margin-bottom: 20px;
	}
	p {
		font-size: 13px;
		line-height: 1.5;
		margin: 0;
	}
	.page-intro p,
	.description,
	.panel-heading span,
	small {
		color: var(--mg-fg-secondary, #aaa);
	}
	.panel {
		background: var(--mg-surface, #252525);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 14px;
		padding: 16px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-bottom: 16px;
	}
	h2,
	h3 {
		margin: 0;
		font-weight: 600;
	}
	h2 {
		font-size: 17px;
	}
	h3 {
		font-size: 14px;
	}
	.panel-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 8px;
	}
	.panel-heading span {
		font-size: 12px;
	}
	.toolbar {
		display: flex;
		align-items: end;
		gap: 12px;
		flex-wrap: wrap;
	}
	.toolbar > :global(*) {
		min-width: 0;
		flex: 1;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
		gap: 16px;
		align-items: start;
	}
	.table-scroll {
		max-height: 300px;
		overflow: auto;
	}
	.table-scroll.generated {
		max-height: 450px;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	thead {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--mg-surface, #252525);
	}
	th,
	td {
		padding: 9px 8px;
		text-align: right;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		white-space: nowrap;
	}
	th:first-child,
	td:first-child {
		text-align: left;
	}
	th {
		color: var(--mg-fg-secondary, #aaa);
		font-weight: 500;
	}
	.own {
		background: color-mix(in srgb, #a18ad2 12%, transparent);
	}
	.team-link {
		text-align: left;
		color: inherit;
		font: inherit;
		border: 0;
		background: none;
		padding: 0;
		cursor: pointer;
	}
	.team-link:hover {
		text-decoration: underline;
	}
	.red {
		color: #f49c91;
	}
	.blue {
		color: #9fb6ff;
	}
	.alliances {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}
	.lineup {
		min-width: 0;
		display: grid;
		gap: 7px;
		background: var(--mg-surface-secondary, #303030);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		padding: 12px;
	}
	.estimate {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
	}
	.estimate strong {
		font-size: 26px;
	}
	.margin {
		text-align: center;
	}
	@media (max-width: 1150px) {
		.layout {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 560px) {
		.alliances {
			grid-template-columns: 1fr;
		}
	}
</style>
