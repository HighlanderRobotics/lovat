<script lang="ts">
	import { Toast } from '@highlanderrobotics/magnolia-svelte/v2';
	let { message }: { message: string } = $props();
	let open = $state(true);
</script>

{#if open}
	<div class="dashboard-success" data-toast>
		<Toast bind:open {message} tone="success" duration={1500} />
	</div>
{/if}

<style>
	.dashboard-success {
		position: absolute;
		inset: auto 16px 64px;
		z-index: 60;
		pointer-events: none;
		animation: notice-fade 200ms ease-in 1300ms forwards;
	}
	@media (prefers-reduced-motion: reduce) {
		.dashboard-success {
			animation: none;
		}
	}
</style>
