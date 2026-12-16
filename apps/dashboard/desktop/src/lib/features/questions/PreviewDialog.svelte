<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Button, Dialog } from '@highlanderrobotics/magnolia-svelte/v2';

	let {
		title,
		children,
		onclose,
	}: { title: string; children: Snippet; onclose: () => void } = $props();
</script>

<Dialog open {title} {onclose} initialFocus=".question-preview-scroll">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (The named region is keyboard-scrollable.) -->
	<div
		class="question-preview-scroll"
		role="region"
		aria-label="Preview content"
		tabindex="0"
	>
		{@render children()}
	</div>
	{#snippet actions(close)}
		<Button variant="secondary" onclick={close}>Close preview</Button>
	{/snippet}
</Dialog>

<style>
	/* Keep the title and close action outside the scroll area, even on short viewports. */
	:global(
		.design-viewport:not(.reference-mode)
			dialog.mg2-dialog:has(.question-preview-scroll)
	) {
		position: fixed;
		inset: 0;
		inset-block-end: var(--keyboard-inset, 0px);
		width: min(520px, calc(100vw - 24px));
		max-height: calc(100dvh - var(--keyboard-inset, 0px) - 24px);
		margin: auto;
		padding: clamp(14px, 4vw, 24px);
		transform: none;
		overflow: hidden;
	}
	:global(
		dialog.mg2-dialog:has(.question-preview-scroll)
			> :is(h2, .mg2-dialog-actions)
	) {
		flex-shrink: 0;
	}
	.question-preview-scroll {
		min-width: 0;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: contain;
		scroll-padding-block: 6px;
		padding: 2px 4px 4px 2px;
	}
	.question-preview-scroll:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
		border-radius: 6px;
	}
</style>
