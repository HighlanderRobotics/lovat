<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import RefreshButton from '#lib/shared/loading/RefreshButton.svelte';
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import {
		getAllianceSelections,
		type AllianceSelection,
	} from '#lib/api/endpoints.ts';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import TeamIdentity from '#lib/shared/components/TeamIdentity.svelte';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';

	let { session, onaction }: FeaturePageProps = $props();
	const event = $derived(session.event);
	const playoff = $derived(
		session.schedule?.eventId === event?.id
			? (session.schedule?.matches.filter(
					(match) => match.level === 'elimination',
				) ?? [])
			: [],
	);
	let alliances = $state<AllianceSelection[]>([]);
	let refreshing = $state(false);
	let error = $state('');
	let generation = 0;
	let refreshingEvent: string | undefined;
	async function load(eventId: string) {
		if (refreshing && refreshingEvent === eventId) return;
		const request = ++generation;
		refreshingEvent = eventId;
		refreshing = true;
		error = '';
		const [selection, schedule] = await Promise.allSettled([
			session.data.kind === 'mock'
				? Promise.resolve<AllianceSelection[]>([])
				: getAllianceSelections(eventId),
			session.loadSchedule(),
		]);
		if (request !== generation || event?.id !== eventId) return;
		if (selection.status === 'fulfilled') alliances = selection.value;
		if (selection.status === 'rejected' && schedule.status === 'rejected')
			error = 'Couldn’t refresh alliance selections or playoff matches.';
		else if (selection.status === 'rejected')
			error = 'Couldn’t refresh alliance selections.';
		else if (schedule.status === 'rejected')
			error = 'Couldn’t refresh playoff matches.';
		refreshing = false;
	}

	$effect(() => {
		const eventId = event?.id;
		untrack(() => {
			alliances = [];
			refreshing = false;
			error = '';
			if (eventId) void load(eventId);
		});
		return () => {
			generation++;
		};
	});
	function team(number: number) {
		return (
			session.roster?.find((item) => item.number === number) ?? {
				number,
				name: 'Team ' + number,
				branding: {},
			}
		);
	}
</script>

<Page title="Alliances" back={() => onaction({ type: 'navigation.back' })}>
	{#snippet actions()}{#if event}
			<RefreshButton
				label="Refresh alliances"
				{refreshing}
				onclick={() => load(event!.id)}
			/>
		{/if}{/snippet}
	{#if !event}
		<EmptyState title="Select an event">
			{#snippet action()}<Button
					variant="secondary"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'settings.tournament' })}
					>Choose tournament</Button
				>{/snippet}
		</EmptyState>
	{:else if refreshing}
		<SkeletonRows label="Loading alliances" count={4} height={88} />
	{:else}
		{#if error}<p role="alert">{error}</p>
			<Button variant="secondary" onclick={() => load(event!.id)}>Retry</Button
			>{/if}
		{#if !error && !alliances.length}
			<EmptyState title="Alliance selections haven’t been posted" />
		{/if}
		{#each alliances as alliance, i (i)}
			<section class="selection" aria-label={`Alliance ${i + 1}`}>
				<h2>Alliance {i + 1}</h2>
				<div class="teams">
					{#each alliance.teams as number (number)}
						<button
							use:teamColor={number}
							aria-label={`${number} ${team(number).name}`}
							onclick={() => onaction({ type: 'lookup.team', team: number })}
						>
							<TeamIdentity team={team(number)} stacked />
						</button>
					{/each}
				</div>
				{#if alliance.backup}<small
						>Backup {alliance.backup.in} replaces {alliance.backup.out}</small
					>{/if}
			</section>
		{/each}
		{#if playoff.length}
			<h2>Playoff Matches</h2>
			{#each playoff as match (match.key)}
				<button
					class="match"
					onclick={() =>
						onaction({
							type: 'navigation.open',
							route:
								match.phase === 'completed'
									? 'match.post.blue'
									: 'match.pre.blue',
							params: { match: match.key },
						})}
				>
					<strong>{match.label}</strong><span
						>{match.red.join(', ')} vs {match.blue.join(', ')}</span
					>
				</button>
			{/each}
		{/if}
	{/if}
</Page>

<style>
	.selection {
		margin: 0 0 14px;
	}
	h2 {
		font-size: 16px;
		margin: 0 0 8px;
	}
	.teams {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 6px;
	}
	.teams button,
	.match {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		color: inherit;
		text-align: start;
		background-color: #292929;
		border: 1px solid #424242;
		border-radius: 7px;
		padding: 7px;
	}
	.teams button {
		min-height: 52px;
	}
	.match {
		margin: 0 0 8px;
		width: 100%;
	}
	.match span,
	small {
		color: #b7b7b7;
		font-size: 12px;
	}
</style>
