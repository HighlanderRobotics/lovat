<script lang="ts">
	import type { Snippet } from 'svelte';
	import { IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	let {
		title,
		large = false,
		back,
		actions,
		children,
		footer,
		wash = false,
		library = false,
		docked = false,
		contentInset = 0,
		fullscreen = false,
		profileHeader = false,
		centeredActions = false,
		titleRowActions = false,
		inlineLargeTitle = false,
		titleIcon,
		titleText,
	}: {
		title: string;
		large?: boolean;
		back?: () => void;
		actions?: Snippet;
		children: Snippet;
		footer?: Snippet;
		wash?: boolean;
		library?: boolean;
		docked?: boolean;
		contentInset?: number;
		fullscreen?: boolean;
		profileHeader?: boolean;
		centeredActions?: boolean;
		titleRowActions?: boolean;
		inlineLargeTitle?: boolean;
		titleIcon?: Snippet;
		titleText?: Snippet<[string]>;
	} = $props();
</script>

<section
	class="workspace-page"
	class:wash
	class:library
	class:docked
	class:fullscreen
	class:profileHeader
	class:centeredActions
	class:titleRowActions
	class:inlineLargeTitle
	style:--content-inset={`${contentInset}px`}
>
	<header class:large>
		<div class="bar">
			{#if back}<IconButton label="Back" variant="tertiary" onclick={back}
					>{#snippet icon()}<img
							src="/design-assets/0ccbb.svg"
							alt=""
							width="20"
							height="20"
						/>{/snippet}</IconButton
				>{:else}<span class="spacer"
				></span>{/if}{#if !large || inlineLargeTitle}<h1
					aria-label={titleText ? title : undefined}
				>
					{#if titleIcon}{@render titleIcon()}{/if}{#if titleText}{@render titleText(
							title,
						)}{:else}{title}{/if}
				</h1>{:else}<span class="spacer grow"></span>{/if}
			<div class="page-actions">
				{#if actions}{@render actions()}{/if}
			</div>
		</div>
		{#if large && !inlineLargeTitle}<h1>{title}</h1>{/if}
	</header>
	<div class="workspace-body" data-layout-role="body">{@render children()}</div>
	{#if footer}<div class="workspace-footer">{@render footer()}</div>{/if}
</section>

<style>
	.centeredActions .bar {
		position: relative;
		min-height: 44px;
		padding-inline: 92px;
	}
	.centeredActions .bar > :global(button),
	.centeredActions .page-actions {
		position: absolute;
		inset-inline-start: 0;
	}
	.centeredActions .page-actions {
		inset-inline-start: auto;
		inset-inline-end: 0;
	}
	.titleRowActions header {
		position: relative;
	}
	.titleRowActions .page-actions {
		position: absolute;
		inset-inline-end: 16px;
		bottom: 4px;
	}
	.titleRowActions .large h1 {
		padding-inline-end: 64px;
	}

	.inlineLargeTitle header.large {
		padding: 16px 16px 9px 4px;
	}
	.inlineLargeTitle .large h1 {
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 0;
	}
	.inlineLargeTitle .page-actions {
		flex-shrink: 0;
	}
	.profileHeader header {
		padding: 0 4px;
		height: 44px;
	}
	.profileHeader .bar > :global(button),
	.profileHeader .page-actions {
		position: relative;
		top: 12px;
	}
	.fullscreen header {
		display: none;
	}
	.fullscreen .workspace-body {
		padding: 0;
	}
	.workspace-page {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: var(--mg-base, #1f1f1f);
		color: var(--mg-fg-primary, #e6e6e6);
	}
	header {
		flex-shrink: 0;
		padding: 12px 4px 9px;
	}
	.bar {
		display: flex;
		align-items: center;
		min-height: 44px;
		gap: 4px;
	}
	h1 {
		flex: 1;
		min-width: 0;
		margin: 0;
		font:
			500 var(--mg-text-title-sm, 17px)/var(--mg-text-title-sm-lh, 24px) Roboto,
			sans-serif;
		text-align: center;
		overflow-wrap: anywhere;
	}
	.large {
		padding-top: 0;
		padding-bottom: 8px;
	}
	.large h1 {
		padding: 0 12px;
		text-align: start;
		font:
			500 var(--mg-text-title-lg, 28px)/var(--mg-text-title-lg-lh, 36px) Roboto,
			sans-serif;
		letter-spacing: -0.28px;
	}
	.spacer,
	.page-actions {
		min-width: 44px;
	}
	.grow {
		flex: 1;
	}
	.page-actions {
		display: flex;
		justify-content: flex-end;
	}
	.workspace-body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: contain;
		padding: var(--content-inset) 26px 26px;
		scroll-padding-bottom: 100px;
	}
	.workspace-footer {
		position: absolute;
		bottom: 26px;
		left: 26px;
		right: 26px;
		z-index: 2;
		display: grid;
		gap: 8px;
		padding: 0;
		background: var(--mg-base, #1f1f1f);
	}
	.workspace-body :global(.list-row) {
		display: flex;
		width: 100%;
		min-height: 56px;
		align-items: center;
		gap: 12px;
		padding: 10px 12px;
		text-align: start;
		background: transparent;
		color: inherit;
		border-radius: var(--mg-radius-control, 8px);
	}
	.workspace-body :global(.list-row .text) {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 0;
	}
	.workspace-body :global(.list-row strong) {
		font:
			400 15px/22px Roboto,
			sans-serif;
		overflow-wrap: anywhere;
	}
	.workspace-body :global(small) {
		font:
			400 13px/18px Roboto,
			sans-serif;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.workspace-body :global(.card) {
		padding: 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		background: var(--mg-surface, #292929);
		margin: 10px 0;
	}
	.workspace-body :global(.fields) {
		display: grid;
		gap: 18px;
	}
	.workspace-body :global(.notice) {
		font:
			400 13px/20px Roboto,
			sans-serif;
		color: var(--mg-fg-secondary, #b7b7b7);
		margin: 10px 0;
	}
	.workspace-body :global(button:focus-visible) {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	.workspace-body :global(h2) {
		font:
			500 17px/24px Roboto,
			sans-serif;
	}
	.docked .workspace-body {
		padding-top: 20px;
		padding-bottom: 110px;
	}
	.docked .workspace-footer {
		bottom: 74px;
	}
	.library .workspace-body {
		padding: 4px 19px 85px 16px;
	}
	.library .workspace-body :global(.mg2-search) {
		margin-bottom: 12px;
	}
	.library .workspace-body :global(.list-row) {
		width: calc(100% + 24px);
		margin-inline: -12px;
		min-height: 56px;
		padding: 8px 12px;
	}
	.workspace-body:has(+ .workspace-footer:not(:empty)) {
		padding-bottom: 110px;
	}
	.workspace-body :global(.danger) {
		color: var(--mg-danger, #ff9d9d);
	}
</style>
