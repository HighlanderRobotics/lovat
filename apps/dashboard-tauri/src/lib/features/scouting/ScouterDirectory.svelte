<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import {
		Button,
		Dialog,
		SearchField,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import {
		addScouter,
		archiveScouter,
		renameScouter,
		getScouts,
		unarchiveScouter,
	} from '#lib/api/endpoints.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { Scout } from '#lib/models/types.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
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
	let renaming = $state<Scout>();
	let name = $state(''),
		saving = $state(false),
		error = $state('');
	let revealed = $state(''),
		origin: { x: number; y: number } | undefined,
		swiped = false;
	let generation = 0;
	const admin = $derived(session.user?.role === 'admin');
	const people = $derived(
		list.filter((person) =>
			person.name.toLowerCase().includes(query.trim().toLowerCase()),
		),
	);
	function demoScouts(kind: 'archive' | 'added') {
		return loadDraft<Scout[]>('demo', 'scouter-directory:' + kind, []);
	}
	async function load() {
		const request = ++generation;
		const showArchive = archived;
		loading = true;
		error = '';
		try {
			const removed = demoScouts('archive');
			const result =
				session.data.kind === 'api'
					? await getScouts(showArchive)
					: showArchive
						? removed
						: [
								...(await session.data.listScouters()),
								...demoScouts('added'),
							].filter((p) => !removed.some((v) => v.id === p.id));
			if (request === generation) {
				const names =
					session.data.kind === 'mock'
						? loadDraft<Record<string, string>>(
								'demo',
								'scouter-directory:names',
								{},
							)
						: {};
				list = result.map((person) => ({
					...person,
					name: names[person.id] ?? person.name,
				}));
			}
		} catch (e) {
			if (request === generation)
				error = e instanceof Error ? e.message : 'Could not load scouters.';
		} finally {
			if (request === generation) loading = false;
		}
	}
	$effect(() => {
		void archived;
		void session.dataRevision;
		untrack(() => {
			revealed = '';
			query = '';
			void load();
		});
		return () => {
			generation++;
		};
	});
	async function change(person?: Scout) {
		if (!admin || saving) return;
		const label = name.trim();
		if (!person && !label) return;
		saving = true;
		error = '';
		try {
			if (person) {
				if (session.data.kind === 'api')
					await (archived ? unarchiveScouter : archiveScouter)(person.id);
				else
					saveDraft(
						'demo',
						'scouter-directory:archive',
						archived
							? demoScouts('archive').filter((row) => row.id !== person.id)
							: [...demoScouts('archive'), person],
					);
			} else if (renaming) {
				if (session.data.kind === 'api')
					await renameScouter(renaming.id, label);
				else
					saveDraft('demo', 'scouter-directory:names', {
						...loadDraft<Record<string, string>>(
							'demo',
							'scouter-directory:names',
							{},
						),
						[renaming.id]: label,
					});
			} else if (session.data.kind === 'api') await addScouter(label);
			else
				saveDraft('demo', 'scouter-directory:added', [
					...demoScouts('added'),
					{ id: crypto.randomUUID(), name: label },
				]);
			revealed = '';
			renaming = undefined;
			adding = false;
			name = '';
			await load();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save the scouter.';
		} finally {
			saving = false;
		}
	}
</script>

<SearchField
	label={archived ? 'Search archived scouters' : 'Search scouters'}
	bind:value={query}
/>
{#if error}<p role="alert" class="notice">{error}</p>{/if}
{#if loading}
	<div aria-label="Loading scouters" role="status" aria-busy="true">
		{#each [0, 1, 2] as placeholder (placeholder)}<div
				class="skeleton"
			></div>{/each}
	</div>
{:else}
	{#each people as person (person.id)}
		<div class="scouter-swipe" class:revealed={revealed === person.id}>
			<button
				class="list-row"
				type="button"
				onpointerdown={(event) => {
					swiped = false;
					if (!admin || !event.isPrimary || event.button !== 0) return;
					origin = { x: event.clientX, y: event.clientY };
					event.currentTarget.setPointerCapture(event.pointerId);
				}}
				onpointercancel={() => {
					origin = undefined;
				}}
				onpointerup={(event) => {
					const start = origin;
					origin = undefined;
					if (!admin || !start) return;
					const dx = event.clientX - start.x;
					if (
						Math.abs(dx) > 42 &&
						Math.abs(dx) > Math.abs(event.clientY - start.y)
					) {
						swiped = true;
						revealed = dx < 0 ? person.id : '';
					}
				}}
				onclick={(event) => {
					if (event.detail && swiped) return;
					if (!archived && revealed !== person.id) select(person);
				}}
			>
				<span class="text"><strong>{person.name}</strong></span>
			</button>
			{#if admin}
				<div class="row-actions">
					{#if !archived}<button
							type="button"
							aria-label={`Rename ${person.name}`}
							onclick={() => {
								renaming = person;
								name = person.name;
								error = '';
							}}><Icon name="edit" /></button
						>{/if}
					<button
						type="button"
						onclick={() => change(person)}
						aria-label={(archived ? 'Restore ' : 'Archive ') + person.name}
						><Icon name={archived ? 'unarchive' : 'archive'} /></button
					>
				</div>{/if}
		</div>
	{:else}<EmptyState
			title={archived ? 'No archived scouters' : 'No scouters found'}
		/>{/each}
{/if}
<Dialog
	open={adding || !!renaming}
	title={renaming ? 'Rename scouter' : 'Add scouter'}
	onclose={() => {
		renaming = undefined;
		adding = false;
		name = '';
	}}
>
	<TextField label="Name" bind:value={name} />
	{#snippet actions()}<Button
			disabled={saving || !name.trim()}
			onclick={() => change()}>{renaming ? 'Save name' : 'Add scouter'}</Button
		>{/snippet}
</Dialog>

<style>
	.scouter-swipe {
		position: relative;
		overflow: hidden;
		touch-action: pan-y;
		user-select: none;
	}
	.scouter-swipe .list-row {
		position: relative;
		z-index: 1;
		transition: transform 160ms ease;
	}
	.scouter-swipe .list-row {
		padding-inline-end: 92px;
	}
	.row-actions {
		position: absolute;
		inset: 0 6px 0 auto;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 3px;
	}
	.row-actions button {
		display: grid;
		place-items: center;
		width: 35px;
		height: 38px;
		background: transparent;
		color: inherit;
		border-radius: 6px;
	}
	.scouter-swipe.revealed .row-actions button:last-child {
		background: #793f3e;
	}

	.skeleton {
		height: 50px;
		margin: 8px 0;
	}
</style>
