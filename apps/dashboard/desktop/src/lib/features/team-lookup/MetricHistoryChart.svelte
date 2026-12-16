<script lang="ts">
	import type { MetricDetails } from '#lib/api/endpoints.ts';
	import ChartScrubber from './ChartScrubber.svelte';

	let {
		series,
	}: { series: { label: string; color: string; data: MetricDetails }[] } =
		$props();
	const samples = $derived(
		series
			.map((item) => ({
				...item,
				values: new Map(
					item.data.array.flatMap((point) =>
						typeof point.dataPoint === 'number' &&
						Number.isFinite(point.dataPoint)
							? [
									[
										point.match.toMediumKey(),
										{ match: point.match, value: point.dataPoint },
									] as const,
								]
							: [],
					),
				),
			}))
			.filter((item) => item.values.size),
	);
	const matches = $derived(
		[
			...new Map(
				series.flatMap(({ data }) =>
					data.array.map(({ match }) => [match.toMediumKey(), match] as const),
				),
			).values(),
		].filter((match) =>
			samples.some(({ values }) => values.has(match.toMediumKey())),
		),
	);
	const eventCount = $derived(
		new Set(matches.map((match) => match.tournamentKey)).size,
	);
	const readings = $derived(
		matches.map((match) => ({
			label: match.getLocalizedDescription({
				includeTournament: eventCount > 1,
			}),
			readings: samples.map(({ label, color, values }) => ({
				label,
				color,
				value: values.get(match.toMediumKey())?.value ?? null,
			})),
		})),
	);
	const maximum = $derived(
		Math.max(
			1,
			...samples.flatMap((item) =>
				[...item.values.values()].map(({ value }) => value),
			),
		),
	);
	const yFor = (value: number) => 220 - (value / maximum) * 180;
	const xFor = (index: number) =>
		38 + (index * 227) / Math.max(1, matches.length - 1);
	const traces = $derived(
		samples.map((item) => ({
			...item,
			points: matches.flatMap((match, index) => {
				const value = item.values.get(match.toMediumKey())?.value;
				return value === undefined ? [] : [{ x: xFor(index), y: yFor(value) }];
			}),
		})),
	);
</script>

{#if matches.length}
	<figure>
		<figcaption>Match Scores</figcaption>
		<ChartScrubber
			label="Scouted scores by match"
			points={readings}
			start={38 / 310}
			end={265 / 310}
		>
			{#snippet children(active)}
				<svg viewBox="0 0 310 255" aria-hidden="true">
					{#each [1, 0.75, 0.5, 0.25, 0] as part}
						{@const y = yFor(maximum * part)}
						<path d={`M38 ${y}H265`} stroke="#424242" />
						<text x="33" {y} text-anchor="end" dominant-baseline="middle"
							>{(maximum * part).toFixed(1)}</text
						>
					{/each}
					<line
						x1={xFor(active)}
						x2={xFor(active)}
						y1="38"
						y2="220"
						stroke="#8b8398"
						stroke-dasharray="3 3"
					/>
					{#each traces as item, index (item.label)}
						{@const value = readings[active]?.readings[index].value}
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
						{#if value != null}<circle
								cx={xFor(active)}
								cy={yFor(value)}
								r="4"
								fill={item.color}
								stroke="#262626"
								stroke-width="1.25"
							/>{/if}
					{/each}
					{#each matches as match, index (match.toMediumKey())}
						{#if index === 0 || index === matches.length - 1 || index % 2 === 0}
							<text x={xFor(index)} y="245" text-anchor="middle"
								>{match.getShortLocalizedDescription()}</text
							>
						{/if}
					{/each}
				</svg>
			{/snippet}
		</ChartScrubber>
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
