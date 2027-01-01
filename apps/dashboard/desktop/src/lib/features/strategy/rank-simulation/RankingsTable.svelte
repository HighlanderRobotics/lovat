<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { rankingScore, type SimulatedTeam } from './model.ts';

	let {
		compact = false,
		visibleRankings,
		original,
		ownTeam,
		names,
		onlookup,
		onfocus,
		impactTeam,
	}: {
		compact?: boolean;
		visibleRankings: SimulatedTeam[];
		original: ReadonlyMap<number, number | null>;
		ownTeam?: number;
		names: ReadonlyMap<number, string>;
		onlookup: (team: number) => void;
		onfocus?: (team: number) => void;
		impactTeam?: number;
	} = $props();
	function movement(rank: number | null, team: number) {
		const initial = original.get(team);
		return initial == null || rank == null ? null : initial - rank;
	}
	const signed = (n: number) => (n > 0 ? '+' + n : String(n));
</script>

<div class="table-wrapper" class:compact>
	<table aria-label="Projected qualification rankings">
		<thead
			><tr
				><th scope="col" title="Rank">{compact ? '#' : 'Rank'}</th><th
					scope="col">Team</th
				><th scope="col">Δ</th>{#if onfocus}<th scope="col">Focus</th>{/if}<th
					scope="col">RP</th
				><th scope="col" title="Ranking points per match"
					>{compact ? 'RP/M' : 'RP/match'}</th
				><th scope="col">W–L–T</th></tr
			></thead
		>
		<tbody>
			{#each visibleRankings as row (row.teamNumber)}
				{@const delta = movement(row.rank, row.teamNumber)}
				<tr class:own={row.teamNumber === ownTeam} data-team={row.teamNumber}>
					<td class="rank">{row.rank ?? '—'}</td>
					<td class="team-cell">
						<button
							type="button"
							class="team-link"
							title={names.get(row.teamNumber)}
							onclick={() => onlookup(row.teamNumber)}
							><strong>{row.teamNumber}</strong><span
								>{names.get(row.teamNumber) ?? '—'}</span
							></button
						>
					</td>
					<td
						class:positive={delta != null && delta > 0}
						class:negative={delta != null && delta < 0}
						aria-label={delta === null
							? 'No baseline rank'
							: delta > 0
								? `Up ${delta} ranks`
								: delta < 0
									? `Down ${-delta} ranks`
									: 'Unchanged'}
						>{delta == null || delta === 0 ? '—' : signed(delta)}</td
					>
					{#if onfocus}
						<td>
							<button
								class="focus-team"
								type="button"
								aria-pressed={row.teamNumber === impactTeam}
								aria-label={'Focus team ' + row.teamNumber}
								onclick={() => onfocus?.(row.teamNumber)}
							>
								{row.teamNumber === impactTeam ? '✓' : '○'}
							</button>
						</td>
					{/if}
					<td
						title={row.missing
							? 'Partial RP estimate'
							: 'Projected ranking points'}
						>{row.played ? row.rankingPoints : '—'}{row.missing && row.played
							? '*'
							: ''}</td
					>
					<td>{rankingScore(row)?.toFixed(2) ?? '—'}</td>
					<td
						>{row.played ? [row.wins, row.losses, row.ties].join('–') : '—'}</td
					>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if !visibleRankings.length}<EmptyState title="No matching teams" />{/if}
</div>

<style>
	.table-wrapper {
		overflow: auto;
		min-height: 0;
		flex: 1;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
	thead {
		position: sticky;
		top: 0;
		background: var(--mg-surface, #252525);
		z-index: 1;
	}
	th {
		text-align: left;
		color: var(--mg-fg-secondary, #aaa);
		font-weight: 500;
		padding: 8px 7px;
		white-space: nowrap;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	td {
		padding: 8px 7px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		white-space: nowrap;
	}
	td.rank {
		font-weight: 600;
	}
	.team-cell {
		width: 100%;
		max-width: 180px;
		min-width: 0;
	}
	.team-link {
		border: 0;
		background: transparent;
		color: inherit;
		padding: 0;
		text-align: left;
		cursor: pointer;
		display: flex;
		gap: 7px;
		align-items: center;
		min-width: 0;
		width: 100%;
	}
	.team-link strong {
		font-weight: 600;
	}
	.team-link span {
		color: var(--mg-fg-secondary, #bbb);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
		max-width: 120px;
	}
	.team-link:hover span {
		text-decoration: underline;
	}
	.team-link:focus-visible {
		outline: 2px solid var(--mg-fg-primary, #eee);
		outline-offset: 2px;
	}
	.focus-team {
		background: transparent;
		color: var(--mg-fg-secondary, #bbb);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 5px;
		width: 26px;
		height: 26px;
		cursor: pointer;
	}
	.focus-team[aria-pressed='true'] {
		color: var(--mg-fg-primary, #eee);
		background: var(--mg-control-selected, #424242);
	}
	.focus-team:focus-visible {
		outline: 2px solid var(--mg-fg-primary, #eee);
	}
	tr.own {
		background: color-mix(in srgb, #a18ad2 14%, transparent);
	}
	.positive {
		color: #8ddca0;
		font-weight: 600;
	}
	.negative {
		color: #f39794;
		font-weight: 600;
	}

	.compact table {
		font-size: 11px;
	}
	.compact th,
	.compact td {
		padding: 6px 4px;
	}
	.compact .team-link {
		display: grid;
		gap: 0;
		line-height: 15px;
	}
	.compact .team-link span {
		max-width: 96px;
	}
	.compact .focus-team {
		width: 21px;
		height: 21px;
	}
	@media (max-width: 560px) {
		.team-link span {
			max-width: 70px;
		}
		td,
		th {
			padding: 8px 4px;
		}
	}
</style>
