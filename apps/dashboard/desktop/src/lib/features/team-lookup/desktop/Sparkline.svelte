<script lang="ts">
	let { values }: { values: readonly (number | null | undefined)[] } = $props();
	const valid = $derived(
		values.filter(
			(value): value is number =>
				typeof value === 'number' && Number.isFinite(value),
		),
	);
	const min = $derived(Math.min(...valid));
	const max = $derived(Math.max(...valid));
	// Split traces across missing observations instead of pretending missing values were recorded.
	const traces = $derived.by(() => {
		const paths: string[] = [];
		let d = '';
		values.forEach((value, index) => {
			if (typeof value !== 'number' || !Number.isFinite(value)) {
				if (d) paths.push(d);
				d = '';
				return;
			}
			const x = 3 + (94 * index) / Math.max(1, values.length - 1);
			const y = max === min ? 13 : 23 - (20 * (value - min)) / (max - min);
			d += (d ? 'L' : 'M') + x + ' ' + y;
		});
		if (d) paths.push(d);
		return paths;
	});
</script>

{#if valid.length > 1}
	<svg
		viewBox="0 0 100 26"
		role="img"
		aria-label={valid.length + ' observations; range ' + min + ' to ' + max}
		><title>Trend across available observations</title>
		{#each traces as path}<path
				d={path}
				stroke="currentColor"
				fill="none"
				stroke-width="1.7"
				stroke-linecap="round"
			/>{/each}
	</svg>
{:else}<span>—</span>{/if}

<style>
	svg {
		display: inline-block;
		width: 92px;
		height: 25px;
		color: var(--mg-primary, #b59aff);
		vertical-align: middle;
	}
	span {
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
</style>
