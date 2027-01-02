<script lang="ts">
	import { sparkline } from './sparkline';
	let {
		values,
		label = 'Trend across available observations',
		unavailable = false,
	}: {
		values: readonly (number | null | undefined)[];
		label?: string;
		unavailable?: boolean;
	} = $props();
	const plot = $derived(sparkline(values));
</script>

{#if plot.count}
	<svg
		viewBox="0 0 100 26"
		role="img"
		aria-label={label +
			': ' +
			(plot.count === 1
				? '1 observation: ' + plot.min
				: plot.count + ' observations; range ' + plot.min + ' to ' + plot.max)}
	>
		<title
			>{label}: {plot.count}
			{plot.count === 1 ? 'observation' : 'observations'} · {plot.min?.toFixed(
				2,
			)}–{plot.max?.toFixed(2)}</title
		>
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
{:else}
	<span
		class="no-trend"
		role="img"
		aria-label={unavailable
			? label + ': unavailable'
			: label + ': no observations'}
		title={unavailable ? 'History unavailable' : 'No observations'}
		>{unavailable ? 'Unavailable' : 'No data'}</span
	>
{/if}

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
	.no-trend {
		display: inline-flex;
		width: 76px;
		max-width: 40%;
		min-height: 25px;
		align-items: center;
		justify-content: end;
		flex-shrink: 0;
		text-align: right;
		font-size: 10px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
</style>
