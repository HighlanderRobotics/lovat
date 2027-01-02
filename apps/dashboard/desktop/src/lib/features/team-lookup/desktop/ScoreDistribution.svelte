<script lang="ts">
	import { scoreDistribution } from './score-distribution';
	import Glyph from '#lib/components/Icon.svelte';
	let {
		series,
		description,
	}: {
		series: { label: string; values: readonly (number | null | undefined)[] }[];
		description: string;
	} = $props();
	const rows = $derived(
		series.flatMap((item) => {
			const stats = scoreDistribution(item.values);
			return stats ? [{ ...item, stats }] : [];
		}),
	);
	const lower = $derived(Math.min(0, ...rows.map((row) => row.stats.min)));
	const upper = $derived(Math.max(1, ...rows.map((row) => row.stats.max)));
	const pos = (value: number) => (100 * (value - lower)) / (upper - lower);
	const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
	let details = $state(false);
</script>

{#if rows.length}
	<section class="summary" aria-label="Score distribution">
		<header>
			<div>
				<h3>Score distribution</h3>
				<p>{description}</p>
			</div>
			<button
				type="button"
				aria-expanded={details}
				onclick={() => (details = !details)}
				>{details ? 'Hide details' : 'Statistics'}
				<span class:expanded={details}
					><Glyph name="chevron_right" size={16} /></span
				></button
			>
		</header>
		<div class="legend">
			<span><i class="median"></i>Median</span><span
				><i class="mean"></i>Average</span
			><span><i class="range"></i>Range</span>
		</div>
		<div class="ranges">
			{#each rows as row (row.label)}
				<div class="range-row">
					<div class="label">
						<strong>{row.label}</strong><small>{row.stats.count} samples</small>
					</div>
					<div
						class="scale"
						role="img"
						aria-label={row.label +
							': minimum ' +
							format.format(row.stats.min) +
							', median ' +
							format.format(row.stats.median) +
							', average ' +
							format.format(row.stats.average) +
							', maximum ' +
							format.format(row.stats.max)}
					>
						<div class="axis" style:left={pos(0) + '%'}></div>
						<div
							class="range-line"
							style:left={pos(row.stats.min) + '%'}
							style:width={Math.max(
								0,
								pos(row.stats.max) - pos(row.stats.min),
							) + '%'}
						></div>
						<div
							class="median-mark"
							style:left={pos(row.stats.median) + '%'}
						></div>
						<div
							class="mean-mark"
							style:left={pos(row.stats.average) + '%'}
						></div>
					</div>
					<strong class="median-number"
						>{format.format(row.stats.median)}</strong
					>
				</div>
			{/each}
		</div>
		{#if details}<div class="table-wrap">
				<table>
					<thead
						><tr
							><th scope="col">Metric</th><th scope="col">Samples</th><th
								scope="col">Average</th
							><th scope="col">Median</th><th scope="col">Min</th><th
								scope="col">Max</th
							><th scope="col" title="Population standard deviation"
								>Std. dev.</th
							></tr
						></thead
					><tbody
						>{#each rows as row (row.label)}<tr
								><th scope="row">{row.label}</th><td>{row.stats.count}</td><td
									>{format.format(row.stats.average)}</td
								><td>{format.format(row.stats.median)}</td><td
									>{format.format(row.stats.min)}</td
								><td>{format.format(row.stats.max)}</td><td
									>{format.format(row.stats.deviation)}</td
								></tr
							>{/each}</tbody
					>
				</table>
			</div>{/if}
	</section>
{/if}

<style>
	.summary {
		background: var(--mg-surface, #262626);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 9px;
		padding: 14px 16px;
		min-width: 0;
	}
	header {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 10px;
	}
	h3 {
		font:
			500 16px/22px Roboto,
			sans-serif;
		margin: 0;
	}
	p {
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		font-size: 12px;
		margin: 3px 0 0;
	}
	button {
		border: 0;
		background: none;
		color: var(--mg-primary, #b59aff);
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 2px 0;
		font: inherit;
		font-size: 12px;
		white-space: nowrap;
		cursor: pointer;
	}
	button span {
		display: flex;
		transition: transform 120ms;
	}
	button span.expanded {
		transform: rotate(90deg);
	}
	.legend {
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
		margin: 12px 0 4px;
		font-size: 11px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
	.legend span {
		display: flex;
		align-items: center;
		gap: 5px;
	}
	.legend i {
		display: inline-block;
	}
	.median {
		width: 3px;
		height: 10px;
		background: var(--mg-primary, #b59aff);
		border-radius: 2px;
	}
	.mean {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #e8e8e8;
	}
	.range {
		width: 12px;
		height: 5px;
		background: #8875ad;
		border-radius: 2px;
	}
	.range-row {
		display: grid;
		grid-template-columns: 100px minmax(0, 1fr) 48px;
		align-items: center;
		gap: 14px;
		padding: 7px 0;
		border-top: 1px solid var(--mg-line-subtle, #424242);
	}
	.label {
		display: grid;
		gap: 3px;
	}
	.label strong {
		font-size: 13px;
		line-height: 17px;
		font-weight: 500;
	}
	.label small {
		font-size: 11px;
		line-height: 15px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
	.scale {
		position: relative;
		height: 14px;
		margin-inline: 5px;
		border-radius: 4px;
		background: #ffffff08;
	}
	.axis {
		position: absolute;
		height: 22px;
		top: -4px;
		width: 1px;
		background: #ffffff33;
	}
	.range-line {
		position: absolute;
		height: 6px;
		min-width: 2px;
		top: 4px;
		border-radius: 3px;
		background: #8875ad;
	}
	.median-mark {
		position: absolute;
		width: 3px;
		height: 16px;
		top: -1px;
		transform: translateX(-50%);
		background: var(--mg-primary, #b59aff);
		border-radius: 2px;
	}
	.mean-mark {
		position: absolute;
		width: 7px;
		height: 7px;
		top: 3.5px;
		transform: translateX(-50%);
		border-radius: 50%;
		background: #efefef;
		border: 1px solid #262626;
	}
	.median-number {
		text-align: right;
		font-size: 14px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.table-wrap {
		overflow-x: auto;
		margin-top: 10px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 7px;
		text-align: right;
		white-space: nowrap;
	}
	th:first-child {
		text-align: left;
		padding-left: 0;
	}
	thead th {
		font-weight: 400;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
	tbody th {
		font-weight: 500;
	}
	tbody tr {
		border-top: 1px solid var(--mg-line-subtle, #424242);
	}
	@media (max-width: 500px) {
		.range-row {
			grid-template-columns: 80px minmax(0, 1fr) 38px;
			gap: 8px;
		}
	}
</style>
