<script lang="ts">
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import MagnifierLoader from './MagnifierLoader.svelte';
	let {
		splash = false,
		label = 'Loading page',
		error,
		onretry,
		oncancel,
	}: {
		splash?: boolean;
		label?: string;
		error?: string;
		onretry?: () => void;
		oncancel?: () => void;
	} = $props();
</script>

<div
	class="design-loading-layer"
	class:splash
	role={error ? 'alert' : 'status'}
	aria-label={error
		? 'Page could not be loaded'
		: splash
			? 'Starting Lovat Dashboard'
			: label}
	aria-busy={!error}
>
	{#if error}
		<div class="design-load-error">
			<h2>Couldn’t load this page</h2>
			<p>{error}</p>
			<Button onclick={onretry}>Try again</Button>{#if oncancel}<Button
					variant="tertiary"
					onclick={oncancel}>Stay here</Button
				>{/if}
		</div>
	{:else if splash}
		<img
			class="design-splash-art"
			src="/collection-splash.png"
			width="200"
			height="109"
			alt=""
		/>
	{:else}
		<MagnifierLoader />
	{/if}
</div>

<style>
	.design-loading-layer {
		position: fixed;
		inset: 0;
		z-index: 100;
		background: #1f1f1f;
		color: #e6e6e6;
		overflow: hidden;
		display: flex;
		align-items: center;
		justify-content: center;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.design-splash-art {
		display: block;
		width: 200px;
		max-width: 70%;
		height: auto;
		object-fit: contain;
	}
	.design-load-error {
		max-width: 360px;
		padding: 26px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.design-load-error h2 {
		font:
			500 20px/28px Roboto,
			sans-serif;
	}
	.design-load-error p {
		margin: 0;
	}
</style>
