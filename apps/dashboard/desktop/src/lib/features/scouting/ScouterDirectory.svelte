<script lang="ts">
	import {
		Button,
		Dialog,
		SearchField,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import { addScouter } from '#lib/api/endpoints.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { Scout } from '#lib/models/types.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import { listScouterDirectory } from './scouterProfiles.ts';

	let {
		session,
		archived,
		adding = $bindable(false),
		select,
	}: {
		session: FeaturePageProps['session'];
		archived: boolean;
		adding?: boolean;
		select: (scout: Scout) => void;
	} = $props();
	let list = $state<Scout[]>([]),
		query = $state(''),
		loading = $state(true);
	let name = $state(''),
		saving = $state(false),
		error = $state('');
	let generation = 0;
	const admin = $derived(session.user?.role === 'admin');
	const people = $derived(
		list.filter((person) =>
			person.name.toLowerCase().includes(query.trim().toLowerCase()),
		),
	);

	async function load() {
		const current = ++generation;
		loading = true;
		error = '';
		try {
			const people = await listScouterDirectory(session.data, archived);
			if (current === generation) list = people;
		} catch (e) {
			if (current === generation)
				error = e instanceof Error ? e.message : 'Could not load scouters.';
		} finally {
			if (current === generation) loading = false;
		}
	}
	$effect(() => {
		void archived;
		void session.user?.team;
		void session.dataRevision;
		untrack(() => {
			query = '';
			list = [];
			void load();
		});
		return () => {
			generation++;
		};
	});

	async function add() {
		const label = name.trim();
		if (!admin || archived || !label || label.length > 200 || saving) return;
		saving = true;
		error = '';
		try {
			if (session.data.kind === 'api') await addScouter(label);
			else {
				const warning = saveDraft('demo', 'scouter-directory:added', [
					...loadDraft<Scout[]>('demo', 'scouter-directory:added', []),
					{ id: crypto.randomUUID(), name: label },
				]);
				if (warning) throw new Error(warning);
			}
			adding = false;
			name = '';
			await load();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not add the scouter.';
		} finally {
			saving = false;
		}
	}
</script>

<SearchField
	label={archived ? 'Search archived scouters' : 'Search scouters'}
	bind:value={query}
/>
{#if error && !adding}<p role="alert" class="notice">{error}</p>
	<Button variant="secondary" onclick={load}>Retry</Button>{/if}
{#if loading}
	<div aria-label="Loading scouters" role="status" aria-busy="true">
		{#each [0, 1, 2] as placeholder (placeholder)}<div
				class="skeleton"
			></div>{/each}
	</div>
{:else}
	{#each people as person (person.id)}
		<button class="list-row" type="button" onclick={() => select(person)}>
			<span class="text"><strong>{person.name}</strong></span>
			<img src="/design-assets/111c6.svg" width="16" height="16" alt="" />
		</button>
	{:else}{#if !error}<EmptyState
				title={archived && !query
					? 'No archived scouters'
					: 'No scouters found'}
			/>{/if}{/each}
{/if}
<Dialog
	open={adding}
	title="Add scouter"
	onclose={() => {
		if (!saving) {
			adding = false;
			name = '';
			error = '';
		}
	}}
>
	<TextField label="Name" bind:value={name} />
	{#if error && adding}<p role="alert" class="notice">{error}</p>{/if}
	{#snippet actions()}
		<Button
			disabled={saving || !name.trim() || name.trim().length > 200}
			onclick={add}>Add scouter</Button
		>
	{/snippet}
</Dialog>

<style>
	.skeleton {
		height: 50px;
		margin: 8px 0;
	}
</style>
