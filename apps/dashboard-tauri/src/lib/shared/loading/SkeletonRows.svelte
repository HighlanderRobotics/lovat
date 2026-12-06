<script lang="ts">
	let {
		label = 'Loading',
		count = 3,
		height = 46,
	}: { label?: string; count?: number; height?: number } = $props();
</script>

<div
	class="placeholder-rows"
	role="status"
	aria-label={label}
	aria-busy="true"
	style:--row-height={height + 'px'}
>
	{#each Array.from({ length: count }, (_, index) => index) as row (row)}
		<div class="skeleton"></div>
	{/each}
</div>

<style>
	.placeholder-rows {
		display: grid;
		gap: 8px;
		margin-block: 8px;
	}
	.skeleton {
		height: var(--row-height);
		border-radius: 8px;
	}
</style>
