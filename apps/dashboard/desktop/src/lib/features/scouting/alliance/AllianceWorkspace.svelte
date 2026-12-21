<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Button,
		Checkbox,
		Dialog,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import Icon from '#lib/components/Icon.svelte';
	import { readAlliance, updateAlliance } from './api.ts';
	import AllianceDirectory from './AllianceDirectory.svelte';
	import type { AllianceAction, ScoutingAlliance } from './model.ts';

	let {
		tournamentKey,
		teamNumber,
	}: { tournamentKey: string; teamNumber: number } = $props();
	let data = $state<ScoutingAlliance>();
	let looking = $state(false);
	let note = $state('');
	let contact = $state('');
	let busy = $state(false);
	let error = $state('');
	let saved = $state(false);
	let leaving = $state(false);
	let current = true;
	const dirty = $derived(
		!!data &&
			(looking !== data.availability.looking ||
				note !== (data.availability.note ?? '') ||
				contact !== (data.availability.contact ?? '')),
	);
	const teams = $derived(
		new Map(data?.teams.map((team) => [team.teamNumber, team])),
	);
	function useAvailability(snapshot: ScoutingAlliance) {
		looking = snapshot.availability.looking;
		note = snapshot.availability.note ?? '';
		contact = snapshot.availability.contact ?? '';
	}
	function useSnapshot(snapshot: ScoutingAlliance, replaceDraft = false) {
		if (replaceDraft || !dirty) useAvailability(snapshot);
		data = snapshot;
	}
	async function refresh() {
		if (busy) return;
		busy = true;
		error = '';
		try {
			const snapshot = await readAlliance(tournamentKey, teamNumber);
			if (!current) return;
			useSnapshot(snapshot);
		} catch (e) {
			if (!current) return;
			data = undefined;
			error =
				e instanceof Error ? e.message : 'Could not load scouting alliances.';
		} finally {
			if (current) busy = false;
		}
	}
	async function submit(action: AllianceAction) {
		if (busy) return;
		busy = true;
		error = '';
		saved = false;
		try {
			const snapshot = await updateAlliance(tournamentKey, teamNumber, action);
			if (!current) return;
			useSnapshot(snapshot, action.action === 'availability');
			saved = action.action === 'availability';
		} catch (e) {
			if (!current) return;
			error = e instanceof Error ? e.message : 'Could not update the alliance.';
			// Even on a conflict, replace any partner information with a fresh authorized view.
			try {
				const snapshot = await readAlliance(tournamentKey, teamNumber);
				if (current) useSnapshot(snapshot);
			} catch {
				if (current) data = undefined;
			}
		} finally {
			if (current) busy = false;
		}
	}
	onMount(() => {
		void refresh();
		return () => {
			current = false;
		};
	});
</script>

{#if error}<p role="alert" class="notice">{error}</p>{/if}
{#if !data}
	{#if busy}<p role="status">Loading scouting alliances…</p>
	{:else}<Button variant="secondary" onclick={refresh}>Retry</Button>{/if}
{:else}
	<div class="scout-columns">
		<div class="column">
			<section class="scout-panel">
				<div class="panel-heading">
					<h2>
						<Icon name="handshake" size={18} />{data.alliance
							? 'Your alliance'
							: 'Scouting alliance'}
					</h2>
					<Button variant="secondary" disabled={busy} onclick={refresh}
						>Refresh</Button
					>
				</div>
				{#if data.alliance}
					<ul class="teams">
						{#each data.alliance.members as member (member)}
							{@const team = teams.get(member)}
							<li>
								<strong
									>{member}{team?.name ? ` · ${team.name}` : ''}{member ===
									teamNumber
										? ' (your team)'
										: ''}</strong
								>
								{#if member !== teamNumber && team?.contact}<span
										>{team.contact}</span
									>{/if}
							</li>
						{/each}
					</ul>
					<Button
						variant="secondary"
						disabled={busy}
						onclick={() => (leaving = true)}>Leave alliance</Button
					>
				{:else}
					<p class="scout-meta">
						Split match scouting with other teams at this tournament.
					</p>
					<Button disabled={busy} onclick={() => submit({ action: 'create' })}
						>Create alliance</Button
					>
				{/if}
			</section>
			{#if data.pending.length}
				<section class="scout-panel">
					<h2>Invitations and requests</h2>
					<ul class="pending">
						{#each data.pending as item (item.id)}
							<li>
								<span>
									<strong>Team {item.teamNumber}</strong>
									<small
										>{item.direction === 'incoming' ? 'Incoming' : 'Sent'}
										{item.kind === 'invite'
											? 'invitation'
											: 'join request'}</small
									>
								</span>
								{#if item.direction === 'incoming'}<div class="buttons">
										<Button
											variant="secondary"
											disabled={busy}
											onclick={() =>
												submit({ action: 'decline', pendingId: item.id })}
											>Decline</Button
										>
										<Button
											disabled={busy}
											onclick={() =>
												submit({ action: 'accept', pendingId: item.id })}
											>{item.kind === 'request' ? 'Approve' : 'Join'}</Button
										>
									</div>{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/if}
			<AllianceDirectory {data} {busy} {submit} />
		</div>
		<section class="scout-panel column">
			<h2>Team availability</h2>
			<Checkbox
				label="Looking for a scouting alliance"
				checked={looking}
				onchange={(event) => {
					looking = (event.currentTarget as HTMLInputElement).checked;
					saved = false;
				}}
			/>
			<TextField
				label="What can your team cover?"
				placeholder="We can scout 2 robots per match"
				maxlength={240}
				bind:value={note}
			/>
			<TextField
				label="Team contact"
				placeholder="Team email, Discord, or phone"
				maxlength={240}
				bind:value={contact}
			/>
			<p class="scout-meta">
				Your listing is visible to scouting leads at this tournament when you
				opt in. Your contact is only visible to your alliance. Follow FIRST
				Youth Protection Program (YPP) guidance: use a team-managed contact, not
				a student’s personal information.
			</p>
			<div class="buttons">
				<Button
					disabled={busy || !dirty}
					onclick={() =>
						submit({
							action: 'availability',
							looking,
							note: note.trim(),
							contact: contact.trim(),
						})}>Save availability</Button
				>
				{#if saved && !dirty}<span role="status" class="scout-meta">Saved</span
					>{/if}
			</div>
		</section>
	</div>
{/if}

<Dialog bind:open={leaving} title="Leave the scouting alliance?">
	<p>
		Your team's reports and shifts will stay. You will no longer see partner
		shifts or contact information.
	</p>
	<div class="buttons">
		<Button variant="secondary" onclick={() => (leaving = false)}>Cancel</Button
		>
		<Button
			disabled={busy}
			onclick={() => {
				leaving = false;
				void submit({ action: 'leave' });
			}}>Leave alliance</Button
		>
	</div>
</Dialog>

<style>
	.column {
		display: grid;
		align-content: start;
		gap: 12px;
	}
	.column > h2 {
		margin-bottom: 0;
	}
	.panel-heading,
	.buttons,
	.pending li {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.panel-heading,
	.pending li {
		justify-content: space-between;
	}
	.panel-heading h2 {
		margin: 0;
	}
	.teams,
	.pending {
		list-style: none;
		padding: 0;
		margin: 8px 0 12px;
	}
	.teams li,
	.pending li {
		padding: 8px 0;
		border-bottom: 1px solid var(--mg-line-subtle, #414141);
		overflow-wrap: anywhere;
	}
	.teams li:last-child,
	.pending li:last-child {
		border-bottom: 0;
	}
	.teams span,
	.pending small {
		display: block;
		margin-top: 4px;
	}
	.pending small {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.column p {
		margin: 0;
	}
	.notice {
		color: var(--mg-fg-danger, #ffa39d);
	}
	@media (max-width: 720px) {
		.scout-columns {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
