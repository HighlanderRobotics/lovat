<script lang="ts">
	import { Button, Dialog } from '@highlanderrobotics/magnolia-svelte/v2';
	import { lovatAPI, raise } from '#lib/api/client.ts';
	let {
		kind,
		id,
		label,
		value,
		oncopy,
		editable,
	}: {
		kind: 'watch-groups' | 'match-briefs';
		id: string;
		label: string;
		value: Record<string, unknown>;
		oncopy: (value: unknown) => void;
		editable: boolean;
	} = $props();
	let open = $state(false);
	let revision = $state<string | null>(null);
	let published = $state<unknown>(null);
	let error = $state('');
	let message = $state('');
	let busy = $state(false);
	const path = $derived(
		'/v1/manager/workspace/' + kind + '/' + encodeURIComponent(id),
	);
	async function load() {
		busy = true;
		revision = null;
		published = null;
		error = '';
		message = '';
		try {
			const response = await lovatAPI.resource('GET', path);
			if (response.status === 404) revision = 'new';
			else {
				if (!response.ok)
					raise(response, 'Could not load published team copy.');
				const row = response.json<{ revision: string; value: unknown }>();
				revision = row.revision;
				published = row.value;
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not load published copy.';
		} finally {
			busy = false;
		}
	}
	async function publish() {
		if (!editable || !revision || busy) return;
		busy = true;
		error = '';
		message = '';
		try {
			const response = await lovatAPI.resource('PUT', path, value, {
				'If-Match': '"' + revision + '"',
				'Idempotency-Key': crypto.randomUUID(),
			});
			if (!response.ok) raise(response, 'Publication failed.');
			const row = response.json<{ revision: string; value: unknown }>();
			revision = row.revision;
			published = row.value;
			message = 'Published to your team.';
		} catch (e) {
			revision = null;
			error =
				(e instanceof Error ? e.message : 'Publication failed.') +
				' Reload to review the current team version.';
		} finally {
			busy = false;
		}
	}
</script>

<Button
	variant="secondary"
	onclick={() => {
		open = true;
		void load();
	}}>Team {label}</Button
>
<Dialog bind:open title={'Team ' + label}>
	<p>
		Your personal draft remains private on this device. Publishing shares a
		snapshot with your team only, not scouting alliance partners. Loading a team
		copy replaces your personal draft.
	</p>
	{#if error}<p role="alert">{error}</p>{/if}
	{#if message}<p role="status">{message}</p>{/if}
	{#if busy}<p>Loading…</p>{:else if revision === 'new'}<p>
			No team copy published.
		</p>{:else if revision}<p>A team copy is available.</p>{/if}
	<Button variant="secondary" disabled={busy} onclick={load}>Reload</Button>
	<Button
		variant="secondary"
		disabled={busy || !published || !revision}
		onclick={() => {
			oncopy(published);
			open = false;
		}}>Replace my draft with team copy</Button
	>
	{#if editable}<Button disabled={busy || !revision} onclick={publish}
			>{revision === 'new'
				? 'Publish my draft to team'
				: 'Replace published team copy'}</Button
		>{/if}
</Dialog>
