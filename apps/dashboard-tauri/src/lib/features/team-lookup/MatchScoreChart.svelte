<script lang="ts">
	import type { Report } from '#lib/features/team-lookup/model.ts';

	let { reports }: { reports: Report[] } = $props();
	const played = $derived(reports.filter((report) => report.officialMatch));
	const top = $derived(
		Math.max(
			1,
			...played.flatMap(({ metrics }) => [
				metrics?.scoreFor ?? 0,
				metrics?.scoreAgainst ?? 0,
			]),
		),
	);
	function points(key: string) {
		return played
			.map(
				({ metrics }, index) =>
					`${30 + (index * 265) / Math.max(1, played.length - 1)},${176 - ((metrics?.[key] ?? 0) / top) * 153}`,
			)
			.join(' ');
	}
</script>

{#if played.length}
	<figure>
		<figcaption>Qualification scores</figcaption>
		<svg
			viewBox="0 0 310 200"
			role="img"
			aria-label="Alliance and opponent final scores by qualification match"
		>
			{#each [1, 0.75, 0.5, 0.25, 0] as step}
				{@const y = 176 - step * 153}
				<path d={`M30 ${y}H298`} stroke="#424242" />
				<text x="26" {y} text-anchor="end" dominant-baseline="middle"
					>{Math.round(top * step)}</text
				>
			{/each}
			<polyline
				points={points('scoreFor')}
				fill="none"
				stroke="#b59aff"
				stroke-width="2"
			/>
			<polyline
				points={points('scoreAgainst')}
				fill="none"
				stroke="#79d2d5"
				stroke-width="2"
			/>
			<text x="30" y="192"
				>{played[0].match?.replace('Qualification ', 'Q')}</text
			>
			<text x="295" y="192" text-anchor="end"
				>{played.at(-1)?.match?.replace('Qualification ', 'Q')}</text
			>
		</svg>
		<p><span>Alliance</span><span>Opponent</span></p>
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
	p {
		display: flex;
		gap: 12px;
		font-size: 12px;
		color: #b59aff;
	}
	span + span {
		color: #79d2d5;
	}
</style>
