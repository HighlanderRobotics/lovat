<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	let { session, onaction }: FeaturePageProps = $props();
	let refreshing = $state(false),
		error = $state('');
</script>

<Page title="Alliances" back={() => onaction({ type: 'navigation.back' })}>
	{#snippet actions()}<Button
			variant="tertiary"
			disabled={refreshing}
			onclick={async () => {
				refreshing = true;
				error = '';
				try {
					await session.refreshEvent();
				} catch (e) {
					error = e instanceof Error ? e.message : 'Could not refresh event.';
				} finally {
					refreshing = false;
				}
			}}>Refresh</Button
		>{/snippet}
	<p class="notice">{session.event?.name ?? 'No event selected'}</p>
	{#if error}<p role="alert">{error}</p>{/if}
	<EmptyState
		title={session.event
			? 'Alliance selections unavailable'
			: 'Select an event'}
		body={session.event
			? 'The connected event source does not provide official alliance selections yet. Refresh after selections are published.'
			: 'Choose your tournament in Settings to see event information.'}
	/>
	<Button
		variant="secondary"
		onclick={() =>
			onaction({ type: 'navigation.open', route: 'settings.tournament' })}
		>Choose tournament</Button
	>
</Page>
