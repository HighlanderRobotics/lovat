<script lang="ts">
	import { untrack } from 'svelte';
	import { TextArea, Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import {
		getAllianceNotes,
		saveAllianceNote,
		type AllianceNotes,
	} from '#lib/api/endpoints.ts';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	let {
		session,
		match,
		teams,
		local,
		summary = false,
		onsave,
	}: {
		session: FeaturePageProps['session'];
		match: string | null;
		teams: number[];
		local: Record<string, string>;
		summary?: boolean;
		onsave?: (team: string, value: string) => void;
	} = $props();
	let shared = $state<AllianceNotes>(),
		draft = $state<Record<string, string>>({}),
		error = $state(''),
		saving = $state(false),
		loading = $state(false);
	type Channel = {
		key: string;
		value?: AllianceNotes;
		queue: Promise<void>;
		pending: Map<number, string>;
		timers: Map<number, ReturnType<typeof setTimeout>>;
	};
	let channel: Channel | undefined;
	const shown = $derived(shared?.teams ?? teams);
	const editable = $derived(!summary && session.user?.role === 'admin');
	const noted = $derived(
		shown.filter((number) => !!draft[String(number)]?.trim()),
	);
	function flush(c: Channel, team: number) {
		clearTimeout(c.timers.get(team));
		c.timers.delete(team);
		const value = c.pending.get(team);
		if (value === undefined) return;
		c.pending.delete(team);
		c.queue = c.queue.then(async () => {
			if (!c.value) return;
			if (channel === c) saving = true;
			try {
				c.value = await saveAllianceNote(c.key, team, value, c.value.revision);
				if (channel === c) {
					shared = c.value;
					error = '';
				}
			} catch (e) {
				if (!c.pending.has(team)) c.pending.set(team, value);
				if (channel === c)
					error = e instanceof Error ? e.message : 'Could not save notes.';
			} finally {
				if (channel === c) saving = false;
			}
		});
	}
	$effect(() => {
		const key = match;
		untrack(() => {
			draft = { ...local };
			shared = undefined;
			error = '';
			loading = false;
			if (session.data.kind !== 'api' || !key) {
				channel = undefined;
				return;
			}
			const c: Channel = {
				key,
				queue: Promise.resolve(),
				pending: new Map(),
				timers: new Map(),
			};
			channel = c;
			loading = true;
			void getAllianceNotes(key)
				.then((value) => {
					c.value = value;
					if (channel === c) {
						shared = value;
						draft = { ...value.notes };
					}
				})
				.catch((e) => {
					if (channel === c) error = e.message;
				})
				.finally(() => {
					if (channel === c) loading = false;
				});
		});
		return () => {
			const c = channel;
			if (c) for (const team of c.pending.keys()) flush(c, team);
		};
	});
	function save(team: number, value: string) {
		draft[String(team)] = value;
		const c = channel;
		if (!c) {
			onsave?.(String(team), value);
			return;
		}
		c.pending.set(team, value);
		clearTimeout(c.timers.get(team));
		c.timers.set(
			team,
			setTimeout(() => flush(c, team), 400),
		);
	}
	async function retry() {
		const c = channel;
		if (!c) return;
		try {
			c.value = await getAllianceNotes(c.key);
			if (channel === c) {
				shared = c.value;
				error = '';
			}
			for (const team of c.pending.keys()) flush(c, team);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not reload notes.';
		}
	}
</script>

{#if summary}
	{#if loading}<p role="status">Loading alliance notes…</p>
	{:else if error}<p role="status">Alliance notes are unavailable.</p>
	{:else if !noted.length}<p>No alliance notes yet.</p>
	{:else}
		<ul class="note-summary">
			{#each noted as number (number)}
				<li>
					<strong>{number}</strong><span data-copyable
						>{draft[String(number)]}</span
					>
				</li>
			{/each}
		</ul>
	{/if}
{:else}
	{#if error}<p role="alert">{error}</p>
		<Button onclick={retry}>Retry saving draft</Button>{/if}
	{#if !shown.length}<p>
			Alliance notes are available for your match alliance.
		</p>{/if}
	{#each shown as number}<section class="partner-note" use:teamColor={number}>
			<header>
				{#if session.roster?.find((t) => t.number === number)?.branding.logo}<img
						src={session.roster?.find((t) => t.number === number)?.branding
							.logo}
						width="38"
						height="38"
						alt=""
					/>{/if}
				<div>
					<strong>{number}</strong><small
						>{session.roster?.find((t) => t.number === number)?.name ??
							'Team'}</small
					>
				</div>
			</header>
			<TextArea
				label={`Partner notes for ${number}`}
				value={draft[String(number)] ?? ''}
				disabled={!editable || (session.data.kind === 'api' && !shared)}
				oninput={(e) => save(number, e.currentTarget.value)}
			/>
		</section>{/each}
	{#if saving}<p role="status">Saving…</p>{/if}
{/if}

<style>
	.note-summary {
		display: grid;
		gap: 8px;
		padding: 0;
		list-style: none;
	}
	.note-summary li {
		display: flex;
		gap: 12px;
		padding: 8px 10px;
		border-radius: 7px;
		background: var(--mg-surface, #292929);
	}
	.note-summary li span {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		min-width: 0;
	}
	.partner-note {
		border: 1px solid #424242;
		border-radius: 7px;
		padding: 10px;
		margin: 10px 0;
	}
	header {
		display: flex;
		gap: 8px;
		align-items: center;
		margin-bottom: 10px;
	}
	header div {
		display: grid;
	}
	strong {
		font:
			500 16px/20px Heebo,
			sans-serif;
	}
	small {
		font:
			400 12px/18px Heebo,
			sans-serif;
	}
</style>
