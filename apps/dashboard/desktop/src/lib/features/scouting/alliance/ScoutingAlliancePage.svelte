<script lang="ts">
	import { IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Page from '#lib/shared/workspace/Page.svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import ScoutingDesktop from '../desktop/ScoutingDesktop.svelte';
	import AllianceWorkspace from './AllianceWorkspace.svelte';

	let { session, desktop, onaction }: FeaturePageProps = $props();
	const goBack = () =>
		onaction({
			type: 'navigation.open',
			route: 'scouting.home',
			replace: true,
		});
	const event = $derived(session.event);
	const user = $derived(session.user);
</script>

{#snippet content()}
	{#if user?.role !== 'admin' || !user.team}
		<EmptyState title="Scouting lead access required" />
	{:else if !event}
		<EmptyState title="Choose a tournament first" />
	{:else if session.data.kind === 'mock'}
		<EmptyState title="Alliances require a connected tournament" />
	{:else}
		{#key JSON.stringify([user.email, user.team, event.id])}
			<AllianceWorkspace tournamentKey={event.id} teamNumber={user.team} />
		{/key}
	{/if}
{/snippet}

{#if desktop}
	<ScoutingDesktop
		title="Scouting alliances"
		breadcrumb={event ? 'Scouting / ' + event.name : 'Scouting'}
		active="Schedule"
		hideTabs
		{onaction}
	>
		{#snippet actions()}
			<IconButton
				label="Back to scouting schedule"
				variant="tertiary"
				onclick={goBack}
			>
				{#snippet icon()}<Icon name="arrow_back" />{/snippet}
			</IconButton>
		{/snippet}
		{@render content()}
	</ScoutingDesktop>
{:else}
	<Page title="Scouting alliances" back={goBack}>
		<div class="narrow">{@render content()}</div>
	</Page>
{/if}

<style>
	.narrow :global(.scout-columns) {
		display: grid;
		gap: 12px;
	}
	.narrow :global(.scout-panel) {
		padding: 14px;
		min-width: 0;
		background: var(--mg-overlay, #262626);
		border: 1px solid var(--mg-line-subtle, #414141);
		border-radius: 12px;
	}
	.narrow :global(.scout-panel h2) {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-block: 0 8px;
		font-size: var(--mg-text-title-sm, 17px);
	}
	.narrow :global(.scout-meta) {
		font-size: 13px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
</style>
