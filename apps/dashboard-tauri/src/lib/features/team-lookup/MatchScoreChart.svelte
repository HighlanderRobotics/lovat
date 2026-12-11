<script lang="ts">
	import type { Report } from '#lib/features/team-lookup/model.ts';
	import ChartScrubber from './ChartScrubber.svelte';

	const fields = [
		{ key: 'scoreFor', label: 'Alliance', color: '#b59aff' },
		{ key: 'scoreAgainst', label: 'Opponent', color: '#79d2d5' },
	] as const;
	let { reports }: { reports: Report[] } = $props();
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
		30 + (index * 265) / Math.max(1, played.length - 1);
	const yFor = (value: number) => 176 - (value / top) * 153;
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
	<figure>
		<figcaption>Qualification scores</figcaption>
		<ChartScrubber
			label="Qualification scores by match"
			points={readings}
			start={30 / 310}
			end={295 / 310}
		>
			{#snippet children(active)}
				<svg viewBox="0 0 310 200" aria-hidden="true">
					{#each [1, 0.75, 0.5, 0.25, 0] as step}
						{@const y = yFor(top * step)}
						<path d={`M30 ${y}H298`} stroke="#424242" />
						<text x="26" {y} text-anchor="end" dominant-baseline="middle"
							>{Math.round(top * step)}</text
						>
					{/each}
					<line
						x1={xFor(active)}
						x2={xFor(active)}
						y1="20"
						y2="176"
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
					<text x="30" y="192"
						>{played[0].match?.replace('Qualification ', 'Q')}</text
					>
					{#if played.length > 1}
						<text x="295" y="192" text-anchor="end"
							>{played.at(-1)?.match?.replace('Qualification ', 'Q')}</text
						>
					{/if}
				</svg>
			{/snippet}
		</ChartScrubber>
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
	figcaption {
		font-weight: 500;
		margin-bottom: 4px;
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
