<script lang="ts">
	import type { RouteName } from '#lib/app/routing/routes.ts';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	let {
		active,
		onselect,
		hidden = false,
	}: {
		active: string;
		onselect: (route: RouteName) => void;
		hidden?: boolean;
	} = $props();
	const tabs: { label: string; route: RouteName; icon: string }[] = [
		{ label: 'Home', route: 'home', icon: 'd6a53' },
		{ label: 'Scouting', route: 'scouting.home', icon: '9dbf8' },
		{ label: 'Forms', route: 'forms.list', icon: 'd5f5b' },
		{ label: 'Picklists', route: 'picklists.list', icon: '3324a' },
		{ label: 'Strategy', route: 'strategy.home', icon: '5442b' },
	];
</script>

<nav
	class="dashboard-navigation"
	aria-label="Dashboard navigation"
	{hidden}
	use:tabFocus={{ key: 'dashboard-navigation', active, variant: 'nav' }}
>
	{#each tabs as tab}<button
			data-motion-tab={tab.label}
			aria-current={active === tab.label ? 'page' : undefined}
			onclick={() => onselect(tab.route)}
			><img
				src={`/design-assets/${tab.icon}.svg`}
				width="24"
				height="24"
				alt=""
			/><span>{tab.label}</span></button
		>{/each}
</nav>

<style>
	.dashboard-navigation {
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		z-index: 30;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		/* The viewport already reserves the device bottom safe area. */
		height: 61px;
		padding: 4px 0;
		background: var(--mg-base, #1f1f1f);
		border-top: 1px solid var(--mg-line-subtle, #424242);
	}
	.dashboard-navigation[hidden] {
		display: none;
	}
	button {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		align-items: center;
		justify-content: center;
		min-height: 52px;
		flex: 1;
		min-width: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	button[aria-current='page'] {
		color: var(--mg-primary, #b59aff);
	}
	button img {
		transition:
			translate 170ms cubic-bezier(0.2, 0.8, 0.2, 1),
			filter 150ms ease;
	}
	button[aria-current='page'] img {
		translate: 0 -1px;
		filter: brightness(0) saturate(100%) invert(70%) sepia(26%) saturate(1266%)
			hue-rotate(211deg);
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	@media (prefers-reduced-motion: reduce) {
		button img {
			transition: none;
			translate: none;
		}
	}
</style>
