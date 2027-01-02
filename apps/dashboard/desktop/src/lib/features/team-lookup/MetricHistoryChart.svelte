<script lang="ts">
	import type { MetricDetails } from '#lib/api/endpoints.ts';
	import ChartScrubber from './ChartScrubber.svelte';

	let {
		series,
		wide = false,
	}: {
		series: { label: string; color: string; data: MetricDetails }[];
		wide?: boolean;
	} = $props();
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
	let plotWidth = $state(700);
	const width = $derived(wide ? Math.max(280, plotWidth) : 310);
	const left = $derived(wide ? 48 : 38);
	const right = $derived(wide ? width - 18 : 265);
	const bottom = $derived(wide ? 186 : 220);
	const height = $derived(wide ? 214 : 255);
	const yFor = (value: number) => bottom - (value / maximum) * (bottom - 40);
	const xFor = (index: number) =>
		left + (index * (right - left)) / Math.max(1, matches.length - 1);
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
	<figure class:wide>
		<figcaption>{wide ? 'Scouted match scores' : 'Match Scores'}</figcaption>
		<div class="plot" bind:clientWidth={plotWidth}>
			<ChartScrubber
				label="Scouted scores by match"
				points={readings}
				start={left / width}
				end={right / width}
			>
				{#snippet children(active)}
					<svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
						{#each [1, 0.75, 0.5, 0.25, 0] as part}
							{@const y = yFor(maximum * part)}
							<path d={`M${left} ${y}H${right}`} stroke="#424242" />
							<text
								x={left - 5}
								{y}
								text-anchor="end"
								dominant-baseline="middle">{(maximum * part).toFixed(1)}</text
							>
						{/each}
						<line
							x1={xFor(active)}
							x2={xFor(active)}
							y1="38"
							y2={bottom}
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
								<text x={xFor(index)} y={height - 10} text-anchor="middle"
									>{match.getShortLocalizedDescription()}</text
								>
							{/if}
						{/each}
					</svg>
				{/snippet}
			</ChartScrubber>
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
	figure.wide {
		padding: 12px 14px;
		margin: 0;
	}
	.wide figcaption {
		font-size: 16px;
		line-height: 22px;
		margin-bottom: 10px;
	}
	figcaption {
		font:
			500 14px/20px Roboto,
			sans-serif;
	}
	.plot {
		min-width: 0;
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
