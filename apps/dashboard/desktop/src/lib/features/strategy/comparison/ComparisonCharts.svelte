<script lang="ts">
	import {
		LineChart,
		Scatter,
		Select,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import {
		columns,
		scatterPoints,
		trendSeries,
		type ComparisonRow,
	} from './model.ts';
	let {
		rows,
		selected,
		available,
	}: { rows: ComparisonRow[]; selected: number[]; available: string[] } =
		$props();
	let x = $state('allianceScore'),
		y = $state('winRate');
	let metric = $state<'score' | 'opponent' | 'auto'>('score');
	const axes = $derived(
		columns
			.filter(
				(c) =>
					available.includes(c.id) && !['rank', 'rp', 'played'].includes(c.id),
			)
			.map((c) => ({ value: c.id, label: c.label })),
	);
	const xAxis = $derived(axes.find((a) => a.value === x) ?? axes[0]);
	const yAxis = $derived(axes.find((a) => a.value === y) ?? axes[1] ?? axes[0]);
	const points = $derived(
		xAxis && yAxis
			? scatterPoints(rows, xAxis.value, yAxis.value, selected)
			: [],
	);
	const trend = $derived(trendSeries(rows, selected, metric));
	const hasTrend = $derived(
		trend.series.some((s) => s.values.some((v) => v !== null)),
	);
	const trendOptions = [
		{ value: 'score', label: 'Alliance score' },
		{ value: 'opponent', label: 'Opponent score' },
		{ value: 'auto', label: 'Alliance auto' },
	];
	const fixed = (n: number) => n.toFixed(1);
</script>

<div class="charts">
	<section class="chart-card">
		<h2>Metric scatter</h2>
		<div class="axis">
			<Select
				label="Horizontal axis"
				items={axes}
				bind:value={
					() => xAxis?.value ?? '',
					(v) => {
						if (v) x = v;
					}
				}
			/>
			<Select
				label="Vertical axis"
				items={axes}
				bind:value={
					() => yAxis?.value ?? '',
					(v) => {
						if (v) y = v;
					}
				}
			/>
		</div>
		<p>{points.length} teams with both values · compared teams highlighted</p>
		{#if points.length && xAxis && yAxis}
			<Scatter
				label="Team metric scatter"
				{points}
				xLabel={xAxis.label}
				yLabel={yAxis.label}
				formatX={fixed}
				formatY={fixed}
			/>
		{:else}<p role="status">No teams have both selected metrics.</p>{/if}
	</section>
	<section class="chart-card">
		<h2>Qualification trends</h2>
		<div class="metric">
			<Select
				label="Trend metric"
				items={trendOptions}
				bind:value={
					() => metric,
					(v) => {
						if (v === 'score' || v === 'opponent' || v === 'auto') metric = v;
					}
				}
			/>
		</div>
		<p>
			Team's own qualification appearance, earliest first. Missing results leave
			gaps.
		</p>
		{#if hasTrend}
			<LineChart
				label="Compared teams' qualification trends"
				labels={trend.labels}
				series={trend.series}
				formatValue={fixed}
			/>
		{:else}<p role="status">
				Select up to five teams with completed qualification scores.
			</p>{/if}
	</section>
</div>

<style>
	.charts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 450px), 1fr));
		gap: 12px;
		margin-top: 16px;
	}
	.chart-card {
		min-width: 0;
		border: 1px solid var(--mg-line-edge, #424242);
		background: var(--mg-surface, #292929);
		border-radius: 8px;
		padding: 12px;
		overflow: auto;
	}
	.chart-card h2 {
		margin: 0 0 10px;
	}
	.axis {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}
	.metric {
		width: min(100%, 240px);
	}
	p {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
		margin: 8px 0;
	}
</style>
