<script lang="ts">
	import { sparkline } from './sparkline';
	let { values }: { values: readonly (number | null | undefined)[] } = $props();
	const plot = $derived(sparkline(values));
</script>

{#if plot.count}
	<svg
		viewBox="0 0 100 26"
		role="img"
		aria-label={plot.count === 1
			? '1 observation: ' + plot.min
			: plot.count + ' observations; range ' + plot.min + ' to ' + plot.max}
	>
		<title>Trend across available observations</title>
		{#each plot.lines as path}<path
				d={path}
				stroke="currentColor"
				fill="none"
				stroke-width="1.7"
				stroke-linecap="round"
			/>{/each}
		{#each plot.dots as point}<circle
				cx={point.x}
				cy={point.y}
				r="2.4"
				fill="currentColor"
			/>{/each}
	</svg>
{:else}<span aria-label="No observations">—</span>{/if}

<style>
	svg {
		display: inline-block;
		width: 76px;
		max-width: 40%;
		height: 25px;
		flex-shrink: 0;
		color: var(--mg-primary, #b59aff);
		vertical-align: middle;
	}
	span {
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
</style>
