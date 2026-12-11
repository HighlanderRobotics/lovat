<script lang="ts">
	import { IconButton } from '@highlanderrobotics/magnolia-svelte/v2';

	let {
		label,
		refreshing,
		onclick,
	}: {
		label: string;
		refreshing: boolean;
		onclick: () => void;
	} = $props();
</script>

<IconButton variant="tertiary" {label} disabled={refreshing} {onclick}>
	{#snippet icon()}
		<img
			class:spinning={refreshing}
			src="/design-assets/match-schedule/refresh.svg"
			width="24"
			height="24"
			alt=""
		/>
	{/snippet}
</IconButton>

<style>
	.spinning {
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(-360deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.spinning {
			animation: none;
			opacity: 0.5;
		}
	}
</style>
