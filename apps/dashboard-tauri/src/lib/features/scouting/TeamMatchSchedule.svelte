<script lang="ts">
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	import type { MatchScheduleMatch } from '#lib/api/endpoints.ts';
	import { GameMatchIdentity, MatchType } from '#lib/models/match.ts';
	import MatchPreview from './MatchPreview.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	let {
		session,
		onaction,
		team,
	}: {
		session: FeaturePageProps['session'];
		onaction: FeaturePageProps['onaction'];
		team: number;
	} = $props();
	let matches = $state<ScheduledMatch[]>([]),
		error = $state(''),
		loading = $state(false);
	$effect(() => {
		const event = session.event?.id;
		untrack(() => {
			if (!event) return;
			loading = true;
			error = '';
			void session.data
				.listSchedule(event)
				.then((schedule) => {
					matches = schedule.matches;
				})
				.catch(
					(e) =>
						(error = e instanceof Error ? e.message : 'Schedule unavailable.'),
				)
				.finally(() => (loading = false));
		});
	});
	function card(match: ScheduledMatch): MatchScheduleMatch {
		const slots = (alliance: 'red' | 'blue') =>
			match[alliance === 'red' ? 'redStations' : 'blueStations'].map(
				(slot) => ({
					teamNumber: slot.team,
					alliance,
					scouters: slot.scouter
						? [{ name: slot.scouter, isScouted: slot.submitted }]
						: [],
					externalReportCount: slot.externalReports,
				}),
			);
		return {
			identity: new GameMatchIdentity(
				match.level === 'qualification'
					? MatchType.qualifier
					: MatchType.elimination,
				match.number,
				session.event!.id,
			),
			isFinished: match.phase === 'completed',
			isScouted: [...match.redStations, ...match.blueStations].some(
				(s) => s.submitted,
			),
			red: slots('red') as MatchScheduleMatch['red'],
			blue: slots('blue') as MatchScheduleMatch['blue'],
		};
	}
	const selected = $derived(
		matches.filter((match) => [...match.red, ...match.blue].includes(team)),
	);
</script>

<div class="team-match-schedule" aria-label="Team match schedule">
	{#if loading}<p role="status">Loading matches…</p>{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#each selected as match (match.key)}<MatchPreview
			match={card(match)}
			onteam={(team) => onaction({ type: 'lookup.team', team })}
			onopen={() =>
				onaction({
					type: 'navigation.open',
					route:
						match.phase === 'completed' ? 'match.post.blue' : 'match.pre.blue',
					params: { match: match.key },
				})}
		/>{:else}{#if !loading && !error}<EmptyState
				title="No matches for this team"
			/>{/if}{/each}
</div>

<style>
	.team-match-schedule {
		display: grid;
		gap: 10px;
		padding-top: 10px;
	}
</style>
