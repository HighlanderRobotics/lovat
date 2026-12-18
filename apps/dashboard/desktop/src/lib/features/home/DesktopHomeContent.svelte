<script lang="ts">
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import {
		getAllianceSelections,
		getTournaments,
		matchPredictionQuery,
		qualificationForecastQuery,
		type AllianceSelection,
	} from '#lib/api/endpoints.ts';
	import { demoHomeForecast } from '#lib/data/mock/home-forecast.ts';
	import type { MatchSummary, ScheduledMatch } from '#lib/data/model.ts';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import MatchRow from '#lib/features/scouting/desktop/MatchRow.svelte';
	import {
		matchCardForecast,
		projectMatchCard,
		type MatchCardForecast,
	} from '#lib/features/scouting/desktop/matchForecast.ts';
	import EventStandingCard from './EventStandingCard.svelte';
	import {
		desktopMatchSlots,
		leadingTeams,
		type DesktopMatchSlot,
	} from './model.ts';

	let {
		session,
		onaction,
		onmatch,
		onschedule,
	}: Pick<FeaturePageProps, 'session' | 'onaction'> & {
		onmatch: (match: MatchSummary, completed: boolean) => void;
		onschedule: () => void;
	} = $props();
	const event = $derived(session.event!);
	const schedule = $derived(
		session.schedule?.eventId === event?.id ? session.schedule : undefined,
	);
	const slots = $derived(
		desktopMatchSlots(session.matchStatus, schedule, event?.id ?? ''),
	);
	const leaders = $derived(leadingTeams(session.standings, event?.id ?? ''));
	const ownStanding = $derived(
		session.standings.find(
			(row) => row.eventId === event?.id && row.team.number === event.team,
		),
	);
	const teams = $derived([
		...session.standings
			.filter((row) => row.eventId === event?.id)
			.map(({ team }) => team),
		...(session.roster ?? []),
	]);
	const names = $derived(
		new Map(teams.map(({ number, name }) => [number, name])),
	);
	const quals = $derived(
		schedule?.matches.filter(({ level }) => level === 'qualification') ?? [],
	);
	const qualsComplete = $derived(
		quals.filter(({ phase }) => phase === 'completed').length,
	);
	const playoffs = $derived(
		schedule?.matches.filter(({ level }) => level === 'elimination') ?? [],
	);
	const inPlayoffs = $derived(
		playoffs.some(({ phase }) => phase !== 'upcoming') ||
			(playoffs.length > 0 &&
				quals.length > 0 &&
				qualsComplete === quals.length),
	);
	const upForTeam = $derived(
		(schedule?.matches ?? [])
			.filter(
				(match) =>
					match.phase === 'upcoming' &&
					event?.team != null &&
					[...match.blue, ...match.red].includes(event.team),
			)
			.slice(0, 3),
	);
	const teamPlayoffs = $derived(
		playoffs
			.filter(
				(match) =>
					event?.team != null &&
					[...match.blue, ...match.red].includes(event.team),
			)
			.slice(-4),
	);
	let alliances = $state<AllianceSelection[]>([]);
	let forecasts = $state<Record<string, MatchCardForecast>>({});
	let projectedRank = $state<number | null>(null);
	let catalogWeek = $state<number | null>(null);
	const eventWeek = $derived(event.week ?? catalogWeek);
	let scheduleError = $state(false);
	let alliancesUnavailable = $state(false);
	const ownAlliance = $derived(
		alliances.find(
			({ teams }) => event?.team != null && teams.includes(event.team),
		),
	);
	function scheduledMatch({ kind, match }: DesktopMatchSlot): ScheduledMatch {
		const scheduled = schedule?.matches.find(({ key }) => key === match.key);
		return {
			...match,
			level:
				scheduled?.level ??
				(match.label.startsWith('Q') ? 'qualification' : 'elimination'),
			phase:
				kind === 'last'
					? 'completed'
					: kind === 'current'
						? 'in-progress'
						: 'upcoming',
			redStations: scheduled?.redStations ?? [],
			blueStations: scheduled?.blueStations ?? [],
		};
	}

	const clockTime = (match: MatchSummary) =>
		match.startTime == null
			? '—'
			: new Date(match.startTime * 1000).toLocaleTimeString([], {
					hour: 'numeric',
					minute: '2-digit',
				});
	const label = (match: ScheduledMatch) =>
		match.level === 'qualification'
			? `Qualification ${match.number}`
			: `Playoff ${match.label}`;
	const selectTeam = (team: number) => onaction({ type: 'lookup.team', team });
	const openAlliances = () =>
		onaction({ type: 'navigation.open', route: 'alliances.home' });

	$effect(() => {
		const id = event?.id;
		session.dataRevision;
		let active = true;
		untrack(() => {
			scheduleError = false;
			if (id && !schedule)
				void session.loadSchedule().catch(() => {
					if (active) scheduleError = true;
				});
		});
		return () => {
			active = false;
		};
	});
	$effect(() => {
		const expected = event?.id;
		const ready = inPlayoffs;
		session.dataRevision;
		let active = true;
		untrack(() => {
			alliances = [];
			alliancesUnavailable = false;
			if (expected && ready && session.data.kind !== 'mock')
				void getAllianceSelections(expected)
					.then((values) => {
						if (active) alliances = values;
					})
					.catch(() => {
						if (active) alliancesUnavailable = true;
					});
		});
		return () => {
			active = false;
		};
	});
	$effect(() => {
		const expectedEvent = event.id;
		const candidates = new Map(
			slots
				.filter(
					({ kind, match }) =>
						kind !== 'last' &&
						match.red.length === 3 &&
						match.blue.length === 3,
				)
				.map((slot) => [slot.match.key, scheduledMatch(slot)]),
		);
		session.dataRevision;
		let active = true;
		untrack(() => {
			forecasts = {};
			if (session.data.kind === 'mock') {
				forecasts = Object.fromEntries(
					[...candidates].flatMap(([key, match]) => {
						const score = demoHomeForecast.scores.get(key);
						if (!score) return [];
						return [[key, projectMatchCard(expectedEvent, match.level, score)]];
					}),
				);
				return;
			}
			for (const [key, match] of candidates)
				void matchPredictionQuery(match.red, match.blue)
					.fn()
					.then((result) => {
						if (active)
							forecasts[key] = matchCardForecast(
								expectedEvent,
								match.level,
								result,
							);
					})
					.catch(() => {});
		});
		return () => {
			active = false;
		};
	});
	$effect(() => {
		const eventId = event?.id;
		const team = event?.team;
		const canProject = quals.length > qualsComplete && !inPlayoffs;
		session.dataRevision;
		let active = true;
		untrack(() => {
			projectedRank = null;
			if (!eventId || team == null || !canProject) return;
			if (session.data.kind === 'mock') {
				if (eventId === demoHomeForecast.eventId)
					projectedRank = demoHomeForecast.ranks.get(team) ?? null;
				return;
			}
			void qualificationForecastQuery(eventId)
				.fn()
				.then(
					(rows) => {
						const index = rows.findIndex((row) => row.teamNumber === team);
						if (active && index !== -1) projectedRank = index + 1;
					},
					() => {},
				);
		});
		return () => {
			active = false;
		};
	});
	$effect(() => {
		const eventId = event.id;
		const week = event.week;
		let active = true;
		untrack(() => {
			catalogWeek = null;
			if (week != null || session.data.kind !== 'api') return;
			void getTournaments({ take: 1, skip: 0, filter: eventId }).then(
				({ tournaments }) => {
					if (active)
						catalogWeek =
							tournaments.find((row) => row.key === eventId)?.week ?? null;
				},
				() => {},
			);
		});
		return () => {
			active = false;
		};
	});
</script>

{#snippet qualificationProgress()}
	<div class="qualification-progress">
		<small id="home-qualification-progress">Qualification progress</small>
		<progress
			value={qualsComplete}
			max={quals.length}
			aria-labelledby="home-qualification-progress"
		></progress>
		<small class="progress-count">{qualsComplete}/{quals.length}</small>
	</div>
{/snippet}

<button
	class="event-hero"
	aria-label={event.name}
	class:photo={event.id.includes('casnf') || /san francisco/i.test(event.name)}
	type="button"
	onclick={() =>
		onaction({ type: 'navigation.open', route: 'settings.tournament' })}
>
	{#if event.id.includes('casnf') || /san francisco/i.test(event.name)}
		<img
			class="event-photo"
			src="/design-assets/desktop-event/san-francisco.jpg"
			alt=""
		/>
	{/if}
	<span class="caption">
		<span class="caption-text">
			<strong>{event.name}</strong>
			{#if eventWeek != null}
				<small>Week {eventWeek}</small>
			{/if}
		</span>
	</span>
</button>

{#if event.team != null}
	<EventStandingCard
		number={event.team}
		name={names.get(event.team) ?? session.user?.teamName ?? undefined}
		standing={ownStanding}
		{projectedRank}
		inline
		logoSrc={event.team === 8033 ? '/team-logos/8033.png' : undefined}
		children={!inPlayoffs && quals.length ? qualificationProgress : undefined}
	/>
{:else if !inPlayoffs && quals.length}
	<div class="panel">{@render qualificationProgress()}</div>
{/if}

<section class="home-matches" aria-labelledby="home-matches">
	<button
		class="heading"
		aria-label="Matches"
		type="button"
		onclick={onschedule}
		><h2 id="home-matches">Matches</h2>
		<img src="/design-assets/desktop-event/section-arrow.svg" alt="" /></button
	>
	{#if slots.length}
		<div class="matches">
			{#each slots as slot (slot.kind)}
				<div data-match-slot={slot.kind}>
					<MatchRow
						match={scheduledMatch(slot)}
						eventId={event.id}
						{teams}
						selectedTeam={event.team ?? undefined}
						prediction={forecasts[slot.match.key]}
						ownNext={slot.kind === 'followed'}
						onopen={() => onmatch(slot.match, slot.kind === 'last')}
						onteam={selectTeam}
					/>
				</div>
			{/each}
		</div>
	{:else}
		<div class="panel status" role="status">
			{scheduleError ? 'Match schedule unavailable' : 'No matches scheduled'}
		</div>
	{/if}
</section>

<div class="columns">
	<div
		class:empty={!(
			(inPlayoffs ? teamPlayoffs : upForTeam).length && event.team != null
		)}
	>
		{#if (inPlayoffs ? teamPlayoffs : upForTeam).length && event.team != null}
			<section
				class="panel upcoming"
				aria-label={inPlayoffs ? 'Playoff path' : 'Upcoming matches'}
			>
				<div class="subheading">
					<h3>
						{inPlayoffs
							? `${event.team}’s playoff path`
							: `Upcoming for ${event.team}`}
					</h3>
					<small>Scheduled time</small>
				</div>
				{#each inPlayoffs ? teamPlayoffs : upForTeam as match (match.key)}
					{@const side =
						event.team != null && match.red.includes(event.team)
							? 'red'
							: 'blue'}
					<button
						class="line upcoming-match"
						type="button"
						onclick={() => onmatch(match, match.phase === 'completed')}
					>
						<span>{label(match)}</span>
						<span class="upcoming-alliance" class:red={side === 'red'}>
							{side === 'red' ? 'Red' : 'Blue'}
						</span>
						<span class="upcoming-time">{clockTime(match)}</span>
					</button>
				{/each}
			</section>
		{/if}
	</div>

	<div>
		<section aria-labelledby="home-teams">
			<button
				class="heading"
				aria-label="Teams"
				type="button"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'scouting.rankings' })}
				><h2 id="home-teams">Teams</h2>
				<img
					src="/design-assets/desktop-event/section-arrow.svg"
					alt=""
				/></button
			>
			<div class="leaders">
				{#each leaders as standing (standing.team.number)}
					<button
						class="leader"
						class:tinted={!!(
							standing.team.branding.tint || standing.team.branding.color
						)}
						style:--home-team-tint={standing.team.branding.tint}
						style:--home-team-color={standing.team.branding.color}
						class:followed={standing.team.number === event.team}
						type="button"
						onclick={() => selectTeam(standing.team.number)}
					>
						<span class="leader-identity">
							<TeamLogo
								number={standing.team.number}
								src={standing.team.branding.logo}
								color={standing.team.branding.color ?? '#383638'}
								size={36}
								imageSize={24}
							/>
							<span class="leader-label">
								<strong>{standing.team.number} · {standing.team.name}</strong>
								<small
									>{standing.rankingPoints ?? '—'} RP / {standing.played ?? '—'} QM</small
								>
							</span>
						</span>
						<b>{standing.rank}</b>
					</button>
				{:else}<div class="panel status" role="status">
						No published rankings
					</div>{/each}
			</div>
		</section>
		{#if inPlayoffs}
			<section aria-labelledby="home-alliances">
				<button
					class="heading"
					aria-label="Alliances"
					type="button"
					onclick={openAlliances}
					><h2 id="home-alliances">Alliances</h2>
					<img
						src="/design-assets/desktop-event/section-arrow.svg"
						alt=""
					/></button
				>
				{#if ownAlliance}
					<div class="panel">
						<h3>Your alliance</h3>
						<div class="alliance-roster">
							{#each ownAlliance.teams as team, index (team)}
								<button type="button" onclick={() => selectTeam(team)}
									><small>{index === 0 ? 'Captain' : `Pick ${index}`}</small
									><strong>{team}</strong><small title={names.get(team)}
										>{names.get(team) ?? '—'}</small
									></button
								>
							{/each}
						</div>
					</div>
				{:else}<div class="panel status" role="status">
						{alliancesUnavailable
							? 'Alliance rosters unavailable'
							: 'No posted alliance for your team'}
					</div>{/if}
			</section>
		{/if}
	</div>
</div>

<style>
	button {
		color: inherit;
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	.event-hero {
		position: relative;
		width: 100%;
		min-height: 146px;
		margin-block-end: 20px;
		overflow: hidden;
		border-radius: var(--mg-radius-sm, 7px);
		display: flex;
		align-items: end;
		padding: 22px 24px;
		text-align: start;
		background: var(--mg-surface, #262626);
	}
	.event-hero.photo {
		height: 226px;
	}
	.event-photo {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center;
	}
	.caption {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		color: #fff;
		text-shadow: 0 1px 6px #000c;
	}
	.caption-text {
		display: grid;
		gap: 3px;
		min-width: 0;
	}
	.qualification-progress {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr) max-content;
		align-items: center;
		gap: 9px;
	}
	.progress-count {
		font-variant-numeric: tabular-nums;
	}
	.caption strong {
		font:
			500 28px/36px Roboto,
			sans-serif;
	}
	small {
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			400 12px/17px Roboto,
			sans-serif;
	}
	.caption small {
		color: #fff;
	}
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1.56fr) minmax(0, 1fr);
		gap: 20px;
		margin-block-start: 16px;
	}
	.heading,
	.subheading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	.heading {
		width: 100%;
		padding: 0 2px 0 0;
		margin: 0 0 12px;
		min-height: 31px;
		background: transparent;
		text-align: start;
	}
	.heading:hover {
		color: var(--mg-fg-strong, #fff);
	}
	h2 {
		font:
			500 19px/28px Roboto,
			sans-serif;
		margin: 0;
	}
	h3 {
		font:
			500 15px/21px Roboto,
			sans-serif;
		margin: 0;
	}
	.home-matches {
		margin-block-start: 16px;
	}
	.matches {
		display: grid;
		gap: 8px;
	}
	.columns:has(> .empty) {
		grid-template-columns: minmax(0, 1fr);
	}
	.columns > .empty {
		display: none;
	}
	.leaders {
		display: grid;
		gap: 8px;
	}
	.leader {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		text-align: start;
		padding: 6px 10px;
		border: 1px solid #39363b;
		border-radius: var(--mg-radius-sm, 7px);
		background: var(--mg-surface, #292929);
		min-height: 54px;
	}
	.leader.tinted {
		background-color: #292929;
		background-image: linear-gradient(
			90deg,
			var(
				--home-team-tint,
				color-mix(in srgb, var(--home-team-color) 25%, transparent)
			),
			transparent
		);
	}
	.leader:hover {
		background-color: color-mix(in srgb, #292929 92%, white);
	}
	.line:is(button):hover,
	.alliance-roster button:hover {
		background: var(--mg-selected, #ffffff19);
	}
	.leader.followed {
		border-color: #5a486e;
	}
	.leader.followed:not(.tinted) {
		background-color: #302837;
	}
	.leader-identity {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}
	.leader-label {
		display: grid;
		min-width: 0;
		gap: 0;
	}
	.leader strong {
		font:
			400 15px/22px Roboto,
			sans-serif;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.leader-label small {
		font-size: 13px;
		line-height: 18px;
	}
	.leader b {
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.panel {
		border: 1px solid var(--mg-line-edge, #3d3d3d);
		border-radius: var(--mg-radius-sm, 7px);
		background: var(--mg-base, #222);
		padding: 13px 14px;
	}
	.status {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.upcoming,
	.columns > div > section + section {
		margin-block-start: 17px;
	}
	.line {
		width: 100%;
		display: flex;
		justify-content: space-between;
		gap: 12px;
		align-items: center;
		padding: 9px 0;
		border-block-start: 1px solid var(--mg-line-edge, #3d3d3d);
		text-align: start;
		font:
			400 14px/19px Roboto,
			sans-serif;
		background: transparent;
	}
	.upcoming-match {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 47px 78px;
	}
	.upcoming-alliance {
		border-radius: 4px;
		background: #364077;
		padding: 1px 4px;
		text-align: center;
		color: #fff;
		font:
			500 11px/17px Roboto,
			sans-serif;
	}
	.upcoming-alliance.red {
		background: #793f3e;
	}
	.upcoming-time {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.upcoming .subheading {
		padding-block-end: 9px;
	}
	.alliance-roster {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 6px;
		margin-block-start: 6px;
	}
	.alliance-roster button {
		display: grid;
		min-width: 0;
		gap: 2px;
		padding: 6px 4px;
		background: transparent;
		text-align: start;
	}
	.alliance-roster small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	progress {
		--progress-fill: var(--mg-primary, #b59aff);
		appearance: none;
		display: block;
		width: 100%;
		height: 4px;
		border: 0;
		border-radius: 4px;
		overflow: hidden;
		background: var(--mg-line-edge, #3d3d3d);
		accent-color: var(--progress-fill);
	}
	progress::-webkit-progress-bar {
		background: transparent;
	}
	progress::-webkit-progress-value {
		background: var(--progress-fill);
	}
	progress::-moz-progress-bar {
		background: var(--progress-fill);
	}
</style>
