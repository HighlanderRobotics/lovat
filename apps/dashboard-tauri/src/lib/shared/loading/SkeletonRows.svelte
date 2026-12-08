<script lang="ts">
	import { Skeleton } from '@highlanderrobotics/magnolia-svelte/v2';
	let {
		label = 'Loading',
		count = 3,
		height = 46,
	}: { label?: string; count?: number; height?: number } = $props();
</script>

<div class="placeholder-rows" role="status" aria-label={label} aria-busy="true">
	{#each Array.from({ length: count }, (_, index) => index) as row (row)}
		<div class="skeleton-row"><Skeleton shape="block" {height} /></div>
	{/each}
</div>

<style>
	.placeholder-rows {
		display: grid;
		gap: 8px;
		margin-block: 8px;
	}
	.skeleton-row {
		display: flex;
	}
	.skeleton-row :global(.mg2-loading-skeleton) {
		width: 100%;
	}
</style>
