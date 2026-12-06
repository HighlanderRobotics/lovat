<script lang="ts">
	import type { Snippet } from 'svelte';
	let {
		title = 'Nothing here yet',
		body = '',
		action,
	}: {
		title?: string;
		body?: string;
		action?: Snippet;
	} = $props();
</script>

<div class="illustrated-empty-state">
	<img src="/design-assets/7c677.png" width="341" height="125" alt="" />
	<h3>{title}</h3>
	{#if body}<p>{body}</p>{/if}
	{#if action}<div class="action">{@render action()}</div>{/if}
</div>

<style>
	.illustrated-empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 5px;
		padding: 40px 0 0;
		text-align: center;
		width: 100%;
	}
	img {
		display: block;
		width: 341px;
		max-width: 100%;
		height: auto;
		aspect-ratio: 341 / 125;
		object-fit: contain;
	}
	h3 {
		margin: 0;
		font:
			500 28px/36px Roboto,
			sans-serif;
		letter-spacing: -0.28px;
		color: var(--mg-fg-primary, #e6e6e6);
	}
	p {
		margin: 0;
		font:
			400 16px/normal Heebo,
			sans-serif;
		color: var(--mg-fg-primary, #e6e6e6);
	}
	.action {
		margin-top: 12px;
	}
</style>
