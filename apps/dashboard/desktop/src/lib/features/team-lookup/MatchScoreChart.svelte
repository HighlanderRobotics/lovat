<script lang="ts">
	import type { Report } from '#lib/features/team-lookup/model.ts';
	import ChartScrubber from './ChartScrubber.svelte';

	const fields = [
		{ key: 'scoreFor', label: 'Alliance', color: '#b59aff' },
		{ key: 'scoreAgainst', label: 'Opponent', color: '#79d2d5' },
	] as const;
	let { reports, wide = false }: { reports: Report[]; wide?: boolean } =
		$props();
	let plotWidth = $state(700);
	const width = $derived(wide ? Math.max(280, plotWidth) : 310);
	const left = $derived(wide ? 42 : 30);
	const right = $derived(width - 15);
	const bottom = $derived(wide ? 186 : 176);
	const height = $derived(wide ? 214 : 200);
	const played = $derived(reports.filter((report) => report.officialMatch));
	const readings = $derived(
		played.map((report) => ({
			label: report.match ?? 'Qualification match',
			readings: fields.map(({ key, label, color }) => {
				const value = report.metrics?.[key];
				return {
					label,
					color,
					value:
						typeof value === 'number' && Number.isFinite(value) ? value : null,
				};
			}),
		})),
	);
	const top = $derived(
		Math.max(
			1,
			...readings.flatMap((point) =>
				point.readings.flatMap((reading) =>
					reading.value === null ? [] : [reading.value],
				),
			),
		),
	);
	const xFor = (index: number) =>
		left + (index * (right - left)) / Math.max(1, played.length - 1);
	const yFor = (value: number) => bottom - (value / top) * (bottom - 23);
	function points(series: number) {
		return readings
			.flatMap((point, index) => {
				const value = point.readings[series].value;
				return value === null ? [] : [`${xFor(index)},${yFor(value)}`];
			})
			.join(' ');
	}
</script>

{#if played.length}
	<figure class:wide>
		<figcaption>
			Qualification scores{#if wide}<small
					>Alliance and opponent · official match results</small
				>{/if}
		</figcaption>
		<div class="plot" bind:clientWidth={plotWidth}>
			<ChartScrubber
				label="Qualification scores by match"
				points={readings}
				start={left / width}
				end={right / width}
			>
				{#snippet children(active)}
					<svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
						{#each [1, 0.75, 0.5, 0.25, 0] as step}
							{@const y = yFor(top * step)}
							<path d={`M${left} ${y}H${right}`} stroke="#424242" />
							<text
								x={left - 4}
								{y}
								text-anchor="end"
								dominant-baseline="middle">{Math.round(top * step)}</text
							>
						{/each}
						<line
							x1={xFor(active)}
							x2={xFor(active)}
							y1="20"
							y2={bottom}
							stroke="#8b8398"
							stroke-dasharray="3 3"
						/>
						{#each fields as field, series (field.key)}
							{@const value = readings[active]?.readings[series].value}
							<polyline
								points={points(series)}
								fill="none"
								stroke={field.color}
								stroke-width="2"
							/>
							{#if value != null}<circle
									cx={xFor(active)}
									cy={yFor(value)}
									r="4"
									fill={field.color}
									stroke="#262626"
									stroke-width="1.25"
								/>{/if}
						{/each}
						{#each played as report, index (report.id)}
							{#if index === 0 || index === played.length - 1 || (wide && index % Math.max(1, Math.ceil(played.length / 10)) === 0)}
								<text
									x={xFor(index)}
									y={height - 8}
									text-anchor={index === 0
										? 'start'
										: index === played.length - 1
											? 'end'
											: 'middle'}
									>{report.match?.replace('Qualification ', 'Q')}</text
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
		margin: 0;
		padding: 12px;
		border: 1px solid #424242;
		background: #262626;
		border-radius: 8px;
	}
	figure.wide {
		padding: 12px 14px;
	}
	.wide figcaption {
		font-size: 16px;
		line-height: 22px;
		margin-bottom: 10px;
	}
	figcaption small {
		display: block;
		margin-top: 3px;
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-weight: 400;
	}
	figcaption {
		font-weight: 500;
		margin-bottom: 4px;
	}
	.plot {
		min-width: 0;
	}
	svg {
		display: block;
		width: 100%;
	}
	text {
		fill: #b7b7b7;
		font:
			11px Roboto,
			sans-serif;
	}
</style>
