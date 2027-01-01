<script lang="ts">
	import type {
		RankSimulationMatch,
		RankSimulationOutcome,
	} from '@lovat/contracts';
	import MatchRow from '#lib/features/scouting/desktop/MatchRow.svelte';
	import type { ScheduledMatch, TeamSummary } from '#lib/data/model.ts';
	import { resolveOutcome, type MatchRankImpact } from './model.ts';
	let {
		match,
		eventId,
		teams,
		override,
		ownTeam,
		impact,
		impactTeam,
		onchange,
	}: {
		match: RankSimulationMatch;
		eventId: string;
		teams: readonly TeamSummary[];
		override?: RankSimulationOutcome;
		ownTeam?: number;
		impact?: MatchRankImpact;
		impactTeam?: number;
		onchange: (outcome?: RankSimulationOutcome) => void;
	} = $props();
	const outcome = $derived(
		resolveOutcome(match, override ? { [match.key]: override } : {}),
	);

	const scheduled = $derived<ScheduledMatch>({
		key: match.key,
		label: 'Q' + match.number,
		number: match.number,
		level: 'qualification',
		phase: match.completed ? 'completed' : 'upcoming',
		startTime: null,
		red: match.red.teams,
		blue: match.blue.teams,
		redStations: [],
		blueStations: [],
	});
	const state = $derived(
		match.completed
			? 'FINAL'
			: override
				? 'MANUAL · ' + override
				: match.outcome
					? 'Predicted · ' + match.outcome
					: 'No prediction',
	);
</script>

<section
	class="match-row"
	class:changed={!!override}
	aria-label={'Qualification ' + match.number}
>
	<MatchRow
		match={scheduled}
		{eventId}
		{teams}
		selectedTeam={ownTeam}
		simulationStatus={state}
		simulation={{
			outcome,
			scores: { blue: match.blue.score, red: match.red.score },
			rankingPoints: {
				blue: match.blue.rankingPoints,
				red: match.red.rankingPoints,
			},
			onselect: match.completed ? undefined : onchange,
		}}
	/>
	{#if impact && impactTeam != null}
		<div class="rank-impact" aria-label={'Rank impact for team ' + impactTeam}>
			<strong
				>#{impact.best}{impact.best === impact.worst
					? ''
					: '–' + impact.worst}</strong
			>
			<span>Blue #{impact.blue} · Tie #{impact.tie} · Red #{impact.red}</span>
		</div>
	{/if}
	{#if !match.completed}
		<div
			class="outcomes"
			role="group"
			aria-label={'Q' + match.number + ' outcome'}
		>
			<button
				type="button"
				class="auto"
				aria-pressed={!override}
				onclick={() => onchange(undefined)}
				aria-label={'Q' + match.number + ' use prediction'}>Auto</button
			>
			<button
				type="button"
				aria-pressed={override === 'tie'}
				onclick={() => onchange('tie')}
				aria-label={'Q' + match.number + ' tie'}>Tie</button
			>
		</div>
	{/if}
</section>

<style>
	.match-row {
		min-width: 0;
	}
	.match-row.changed :global(.desktop-match-row) {
		border-color: var(--mg-accent, #9883cb);
	}
	.rank-impact {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 6px;
		margin-top: 8px;
		font-size: 11px;
		color: var(--mg-fg-secondary, #aaa);
		font-variant-numeric: tabular-nums;
	}
	.rank-impact strong {
		color: var(--mg-fg-primary, #eee);
		font-size: 13px;
	}
	.outcomes {
		display: grid;
		grid-template-columns: repeat(2, minmax(64px, 88px));
		justify-content: end;
		gap: 4px;
		margin-top: 4px;
	}
	.outcomes button {
		border: 1px solid transparent;
		border-radius: 5px;
		background: var(--mg-control, #343434);
		padding: 6px 4px;
		color: var(--mg-fg-secondary, #bdbdbd);
		font:
			500 12px/16px Heebo,
			sans-serif;
		cursor: pointer;
	}
	.outcomes button:hover {
		background: var(--mg-control-selected, #424242);
	}
	.outcomes button[aria-pressed='true'] {
		border-color: #aaa;
		color: var(--mg-fg-primary, #f2f2f2);
		background: #454545;
	}
	.outcomes button:focus-visible {
		outline: 2px solid var(--mg-fg-primary, #eee);
		outline-offset: 2px;
	}
</style>
