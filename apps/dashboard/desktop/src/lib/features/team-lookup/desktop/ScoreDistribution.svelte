<script lang="ts">
	import { scoreDistribution } from './score-distribution';
	let {
		series,
		description,
	}: {
		series: { label: string; values: readonly (number | null | undefined)[] }[];
		description: string;
	} = $props();
	const rows = $derived(
		series
			.map((item) => ({ ...item, stats: scoreDistribution(item.values) }))
			.filter((item) => item.stats !== null),
	);
	const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
</script>

{#if rows.length}
	<section class="summary" aria-label="Score distribution">
		<h3>Score distribution</h3>
		<p>{description}</p>
		<div class="table-wrap">
			<table>
				<thead
					><tr
						><th scope="col">Metric</th><th scope="col">Samples</th><th
							scope="col">Average</th
						><th scope="col">Median</th><th scope="col">Min</th><th scope="col"
							>Max</th
						><th scope="col" title="Population standard deviation">Std. dev.</th
						></tr
					></thead
				>
				<tbody
					>{#each rows as row (row.label)}
						{#if row.stats}<tr
								><th scope="row">{row.label}</th><td>{row.stats.count}</td><td
									>{format.format(row.stats.average)}</td
								><td>{format.format(row.stats.median)}</td><td
									>{format.format(row.stats.min)}</td
								><td>{format.format(row.stats.max)}</td><td
									>{format.format(row.stats.deviation)}</td
								></tr
							>{/if}
					{/each}</tbody
				>
			</table>
		</div>
	</section>
{/if}

<style>
	.summary {
		background: var(--mg-surface, #262626);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		padding: 12px 14px;
		min-width: 0;
	}
	h3 {
		font-size: 16px;
		line-height: 22px;
		font-weight: 500;
		margin: 0;
	}
	p {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
		margin: 3px 0 9px;
	}
	.table-wrap {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 7px 6px;
		text-align: right;
		white-space: nowrap;
	}
	th:first-child {
		text-align: left;
		padding-left: 0;
	}
	thead th {
		font-size: 12px;
		font-weight: 400;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	tbody th {
		font-weight: 500;
	}
	tbody tr {
		border-top: 1px solid var(--mg-line-subtle, #424242);
	}
</style>
