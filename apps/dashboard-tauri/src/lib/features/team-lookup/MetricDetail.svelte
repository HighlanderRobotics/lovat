<script lang="ts">
	import { Dialog } from '@highlanderrobotics/magnolia-svelte/v2';
	import {
		numToStringRounded as fixed,
		type CategoryMetric,
	} from '#lib/metrics.ts';
	import type { MetricDetails, MetricRanking } from '#lib/api/endpoints.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	let {
		metric,
		choices,
		details,
		rankings = [],
		team,
		onmetric,
		onmatch,
		onteam,
	}: {
		metric: CategoryMetric;
		choices: CategoryMetric[];
		details: MetricDetails;
		rankings?: MetricRanking[];
		team: number;
		onmetric: (path: string) => void;
		onmatch: (key: string) => void;
		onteam: (team: number) => void;
	} = $props();
	let showRanks = $state(false);
	const rank = $derived(rankings.find((row) => row.team === team)?.rank);
	const average = $derived(
		rankings.length
			? rankings.reduce((sum, row) => sum + row.value, 0) / rankings.length
			: typeof details.all === 'number'
				? details.all
				: null,
	);
	const result = $derived(
		rankings.find((row) => row.team === team)?.value ??
			(typeof details.result === 'number' ? details.result : null),
	);
	const difference = $derived(
		result !== null && average !== null ? result - average : null,
	);
	const points = $derived(
		details.array.filter((row) => row.dataPoint !== null),
	);
	const max = $derived(Math.max(1, ...points.map((row) => row.dataPoint ?? 0)));
	const width = $derived(Math.max(313, points.length * 42 + 42));
</script>

<div class="metric-detail">
	<div class="metric-tabs" role="tablist" aria-label="Category metrics">
		{#each choices as choice}<button
				role="tab"
				aria-selected={choice.path === metric.path}
				onclick={() => onmetric(choice.path)}
				>{choice.abbreviatedLocalizedName}</button
			>{/each}
	</div>
	<div class="comparison">
		<div>
			<strong
				>{fixed(result)}{#if rank}<button
						class="rank"
						onclick={() => (showRanks = true)}>#{rank}</button
					>{/if}</strong
			><small>This team</small>
		</div>
		<div><strong>{fixed(average)}</strong><small>All teams</small></div>
		<div>
			<strong
				>{difference !== null && difference > 0 ? '+' : ''}{fixed(
					difference,
				)}</strong
			><small>Difference</small>
		</div>
	</div>
	{#if points.length}<figure>
			<div
				class="chart-scroll"
				role="region"
				aria-label={`${metric.abbreviatedLocalizedName} by match`}
			>
				<svg
					viewBox={`0 0 ${width} 260`}
					style:width={`${width}px`}
					height="260"
					role="img"
					aria-label={`${metric.abbreviatedLocalizedName} by match`}
				>
					{#each [0, 0.25, 0.5, 0.75, 1] as part}<line
							x1="35"
							x2={width - 5}
							y1={225 - part * 200}
							y2={225 - part * 200}
							stroke="#323232"
						/><text x="30" y={229 - part * 200} text-anchor="end"
							>{fixed(max * part)}</text
						>{/each}
					{#each points as point, i}<g
							role="button"
							tabindex="0"
							aria-label={`${point.match.getShortLocalizedDescription()}: ${fixed(point.dataPoint)}`}
							onclick={() => onmatch(point.match.toMediumKey())}
							onkeydown={(e) => {
								if (e.key === 'Enter') onmatch(point.match.toMediumKey());
							}}
							><rect
								x={46 + i * 42}
								y={225 - ((point.dataPoint ?? 0) / max) * 200}
								width="24"
								height={Math.max(1, ((point.dataPoint ?? 0) / max) * 200)}
								rx="3"
								fill="#b59aff"
							/><text
								x={58 + i * 42}
								y={218 - ((point.dataPoint ?? 0) / max) * 200}
								text-anchor="middle">{fixed(point.dataPoint)}</text
							><text x={58 + i * 42} y="243" text-anchor="middle"
								>{point.match.getShortLocalizedDescription()}</text
							></g
						>{/each}
				</svg>
			</div>
			<figcaption>{points[0].tournamentName}</figcaption>
		</figure>{:else}<EmptyState title="No match data" />{/if}
</div>
<Dialog bind:open={showRanks} title="Tournament rankings"
	>{#each rankings as row}<button
			class="ranking-row"
			onclick={() => onteam(row.team)}
			><strong>#{row.rank}</strong><span>{row.team} · {row.name}</span><strong
				>{fixed(row.value)}</strong
			></button
		>{/each}</Dialog
>

<style>
	.metric-tabs {
		display: flex;
		gap: 4px;
		margin: 0 0 10px;
		overflow: auto;
	}
	.metric-tabs button {
		flex: 1;
		min-height: 36px;
		padding: 0 10px;
		white-space: nowrap;
		background: transparent;
		color: #b7b7b7;
		border-radius: 8px;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.metric-tabs [aria-selected='true'] {
		background: #ffffff29;
		color: #e6e6e6;
	}
	.comparison {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.comparison > div {
		display: grid;
		gap: 3px;
		align-content: center;
		text-align: center;
		background: #292929;
		border: 1px solid #424242;
		border-radius: 7px;
		min-height: 67px;
		padding: 10px 3px;
	}
	.comparison strong {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
		font:
			500 18px/27px Heebo,
			sans-serif;
	}
	.comparison small {
		font:
			400 14px/21px Heebo,
			sans-serif;
		color: #b8b8b8;
		white-space: nowrap;
	}
	.rank {
		padding: 0;
		color: #b59aff;
		background: transparent;
		font:
			500 12px/18px Heebo,
			sans-serif;
	}
	figure {
		margin: 8px 0;
		background: #292929;
		border: 1px solid #424242;
		border-radius: 7px;
		padding: 14px 10px 8px;
		overflow: hidden;
	}
	.chart-scroll {
		overflow: auto;
	}
	svg {
		display: block;
		max-width: none;
	}
	text {
		fill: #b8b8b8;
		font:
			400 11px/16px Roboto,
			sans-serif;
	}
	figcaption {
		text-align: center;
		font:
			400 12px/18px Roboto,
			sans-serif;
		color: #b8b8b8;
	}
	.ranking-row {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		width: 100%;
		background: transparent;
		color: inherit;
		text-align: left;
	}
	.ranking-row span {
		flex: 1;
	}
</style>
