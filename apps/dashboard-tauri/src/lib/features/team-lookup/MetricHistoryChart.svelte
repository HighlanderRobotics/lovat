<script lang="ts">
	import type { MetricDetails } from '#lib/api/endpoints.ts';
	let {
		series,
	}: { series: { label: string; color: string; data: MetricDetails }[] } =
		$props();
	const matches = $derived([
		...new Set(
			series.flatMap((item) =>
				item.data.array.map((point) => point.match.toMediumKey()),
			),
		),
	]);
	const maximum = $derived(
		Math.max(
			1,
			...series.flatMap((item) =>
				item.data.array.flatMap((point) =>
					typeof point.dataPoint === 'number' ? [point.dataPoint] : [],
				),
			),
		),
	);
	const yFor = (value: number) => 220 - (value / maximum) * 180;
	const xFor = (index: number) =>
		38 + (index * 227) / Math.max(1, matches.length - 1);
	const traces = $derived(
		series.map((item) => ({
			...item,
			points: item.data.array.flatMap((point) =>
				typeof point.dataPoint === 'number'
					? [
							{
								x: xFor(matches.indexOf(point.match.toMediumKey())),
								y: yFor(point.dataPoint),
							},
						]
					: [],
			),
		})),
	);
</script>

{#if matches.length}
	<figure>
		<figcaption>Match Scores</figcaption>
		<svg
			viewBox="0 0 310 255"
			role="img"
			aria-label="Scouted total, autonomous and teleop scores by match"
		>
			{#each [1, 0.75, 0.5, 0.25, 0] as part}
				{@const y = yFor(maximum * part)}
				<path d={`M38 ${y}H265`} stroke="#424242" />
				<text x="33" {y} text-anchor="end" dominant-baseline="middle"
					>{(maximum * part).toFixed(1)}</text
				>
			{/each}
			{#each traces as item, index (item.label)}
				<polyline
					points={item.points.map(({ x, y }) => `${x},${y}`).join(' ')}
					fill="none"
					stroke={item.color}
					stroke-width="2"
					stroke-dasharray={index ? '5 3' : undefined}
				/>
				{#if item.points.length === 1}<circle
						cx={item.points[0].x}
						cy={item.points[0].y}
						r="3"
						fill={item.color}
					/>{/if}
			{/each}
			{#each matches as match, index}{#if index === 0 || index === matches.length - 1 || index % 2 === 0}<text
						x={xFor(index)}
						y="245"
						text-anchor="middle">{match.split('_').at(-1)?.toUpperCase()}</text
					>{/if}{/each}
		</svg>
		<div class="legend">
			{#each traces.filter((item) => item.points.length) as item (item.label)}
				<span style:--series-color={item.color}>{item.label}</span>
			{/each}
		</div>
	</figure>
{/if}

<style>
	figure {
		margin: 10px 0;
		padding: 10px;
		border: 1px solid #424242;
		border-radius: 7px;
		background: #262626;
	}
	figcaption {
		font:
			500 14px/20px Roboto,
			sans-serif;
	}
	svg {
		display: block;
		width: 100%;
	}
	.legend {
		display: flex;
		gap: 14px;
		font-size: 12px;
	}
	.legend span::before {
		content: '';
		display: inline-block;
		margin-inline-end: 5px;
		width: 12px;
		border-top: 2px solid var(--series-color);
		vertical-align: middle;
	}
	text {
		fill: #b8b8b8;
		font:
			400 10px Roboto,
			sans-serif;
	}
</style>
