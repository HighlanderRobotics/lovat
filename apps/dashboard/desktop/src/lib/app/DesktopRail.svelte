<script lang="ts">
	import { Avatar, NavRail } from '@highlanderrobotics/magnolia-svelte/v2';
	import {
		dashboardTabs,
		desktopNavigationForRoute,
	} from './desktop-navigation.ts';
	import type { RouteName } from './routing/routes.ts';
	import Icon from '#lib/components/Icon.svelte';
	import type { PicklistIcon } from '#lib/features/picklists/icons.ts';

	let {
		route,
		name,
		team,
		canManage,
		disabled,
		onselect,
		onsettings,
		recentPicklists = [],
		activePicklist,
		onpicklist,
	}: {
		route: RouteName;
		name?: string;
		team?: number | null;
		canManage: boolean;
		disabled: boolean;
		onselect: (route: RouteName, tab: boolean) => void;
		onsettings: () => void;
		recentPicklists?: { id: string; name: string; icon: PicklistIcon }[];
		activePicklist?: string;
		onpicklist?: (id: string) => void;
	} = $props();

	const active = $derived(desktopNavigationForRoute(route));
	let toggled = $state<Partial<Record<RouteName, boolean>>>({});
	const assets = '/design-assets/desktop-rail';

	function navigate(destination: RouteName, root = false) {
		if (root) toggled = { ...toggled, [destination]: true };
		onselect(destination, root);
	}
</script>

<aside class="rail" aria-label="Dashboard sidebar" inert={disabled}>
	<NavRail label="Desktop Dashboard navigation">
		{#snippet logo()}<span class="brand">Lovat</span>{/snippet}
		{#each dashboardTabs as tab (tab.route)}
			{@const expanded = toggled[tab.route] ?? active?.tab === tab.route}
			{@const entries = tab.children.filter(
				(child) => !child.admin || canManage,
			)}
			{@const id = 'desktop-navigation-' + tab.route.replaceAll('.', '-')}
			<div class="nav-group">
				<div
					class="nav-row"
					class:active={active?.tab === tab.route}
					class:home-row={tab.route === 'home'}
				>
					<button
						type="button"
						class="tab"
						aria-current={route === tab.route ? 'page' : undefined}
						onclick={() => navigate(tab.route, true)}
					>
						<span
							class="glyph"
							aria-hidden="true"
							style:--icon={`url(${assets}/${tab.icon}.svg)`}
						></span>
						<span>{tab.label}</span>
					</button>
					<button
						type="button"
						class="toggle"
						aria-label={`${tab.label} pages`}
						aria-expanded={expanded}
						aria-controls={id}
						onclick={() => (toggled = { ...toggled, [tab.route]: !expanded })}
					>
						<img
							src={`${assets}/${expanded ? 'collapse' : 'expand'}.svg`}
							width="12"
							height="12"
							alt=""
						/>
					</button>
				</div>
				<div class="subnav" {id} hidden={!expanded}>
					{#each entries as child (child.route)}
						<button
							type="button"
							class:chosen={active?.entry === child.route &&
								!(child.route === 'picklists.list' && activePicklist)}
							aria-current={route === child.route && route !== tab.route
								? 'page'
								: undefined}
							onclick={() => navigate(child.route)}>{child.label}</button
						>
					{/each}
					{#if tab.route === 'picklists.list'}
						{#each recentPicklists as recent (recent.id)}
							<button
								type="button"
								class="recent-picklist"
								class:chosen={activePicklist === recent.id}
								aria-current={activePicklist === recent.id ? 'page' : undefined}
								title={recent.name}
								onclick={() => onpicklist?.(recent.id)}
							>
								<Icon name={recent.icon} size={16} /><span>{recent.name}</span>
							</button>
						{/each}
					{/if}
				</div>
			</div>
		{/each}
	</NavRail>

	<div class="account-block">
		<button
			type="button"
			class="account"
			aria-label="Account settings"
			aria-current={route.startsWith('settings.') ? 'page' : undefined}
			onclick={onsettings}
		>
			<Avatar name={name?.trim() || 'Lovat'} size={32} content="initials" />
			<span class="account-text">
				<span>{name?.trim() || 'Account'}</span>
				{#if team != null}<small>FRC {team}</small>{/if}
			</span>
		</button>
	</div>
</aside>

<style>
	.rail {
		inline-size: var(--dashboard-rail-width);
		flex: 0 0 var(--dashboard-rail-width);
		display: flex;
		flex-direction: column;
		min-block-size: 0;
		padding: 26px 16px 24px;
		background: var(--mg-desktop-rail, #242226);
		color: var(--mg-fg-primary, #e0e0e0);
		font:
			400 var(--mg-text-body, 15px)/var(--mg-text-body-lh, 22px) Roboto,
			sans-serif;
		overflow: auto;
	}
	.rail :global(.mg2-nav-rail) {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 4px;
		inline-size: 100%;
		block-size: auto !important;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		overflow: visible;
	}
	.rail :global(.mg2-nav-rail-spacer) {
		display: none;
	}
	.brand {
		display: block;
		margin-block-end: 21px;
		color: var(--mg-primary, #b59aff);
		font:
			500 26px/40px Heebo,
			sans-serif;
	}
	.nav-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 30px;
		min-block-size: 36px;
		border-radius: 8px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.nav-row.active {
		background: var(--mg-selected, #ffffff29);
		color: var(--mg-fg-primary, #e0e0e0);
	}
	.nav-row.active.home-row {
		background: transparent;
	}
	button {
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
		text-align: start;
	}
	button:hover {
		background: var(--mg-hover, #ffffff0c);
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	.tab,
	.account {
		display: flex;
		align-items: center;
		gap: 12px;
		min-inline-size: 0;
		padding-inline: 8px;
	}
	.glyph {
		inline-size: 24px;
		block-size: 24px;
		flex: none;
		background: currentColor;
		mask: var(--icon) center / contain no-repeat;
	}
	.active .glyph {
		color: var(--mg-primary, #b59aff);
	}
	.toggle {
		display: grid;
		place-items: center;
	}
	.subnav {
		display: grid;
		gap: 2px;
		padding: 2px 0 6px 34px;
	}
	.subnav[hidden] {
		display: none;
	}
	.subnav button {
		min-block-size: 22px;
		padding: 2px 6px 2px 0;
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			400 var(--mg-text-body-sm, 13px)/var(--mg-text-body-sm-lh, 18px) Roboto,
			sans-serif;
	}
	.subnav button.chosen {
		color: var(--mg-fg-primary, #e0e0e0);
		font-weight: 500;
	}
	.subnav .recent-picklist {
		display: flex;
		align-items: center;
		gap: 5px;
		min-width: 0;
		padding: 3px 4px;
	}
	.recent-picklist span {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.recent-picklist.chosen {
		background: var(--mg-selected, #ffffff29);
	}
	.account-block {
		margin-block-start: auto;
		padding-block-start: 12px;
		border-block-start: 1px solid var(--mg-line-subtle, #383638);
	}
	.account {
		inline-size: 100%;
		min-block-size: 40px;
		padding-inline: 4px;
	}
	.account-text {
		display: grid;
		min-inline-size: 0;
	}
	.account-text > span,
	.account-text > small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.account-text small {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
		line-height: 18px;
	}
</style>
