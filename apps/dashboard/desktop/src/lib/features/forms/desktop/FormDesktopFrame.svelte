<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Icon, IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	let {
		section,
		title,
		subtitle,
		back,
		actions,
		children,
	}: {
		section?: string;
		title: string;
		subtitle?: string;
		back?: () => void;
		actions?: Snippet;
		children: Snippet;
	} = $props();
</script>

<section class="desktop-form-frame" data-desktop-form>
	<header>
		<div class="heading">
			{#if back}
				<IconButton label="Back" variant="tertiary" onclick={back}>
					{#snippet icon()}<Icon name="chevron-left" size={16} />{/snippet}
				</IconButton>
			{/if}
			<div>
				{#if section}<p class="eyebrow">{section}</p>{/if}
				<h1>{title}</h1>
				{#if subtitle}<p>{subtitle}</p>{/if}
			</div>
		</div>
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</header>
	<div class="body" data-layout-role="body">{@render children()}</div>
</section>

<style>
	.desktop-form-frame {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		color: var(--mg-fg-primary, #e6e6e6);
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		align-items: center;
		padding: 24px 8px 16px;
		flex: none;
	}
	.heading {
		display: flex;
		gap: 8px;
		align-items: center;
		min-width: 0;
	}
	h1 {
		margin: 0;
		font:
			500 var(--mg-text-title-lg, 28px)/var(--mg-text-title-lg-lh, 36px) Roboto,
			sans-serif;
		overflow-wrap: anywhere;
	}
	p {
		margin: 2px 0 0;
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			400 var(--mg-text-body-sm, 13px)/var(--mg-text-body-sm-lh, 18px) Roboto,
			sans-serif;
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: none;
	}
	.body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		padding: 2px 8px 28px;
		overscroll-behavior: contain;
		scroll-padding: 12px;
	}
</style>
