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
		grid-template-columns: minmax(0, 1fr) minmax(300px, min(36%, 460px));
		gap: 16px;
		align-items: start;
	}
	.primary,
	aside {
		display: grid;
		min-width: 0;
		gap: 12px;
	}
	.primary > :global(.performance-card) {
		display: contents;
	}
	@media (max-width: 1040px) {
		.overview-layout {
			grid-template-columns: minmax(0, 1fr) minmax(230px, 32%);
			gap: 12px;
		}
	}
	@media (max-width: 1080px) {
		.overview-layout {
			grid-template-columns: 1fr;
		}
	}
</style>
