<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';

	let {
		title,
		active,
		hideTabs = false,
		breadcrumb = 'Scouting',
		onaction,
		actions,
		children,
	}: {
		title: string;
		active: 'Schedule' | 'Scouters' | 'Responses';
		hideTabs?: boolean;
		breadcrumb?: string;
		onaction: FeaturePageProps['onaction'];
		actions?: Snippet;
		children: Snippet;
	} = $props();

	const tabs = [
		{ label: 'Schedule', route: 'scouting.home' },
		{ label: 'Scouters', route: 'scouting.scouters' },
		{ label: 'Responses', route: 'scouting.responses' },
	] as const;
</script>

<section class="desktop-scouting" class:without-tabs={hideTabs}>
	<header>
		<div>
			{#if title !== 'Scouting'}<span class="crumb">{breadcrumb}</span>{/if}
			<h1>{title}</h1>
		</div>
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</header>
	{#if !hideTabs}<nav aria-label="Scouting views">
			{#each tabs as tab (tab.route)}
				<button
					type="button"
					aria-current={active === tab.label ? 'page' : undefined}
					onclick={() =>
						onaction({
							type: 'navigation.open',
							route: tab.route,
							replace: true,
						})}>{tab.label}</button
				>
			{/each}
		</nav>{/if}
	<div class="scouting-body" data-layout-role="body">{@render children()}</div>
</section>

<style>
	.desktop-scouting {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: auto auto minmax(0, 1fr);
		gap: 16px;
		background: var(--mg-base, #181818);
		color: var(--mg-fg-primary, #e0e0e0);
		padding: 28px 0 0;
	}
	.desktop-scouting.without-tabs {
		grid-template-rows: auto minmax(0, 1fr);
	}
	header,
	nav {
		margin-inline: 8px;
	}
	header,
	.actions,
	nav {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	header {
		justify-content: space-between;
	}
	h1 {
		margin: 0;
		font:
			500 var(--mg-text-title-lg, 28px)/var(--mg-text-title-lg-lh, 36px) Roboto,
			sans-serif;
	}
	.crumb {
		display: block;
		margin-block-end: 4px;
		font-size: 13px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	nav button {
		padding: 0 14px;
		min-height: 36px;
		border-radius: var(--mg-radius-control, 8px);
		color: var(--mg-fg-secondary, #b7b7b7);
		background: transparent;
	}
	nav button[aria-current='page'] {
		color: inherit;
		background: var(--mg-control-selected, #373737);
	}
	nav button:hover {
		background: var(--mg-control-hover, #303030);
	}
	.scouting-body {
		min-height: 0;
		padding: 0 8px 24px;
		overflow: auto;
		scrollbar-gutter: stable;
	}
	.desktop-scouting :global(.scout-columns) {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(200px, 1fr);
		gap: 20px;
		align-items: start;
	}
	.desktop-scouting :global(.scout-panel) {
		min-width: 0;
		padding: 14px;
		border-radius: 12px;
		border: 1px solid var(--mg-line-subtle, #414141);
		background: var(--mg-overlay, #262626);
	}
	.desktop-scouting :global(.scout-panel h2) {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 14px;
		font:
			500 var(--mg-text-title-sm, 17px)/var(--mg-text-title-sm-lh, 24px) Roboto,
			sans-serif;
	}
	.desktop-scouting :global(.scout-tools) {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-block-end: 18px;
	}
	.desktop-scouting :global(.scout-tools .mg2-select > label) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.desktop-scouting :global(.scout-search) {
		width: min(300px, 100%);
	}
	.desktop-scouting :global(.scout-meta) {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
	}
	.desktop-scouting :global(.scout-table-scroll) {
		overflow: auto;
		max-height: min(56dvh, 620px);
	}
	.desktop-scouting :global(.scout-table) {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		text-align: start;
	}
	.desktop-scouting :global(.scout-table th) {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--mg-overlay, #262626);
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
		text-align: start;
		font-weight: 500;
		white-space: nowrap;
	}
	.desktop-scouting :global(.scout-table td),
	.desktop-scouting :global(.scout-table th) {
		border-bottom: 1px solid var(--mg-line-subtle, #414141);
		padding: 10px 8px;
		vertical-align: top;
	}
	.desktop-scouting :global(.scout-table tbody tr:last-child td) {
		border-bottom: 0;
	}
	.desktop-scouting :global(.scout-link) {
		text-align: start;
		background: transparent;
		color: inherit;
		min-height: 24px;
		padding: 0;
	}
	.desktop-scouting :global(.scout-link:hover) {
		text-decoration: underline;
	}
	.desktop-scouting button:focus-visible,
	.desktop-scouting :global(.scout-table-scroll:focus-visible) {
		outline: 2px solid var(--mg-line-accent, #b59aff);
		outline-offset: -2px;
	}
	@media (max-width: 1140px) {
		.desktop-scouting :global(.scout-columns) {
			gap: 12px;
		}
	}
</style>
