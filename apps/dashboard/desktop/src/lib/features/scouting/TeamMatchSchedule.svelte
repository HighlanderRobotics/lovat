<script lang="ts">
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import { Button, SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import { officialMatchScores } from '#lib/features/team-lookup/public-results.ts';
	import SegmentedChoice from '#lib/shared/components/SegmentedChoice.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import DesktopMatchRow from './desktop/MatchRow.svelte';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	let {
		session,
		onaction,
		team,
		desktop = false,
	}: {
		session: FeaturePageProps['session'];
		onaction: FeaturePageProps['onaction'];
		team: number;
		desktop?: boolean;
	} = $props();
	let error = $state('');
	let retry = $state(0);
	const eventId = $derived(session.event?.id);
	const loaded = $derived(!!eventId && session.schedule?.eventId === eventId);
	const selected = $derived(
		loaded
			? session.schedule!.matches.filter((match) =>
					[...match.red, ...match.blue].includes(team),
				)
			: [],
	);
	let search = $state('');
	let filter = $state('All');
	const visible = $derived(
		desktop
			? selected.filter((match) => {
					if (
						(filter === 'Completed' && match.phase !== 'completed') ||
						(filter === 'Upcoming' && match.phase === 'completed')
					)
						return false;
					const needle = search.trim().toLowerCase();
					return (
						!needle ||
						[
							match.key,
							(match.level === 'qualification' ? 'Q' : 'Elimination ') +
								match.number,
							...match.blue.map(String),
							...match.red.map(String),
						].some((value) => value.toLowerCase().includes(needle))
					);
				})
			: selected,
	);
	function open(match: ScheduledMatch) {
		onaction({
			type: 'navigation.open',
			route: match.phase === 'completed' ? 'match.post.blue' : 'match.pre.blue',
			params: { match: match.key },
		});
	}
	function matchStatus(match: ScheduledMatch) {
		if (match.phase === 'completed') {
			return [...match.blueStations, ...match.redStations].some(
				(station) =>
					station.team === team &&
					(station.submitted || station.externalReports > 0),
			)
				? 'Scouted'
				: 'Final';
		}
		if (match.phase === 'in-progress') return 'In progress';
		return match.startTime
			? new Date(match.startTime * 1000).toLocaleTimeString([], {
					hour: 'numeric',
					minute: '2-digit',
				})
			: 'Scheduled';
	}
	$effect(() => {
		retry;
		if (!eventId || loaded) return;
		let current = true;
		untrack(() => {
			error = '';
			void session.loadSchedule().catch((cause) => {
				if (current)
					error =
						cause instanceof Error ? cause.message : 'Schedule unavailable.';
			});
		});
		return () => {
			current = false;
		};
	});
</script>

<div class="team-match-schedule" aria-label="Team match schedule">
	{#if error}
		<p role="alert">{error}</p>
		<Button variant="secondary" onclick={() => retry++}>Retry</Button>
	{:else if eventId && !loaded}
		<SkeletonRows label="Loading matches" height={140} />
	{:else}
		{#if desktop}<div class="schedule-toolbar">
				<div>
					<h3>Team match schedule</h3>
					<small>{visible.length} of {selected.length} matches</small>
				</div>
				<div class="schedule-controls">
					<SearchField
						label="Search team matches"
						placeholder="Search match or team"
						bind:value={search}
					/><SegmentedChoice
						label="Team match filter"
						items={['All', 'Upcoming', 'Completed'].map((value) => ({
							value,
							label: value,
						}))}
						bind:value={filter}
					/>
				</div>
			</div>{/if}
		{#each visible as match (match.key)}
			{@const fallback = officialMatchScores(
				session.event!.id,
				match.number,
				match.level,
			)}
			{@const red = match.scores?.red.score ?? fallback?.red}
			{@const blue = match.scores?.blue.score ?? fallback?.blue}
			<article class="team-lookup-match" aria-label="Team lookup match card">
				<div class="desktop-row">
					<DesktopMatchRow
						{match}
						eventId={session.event!.id}
						teams={session.roster}
						selectedTeam={team}
						onopen={() => open(match)}
						onteam={(number) => onaction({ type: 'lookup.team', team: number })}
					/>
				</div>
				<button class="match-heading" onclick={() => open(match)}
					><span class="match-title"
						><span
							>{match.level === 'qualification'
								? 'Qualification'
								: 'Elimination'}
							{match.number}</span
						><span class="status">{matchStatus(match)}</span></span
					><img
						src={match.phase === 'upcoming'
							? '/design-assets/55171.svg'
							: '/design-assets/6a8ca.svg'}
						width="24"
						height="24"
						alt=""
					/></button
				>
				{#each ['blue', 'red'] as color}{@const alliance = color as
						'red' | 'blue'}
					{@const score = alliance === 'red' ? red : blue}
					{@const bonuses = match.scores?.[alliance].rankingBonuses}
					<div class="alliance {color}" aria-label={`${color} alliance`}>
						<div class="teams">
							{#each match[alliance] as number}<button
									class:selected={number === team}
									onclick={() =>
										onaction({ type: 'lookup.team', team: number })}
									><strong>{number}</strong><small
										>{session.roster?.find((t) => t.number === number)?.name ??
											'Team'}</small
									></button
								>{/each}
						</div>
						<div
							class="score"
							class:winner={red != null &&
								blue != null &&
								(alliance === 'red' ? red > blue : blue > red)}
						>
							<span>{score != null ? Math.round(score) : '—'}</span>
							{#if bonuses?.length}<span
									class="bonuses"
									aria-label={`${bonuses.filter(Boolean).length} of ${bonuses.length} ranking bonuses`}
								>
									{#each bonuses as earned}<img
											src={`/design-assets/${earned ? (alliance === 'blue' ? '388e3' : 'a2d06') : '69c3d'}.svg`}
											width="8"
											height="8"
											alt=""
										/>{/each}
								</span>{/if}
						</div>
					</div>{/each}
			</article>
		{:else}
			<EmptyState
				title={desktop && selected.length
					? 'No matching matches'
					: eventId
						? 'No matches for this team'
						: 'No tournament selected'}
			/>
		{/each}
	{/if}
</div>

<style>
	.schedule-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 4px;
	}
	.schedule-toolbar h3 {
		font:
			500 18px/24px Roboto,
			sans-serif;
		margin: 0;
	}
	.schedule-toolbar small {
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		font-size: 12px;
	}
	.schedule-controls {
		display: flex;
		gap: 10px;
		align-items: center;
		flex-wrap: wrap;
	}

	.desktop-row {
		display: none;
	}
	:global(.desktop-layout) .desktop-row {
		display: block;
	}
	:global(.desktop-layout) .team-lookup-match {
		background: transparent;
		border-radius: 12px;
	}
	:global(.desktop-layout) .team-lookup-match > .match-heading,
	:global(.desktop-layout) .team-lookup-match > .alliance {
		display: none;
	}
	.team-match-schedule {
		display: grid;
		gap: 10px;
		padding-top: 10px;
	}
	.team-lookup-match {
		border-radius: 7px;
		overflow: hidden;
		background: #292929;
	}
	.match-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		height: 44px;
		padding: 8px 10px;
		background: transparent;
		color: inherit;
		font:
			500 14px/21px Heebo,
			sans-serif;
	}
	.match-title {
		display: flex;
		align-items: center;
		gap: 7px;
	}
	.status {
		background: #424242;
		padding: 4px 7px;
		border-radius: 5px;
		font:
			500 10px/14px Heebo,
			sans-serif;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		white-space: nowrap;
	}
	.alliance {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 47px;
		min-height: 42px;
	}
	.blue {
		background: #364077;
	}
	.red {
		background: #793f3e;
	}
	.teams {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		padding: 0 10px;
		gap: 7px;
		min-width: 0;
		align-items: center;
	}
	.teams button {
		display: grid;
		gap: 2px;
		min-width: 0;
		padding: 0;
		background: transparent;
		color: inherit;
		text-align: left;
	}
	.teams button:nth-child(2) {
		text-align: center;
	}
	.teams button:nth-child(3) {
		text-align: right;
	}
	.teams strong {
		font:
			400 16px/17px Heebo,
			sans-serif;
	}
	.teams .selected strong {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.teams small {
		font:
			700 8px/11px Heebo,
			sans-serif;
		color: #ffffffb3;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.score {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		border-inline-start: 1px solid #ffffff24;
		font:
			400 18px/20px Heebo,
			sans-serif;
	}
	.score.winner {
		font-weight: 700;
	}
	.bonuses {
		display: flex;
		gap: 3px;
	}
</style>
