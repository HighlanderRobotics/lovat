<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card, IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	let {
		title,
		section,
		panelTitle,
		sideTitle,
		back,
		actions,
		children,
		aside,
		footer,
	}: {
		title: string;
		section?: string;
		panelTitle: string;
		sideTitle?: string;
		back: () => void;
		actions: Snippet;
		children: Snippet;
		aside?: Snippet;
		footer: Snippet;
	} = $props();
</script>

<section class="desktop-account-page">
	<header>
		<div>
			{#if section}<p>{section}</p>{/if}
			<h1>{title}</h1>
		</div>
		<div class="controls">
			<IconButton label="Back" variant="tertiary" onclick={back}>
				{#snippet icon()}<img
						src="/design-assets/match-schedule/back.svg"
						alt=""
						width="20"
						height="20"
					/>{/snippet}
			</IconButton>
			{@render actions()}
		</div>
	</header>
	<div class="body" data-layout-role="body">
		<div class="panels" class:split={!!aside}>
			<Card title={panelTitle}>
				{@render children()}
				<div class="footer">{@render footer()}</div>
			</Card>
			{#if aside}<Card title={sideTitle}>{@render aside()}</Card>{/if}
		</div>
	</div>
</section>

<style>
	.desktop-account-page {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		background: var(--mg-background, #171717);
		color: var(--mg-fg-primary, #e6e6e6);
		--page-gutter: clamp(20px, 2.5vw, 32px);
	}
	header {
		display: flex;
		align-items: center;
		gap: 16px;
		justify-content: space-between;
		padding: 26px var(--page-gutter) 18px;
	}
	header p {
		margin: 0;
		font-size: 13px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	h1 {
		margin: 0;
		font:
			500 var(--mg-text-title-lg, 28px) / var(--mg-text-title-lg-lh, 36px)
				Roboto,
			sans-serif;
	}
	.controls,
	.footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
	}
	.footer:not(:empty) {
		margin-top: 12px;
	}
	.body {
		overflow: auto;
		min-height: 0;
		padding: 0 var(--page-gutter) 32px;
	}
	.panels {
		display: grid;
		align-items: start;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
	}
	.split {
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
	}
	.panels > :global(.mg2-card) {
		min-width: 0;
		background: var(--mg-surface, #252525);
	}
</style>
