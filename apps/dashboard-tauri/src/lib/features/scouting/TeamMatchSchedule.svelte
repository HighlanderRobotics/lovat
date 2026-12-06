<script lang="ts">
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	import { numToStringRounded as fixed } from '#lib/metrics.ts';
	import { officialMatchScores } from '#lib/features/team-lookup/public-results.ts';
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
	const selected = $derived(
		matches.filter((match) => [...match.red, ...match.blue].includes(team)),
	);
</script>

<div class="team-match-schedule" aria-label="Team match schedule">
	{#if loading}<SkeletonRows label="Loading matches" />{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#each selected as match (match.key)}
		{@const fallback = officialMatchScores(
			session.event!.id,
			match.number,
			match.level,
		)}
		<article class="team-lookup-match" aria-label="Team lookup match card">
			<button
				class="match-heading"
				onclick={() =>
					onaction({
						type: 'navigation.open',
						route:
							match.phase === 'completed'
								? 'match.post.blue'
								: 'match.pre.blue',
						params: { match: match.key },
					})}
				><span
					>{match.level === 'qualification' ? 'Qualification' : 'Elimination'}
					{match.number}</span
				><img
					src="/design-assets/49229.svg"
					width="24"
					height="24"
					alt=""
				/></button
			>
			{#each ['blue', 'red'] as color}{@const alliance = color as
					'red' | 'blue'}
				<div class="alliance {color}" aria-label={`${color} alliance`}>
					<div class="teams">
						{#each match[alliance] as number}<button
								class:selected={number === team}
								onclick={() => onaction({ type: 'lookup.team', team: number })}
								><strong>{number}</strong><small
									>{session.roster?.find((t) => t.number === number)?.name ??
										'Team'}</small
								></button
							>{/each}
					</div>
					<strong class="score"
						>{fixed(
							match.scores?.[alliance].score ?? fallback?.[alliance],
						)}</strong
					>
				</div>{/each}
		</article>
	{:else}{#if !loading && !error}<EmptyState
				title="No matches for this team"
			/>{/if}{/each}
</div>

<style>
	.team-match-schedule {
		display: grid;
		gap: 10px;
		padding-top: 10px;
	}
	.team-lookup-match {
		border: 1px solid #424242;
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
	.alliance {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px;
		min-height: 75px;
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
		gap: 7px;
		flex: 1;
		min-width: 0;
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
	.teams strong {
		font:
			500 16px/24px Heebo,
			sans-serif;
	}
	.teams .selected strong {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.teams small {
		font:
			400 10px/14px Heebo,
			sans-serif;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.score {
		font:
			500 24px/36px Heebo,
			sans-serif;
	}
</style>
