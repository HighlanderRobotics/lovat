<script lang="ts">
	import type {
		RankSimulationMatch,
		RankSimulationOutcome,
	} from '@lovat/contracts';
	import { resolveOutcome, type MatchRankImpact } from './model.ts';
	let {
		match,
		override,
		ownTeam,
		names,
		impact,
		impactTeam,
		onchange,
	}: {
		match: RankSimulationMatch;
		override?: RankSimulationOutcome;
		ownTeam?: number;
		names: ReadonlyMap<number, string>;
		impact?: MatchRankImpact;
		impactTeam?: number;
		onchange: (outcome?: RankSimulationOutcome) => void;
	} = $props();
	const sides = ['blue', 'red'] as const;
	const choices = ['blue', 'tie', 'red'] as const;
	const outcome = $derived(
		resolveOutcome(match, override ? { [match.key]: override } : {}),
	);
	const format = (n: number | null) => (n === null ? '—' : Math.round(n));
</script>

<section
	class="match-row"
	class:changed={!!override}
	aria-label={'Qualification ' + match.number}
>
	<div class="match-top">
		<strong>Q{match.number}</strong>
		<span class="state" class:manual={!!override}
			>{match.completed
				? 'FINAL'
				: override
					? 'MANUAL'
					: match.outcome
						? 'Predicted · ' + match.outcome
						: 'No prediction'}</span
		>
	</div>
	<div class="alliances">
		{#each sides as color (color)}
			<div
				class="alliance"
				class:blue={color === 'blue'}
				class:red={color === 'red'}
				class:winner={outcome === color}
			>
				<div class="team-list">
					{#each match[color].teams as team (team)}
						<div class="team" title={names.get(team) ?? String(team)}>
							<strong class:own={team === ownTeam}>{team}</strong>
							<span>{names.get(team) ?? ''}</span>
						</div>
					{/each}
				</div>
				<div class="score">
					<strong>{format(match[color].score)}</strong>
					<small
						>{match[color].rankingPoints === null
							? '—'
							: match[color].rankingPoints}
						{match.completed ? 'RP' : 'bonus RP'}</small
					>
				</div>
			</div>
		{/each}
	</div>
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
			{#each choices as color (color)}
				<button
					type="button"
					class={color}
					aria-pressed={override === color}
					onclick={() => onchange(color)}
					aria-label={'Q' +
						match.number +
						' ' +
						(color === 'tie' ? 'tie' : color + ' wins')}
				>
					{color === 'tie' ? 'Tie' : color === 'red' ? 'Red win' : 'Blue win'}
				</button>
			{/each}
		</div>
	{/if}
</section>

<style>
	.match-row {
		padding: 10px 12px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 9px;
		background: var(--mg-surface, #252525);
	}
	.match-row.changed {
		border-color: var(--mg-accent, #9883cb);
	}
	.match-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 7px;
	}
	.match-top strong {
		font-size: 15px;
	}
	.state {
		font-size: 11px;
		color: var(--mg-fg-secondary, #a6a6a6);
	}
	.manual {
		color: #c2a8ff;
	}
	.alliances {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}
	.alliance {
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px;
		border-radius: 6px;
		background: #33406a;
	}
	.alliance.red {
		background: #6b3638;
		flex-direction: row-reverse;
		text-align: right;
	}
	.alliance.winner {
		box-shadow: inset 0 0 0 1px #ffffff45;
	}
	.team-list {
		min-width: 0;
		flex: 1;
		display: grid;
		gap: 3px;
	}
	.team {
		display: flex;
		gap: 5px;
		min-width: 0;
		font-size: 12px;
		align-items: center;
	}
	.red .team {
		flex-direction: row-reverse;
	}
	.team span {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: #e5e5e5;
	}
	.team strong {
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	.team strong.own {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.score {
		flex-shrink: 0;
		display: grid;
		text-align: center;
		gap: 1px;
	}
	.score strong {
		font:
			600 23px/1.2 Heebo,
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	.score small {
		font-size: 9px;
		color: #e5e5e5;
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
		grid-template-columns: repeat(4, 1fr);
		gap: 4px;
		margin-top: 8px;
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
	.outcomes button.blue[aria-pressed='true'] {
		border-color: #8099f1;
		background: #334b8e;
		color: white;
	}
	.outcomes button.red[aria-pressed='true'] {
		border-color: #f08080;
		background: #843c3d;
		color: white;
	}
	.outcomes button:focus-visible {
		outline: 2px solid var(--mg-fg-primary, #eee);
		outline-offset: 2px;
	}
</style>
