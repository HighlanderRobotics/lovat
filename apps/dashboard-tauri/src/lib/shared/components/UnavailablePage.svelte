<script lang="ts">
	import { EmptyState } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import { routes } from '#lib/app/routing/routes.ts';

	let { route }: FeaturePageProps = $props();
	const feature = $derived(routes[route].feature);
	const name = $derived(feature === 'strategy' ? 'Strategy' : 'Forms');
</script>

<!-- Shown in place of screens whose Lovat API doesn't exist yet, instead of sample data. -->
<section class="unavailable-page">
	<h1>{name}</h1>
	<div class="state">
		<EmptyState
			title={`${name} isn’t available yet`}
			body={`${name} isn’t connected to Lovat’s server yet. It will appear here once it is.`}
		/>
	</div>
</section>

<style>
	.unavailable-page {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		background: var(--mg-base, #1f1f1f);
		color: #e6e6e6;
		padding: calc(env(safe-area-inset-top, 0px) + 12px) 26px 0;
	}
	h1 {
		margin: 32px 0 0;
		font:
			500 32px/40px Roboto,
			sans-serif;
	}
	.state {
		flex: 1;
		display: grid;
		place-items: center;
		padding-bottom: 120px;
	}
</style>
