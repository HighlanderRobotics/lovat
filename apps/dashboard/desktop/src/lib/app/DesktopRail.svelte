<script lang="ts">
	import { dashboardTabs, tabForRoute } from './desktop-navigation.ts';
	import type { RouteName } from './routing/routes.ts';

	let {
		route,
		initials,
		disabled,
		onselect,
		onsettings,
	}: {
		route: RouteName;
		initials: string;
		disabled: boolean;
		onselect: (route: RouteName, tab: boolean) => void;
		onsettings: () => void;
	} = $props();

	const active = $derived(tabForRoute(route));
</script>

<aside class="rail" aria-label="Dashboard sidebar" inert={disabled}>
	<div class="brand">Lovat</div>
	<nav aria-label="Desktop Dashboard navigation">
		{#each dashboardTabs as tab (tab.route)}
			<div class="nav-group">
				<button
					class:active={active === tab.label}
					aria-current={route === tab.route ? 'page' : undefined}
					onclick={() => onselect(tab.route, true)}
				>
					<img
						src={`/design-assets/${tab.icon}.svg`}
						width="20"
						height="20"
						alt=""
					/>
					{tab.label}
				</button>
				{#if tab.children}
					<details>
						<summary aria-label={`${tab.label} pages`}
							><span aria-hidden="true" class="chevron"></span></summary
						>
						<div class="subnav">
							{#each tab.children as child (child.route)}
								<button
									aria-current={route === child.route ? 'page' : undefined}
									onclick={() => onselect(child.route, false)}
									>{child.label}</button
								>
							{/each}
						</div>
					</details>
				{/if}
			</div>
		{/each}
	</nav>
	<button
		class="account"
		aria-label="Account settings"
		aria-current={route.startsWith('settings.') ? 'page' : undefined}
		onclick={onsettings}
	>
		<span class="initials" aria-hidden="true">{initials}</span> Settings
	</button>
</aside>

<style>
	.rail {
		width: var(--dashboard-rail-width);
		flex: 0 0 var(--dashboard-rail-width);
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 20px 12px 12px;
		box-sizing: border-box;
		background: var(--mg-base, #1f1f1f);
		border-inline-end: 1px solid var(--mg-line-subtle, #424242);
		color: var(--mg-fg-primary, #e6e6e6);
		font:
			400 14px/20px Roboto,
			sans-serif;
		overflow: auto;
	}
	.brand {
		padding-inline: 10px;
		color: var(--mg-primary, #b59aff);
		font:
			600 24px/34px Heebo,
			sans-serif;
	}
	nav,
	.subnav {
		display: grid;
		gap: 4px;
	}
	.nav-group {
		position: relative;
	}
	button,
	summary {
		color: inherit;
		background: transparent;
		border: 0;
		border-radius: 8px;
		cursor: pointer;
	}
	button {
		display: flex;
		align-items: center;
		gap: 10px;
		text-align: start;
		width: 100%;
		min-height: 42px;
		padding: 0 10px;
	}
	.nav-group:has(details) > button {
		padding-inline-end: 38px;
	}
	button:hover,
	summary:hover {
		background: var(--mg-surface, #2a2a2a);
	}
	button.active,
	button[aria-current='page'] {
		color: var(--mg-primary, #b59aff);
		font-weight: 600;
	}
	button:focus-visible,
	summary:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	summary {
		list-style: none;
		position: absolute;
		inset-block-start: 1px;
		inset-inline-end: 0;
		inline-size: 40px;
		block-size: 40px;
		display: grid;
		place-items: center;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.chevron {
		inline-size: 7px;
		block-size: 7px;
		border-inline-end: 1px solid currentColor;
		border-block-end: 1px solid currentColor;
		transform: rotate(45deg);
	}
	details[open] .chevron {
		transform: rotate(225deg);
	}
	.subnav {
		margin: 3px 0 5px 20px;
		border-inline-start: 1px solid var(--mg-line-subtle, #424242);
		padding-inline-start: 5px;
	}
	.subnav button {
		min-height: 37px;
		font-size: 13px;
	}
	.account {
		margin-block-start: auto;
		border-top: 1px solid var(--mg-line-subtle, #424242);
	}
	.initials {
		display: grid;
		place-items: center;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 50%;
		width: 26px;
		height: 26px;
		font-size: 11px;
	}
</style>
