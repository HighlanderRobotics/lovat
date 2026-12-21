<script lang="ts">
	import { Button, SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import Icon from '#lib/components/Icon.svelte';
	import {
		discoveryTeams,
		type AllianceAction,
		type ScoutingAlliance,
	} from './model.ts';

	let {
		data,
		busy,
		submit,
	}: {
		data: ScoutingAlliance;
		busy: boolean;
		submit: (action: AllianceAction) => void;
	} = $props();
	let query = $state('');
	const teams = $derived(discoveryTeams(data, query));
	const outgoing = $derived(
		data.pending.filter((item) => item.direction === 'outgoing'),
	);
</script>

<section class="scout-panel">
	<h2>
		<Icon name="group_add" size={18} />{data.alliance
			? 'Invite teams'
			: 'Find an alliance'}
	</h2>
	<SearchField
		label="Search teams"
		placeholder="Team number or name"
		bind:value={query}
	/>
	{#if !teams.length}
		<p class="scout-meta">
			{query ? 'No matching teams.' : 'No teams to show yet.'}
		</p>
	{/if}
	<ul>
		{#each teams as team (team.teamNumber)}
			<li>
				<div>
					<strong>{team.teamNumber} · {team.name}</strong>
					{#if team.looking}<span class="status">Looking for an alliance</span
						>{/if}
					{#if team.note}<p>{team.note}</p>{/if}
				</div>
				{#if data.alliance && !team.allianceId}
					{@const invited = outgoing.some(
						(item) =>
							item.kind === 'invite' && item.teamNumber === team.teamNumber,
					)}
					<Button
						variant="secondary"
						disabled={busy || invited}
						onclick={() =>
							submit({ action: 'invite', teamNumber: team.teamNumber })}
						>{invited ? 'Invited' : 'Invite'}</Button
					>
				{:else if !data.alliance && team.allianceId}
					{@const allianceId = team.allianceId}
					{@const requested = outgoing.some(
						(item) => item.kind === 'request' && item.allianceId === allianceId,
					)}
					<Button
						variant="secondary"
						disabled={busy || requested}
						onclick={() => submit({ action: 'request', allianceId })}
						>{requested ? 'Requested' : 'Request to join'}</Button
					>
				{:else if team.allianceId}
					<span class="scout-meta">In an alliance</span>
				{/if}
			</li>
		{/each}
	</ul>
</section>

<style>
	ul {
		list-style: none;
		padding: 0;
		margin: 8px 0 0;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 8px 12px;
		padding: 12px 0;
		border-bottom: 1px solid var(--mg-line-subtle, #414141);
		overflow-wrap: anywhere;
	}
	li:last-child {
		border-bottom: 0;
		padding-bottom: 0;
	}
	p {
		margin: 4px 0 0;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.status {
		display: block;
		margin-top: 3px;
		font-size: 13px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
</style>
