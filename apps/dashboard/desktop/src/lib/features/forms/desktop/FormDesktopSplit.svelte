<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card } from '@highlanderrobotics/magnolia-svelte/v2';
	let {
		title,
		sideTitle,
		children,
		side,
	}: {
		title: string;
		sideTitle?: string;
		children: Snippet;
		side?: Snippet;
	} = $props();
</script>

<div class="split" class:paired={!!side}>
	<Card {title} class="form-desktop-card">{@render children()}</Card>
	{#if side}<aside aria-label={sideTitle}>
			<Card title={sideTitle} class="form-desktop-card">{@render side()}</Card>
		</aside>{/if}
</div>

<style>
	.split {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
		gap: 20px;
		container-type: inline-size;
	}
	.split.paired {
		grid-template-columns: minmax(0, 2fr) minmax(200px, 1fr);
	}
	.split :global(.form-desktop-card) {
		min-width: 0;
		padding: 16px;
	}
	aside {
		min-width: 0;
	}
	@media (max-width: 1080px) {
		.split.paired {
			gap: 14px;
			grid-template-columns: minmax(0, 1fr) minmax(180px, 0.52fr);
		}
	}
</style>
