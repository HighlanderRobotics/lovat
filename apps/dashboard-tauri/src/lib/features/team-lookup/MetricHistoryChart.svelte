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
	function points(item: (typeof series)[number]) {
		return item.data.array
			.flatMap((point) =>
				point.dataPoint === null
					? []
					: [
							`${30 + (matches.indexOf(point.match.toMediumKey()) * 235) / Math.max(1, matches.length - 1)},${220 - (point.dataPoint / maximum) * 180}`,
						],
			)
			.join(' ');
	}
</script>

{#if matches.length}
	<figure>
		<figcaption>Match Scores</figcaption>
		<svg
			viewBox="0 0 310 255"
			role="img"
			aria-label="Scouted total, autonomous and teleop scores by match"
		>
			{#each [1, 0.75, 0.5, 0.25, 0] as part}<text x="0" y={224 - part * 180}
					>{(maximum * part).toFixed(1)}</text
				>{/each}
			{#each series as item, index}<polyline
					points={points(item)}
					fill="none"
					stroke={item.color}
					stroke-width="2"
					stroke-dasharray={index ? '5 3' : undefined}
				/><text x="274" y={45 + index * 30} fill={item.color}>{item.label}</text
				>{/each}
			{#each matches as match, index}{#if index === 0 || index === matches.length - 1 || index % 2 === 0}<text
						x={30 + (index * 235) / Math.max(1, matches.length - 1)}
						y="245"
						text-anchor="middle">{match.split('_').at(-1)?.toUpperCase()}</text
					>{/if}{/each}
		</svg>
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
	text {
		fill: #b8b8b8;
		font:
			400 10px Roboto,
			sans-serif;
	}
</style>
