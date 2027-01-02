<script lang="ts">
	import type { Snippet } from 'svelte';
	let { main, side }: { main: Snippet; side: Snippet } = $props();
</script>

<div class="overview-layout">
	<div class="primary">{@render main()}</div>
	<aside aria-label="Team event information">{@render side()}</aside>
</div>

<style>
	.overview-layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(240px, min(28%, 340px));
		gap: 14px;
		align-items: start;
	}
	.primary,
	aside {
		display: grid;
		min-width: 0;
		gap: 12px;
	}
	@media (max-width: 1040px) {
		.overview-layout {
			grid-template-columns: minmax(0, 1fr) minmax(210px, 30%);
			gap: 12px;
		}
	}
	@media (max-width: 820px) {
		.overview-layout {
			grid-template-columns: 1fr;
		}
	}
</style>
