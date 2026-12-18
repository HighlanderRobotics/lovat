<script lang="ts">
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
		unarchiveScouter,
		scouterOverviewsQuery,
		type ScouterOverview,
		type ScouterReportInfo,
	} from '#lib/api/endpoints.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { queryCache } from '#lib/api/query.svelte.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { Scout } from '#lib/models/types.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import {
		listScouterDirectory,
		listScouterHistory,
		setDemoScouterArchived,
	} from './scouterProfiles.ts';

	let {
		session,
		archived,
		desktop = false,
		adding = $bindable(false),
		select,
	}: {
		session: FeaturePageProps['session'];
		archived: boolean;
		desktop?: boolean;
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

	const featured = $derived(people[0]);
	let history = $state<ScouterReportInfo[]>();
	let overviews = $state(new Map<string, ScouterOverview>());
	let restoring = $state(false);
	let restoringError = $state('');
	$effect(() => {
		const person = featured;
		const partition = session.user?.team + ':' + session.user?.email;
		if (!desktop || !person || !session.user?.team) return;
		let live = true;
		history = undefined;
		void listScouterHistory(session.data, person.id, partition)
			.then((rows) => {
				if (live) history = rows;
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	});

	async function restore(person: Scout) {
		if (!admin || !archived || restoring) return;
		restoring = true;
		restoringError = '';
		try {
			if (session.data.kind === 'api') {
				await unarchiveScouter(person.id);
				queryCache.clearAll();
			} else setDemoScouterArchived(person, false);
			await load();
		} catch {
			restoringError = 'Could not restore the scouter.';
		} finally {
			restoring = false;
		}
	}

	async function load() {
		const current = ++generation;
		loading = true;
		error = '';
		overviews = new Map();
		if (desktop && session.event && session.data.kind === 'api') {
			void scouterOverviewsQuery(archived)
				.fn()
				.then((rows) => {
					if (current === generation) {
						overviews = new Map(rows.map((row) => [row.scout.id, row]));
					}
				})
				.catch(() => {});
		}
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
		if (desktop) void session.event?.id;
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

{#if desktop}
	<div class="scout-tools">
		<div class="scout-search">
			<SearchField
				label={archived ? 'Search archived scouters' : 'Search scouters'}
				placeholder={archived ? 'Search archived scouters' : 'Search scouters'}
				bind:value={query}
			/>
		</div>
	</div>
	<div class="scout-columns">
		<section class="scout-panel">
			<h2>
				<Icon name="group" size={16} />{archived
					? 'Archived scouters'
					: 'Scouter directory'}
			</h2>
			{#if error && !adding}<p role="alert" class="notice">{error}</p>
				<Button variant="secondary" onclick={load}>Retry</Button>{/if}
			{#if loading}
				<div aria-label="Loading scouters" role="status" aria-busy="true">
					{#each [0, 1, 2] as placeholder (placeholder)}<div
							class="skeleton"
						></div>{/each}
				</div>
			{:else if people.length}
				<ul class="directory">
					{#each people as person (person.id)}
						<li>
							<button
								type="button"
								class="directory-row"
								onclick={() => select(person)}
							>
								<span class="directory-copy">
									<span>{person.name}</span>
									{#if overviews.has(person.id)}
										{@const overview = overviews.get(person.id)!}
										<span class="scout-meta"
											>{overview.totalMatches}
											{overview.totalMatches === 1
												? 'report'
												: 'reports'}{archived
												? ''
												: ' · Missed ' + overview.missedMatches}</span
										>
									{/if}
								</span><img
									src="/design-assets/111c6.svg"
									width="16"
									height="16"
									alt=""
								/>
							</button>
						</li>
					{/each}
				</ul>
			{:else if !error}
				<EmptyState
					title={archived && !query
						? 'No archived scouters'
						: 'No scouters found'}
				/>
			{/if}
		</section>
		{#if featured && !loading}
			<aside class="scout-panel">
				<h2>{archived ? 'Archived scouter' : 'Scouter profile'}</h2>
				<p class="featured-name">{featured.name}</p>
				{#if history}
					<p class="scout-meta">
						{history.length === 500 ? '500+' : history.length}
						{history.length === 1 ? 'report' : 'reports'}
					</p>
					{#if history[0]}<p class="latest">
							<span class="scout-meta">Latest report</span><br
							/>{history[0].matchIdentity.getShortLocalizedDescription()}
						</p>{/if}
				{/if}
				{#if restoringError}<p role="alert">{restoringError}</p>{/if}
				{#if archived && admin}<Button
						variant="secondary"
						disabled={restoring}
						onclick={() => {
							if (featured) void restore(featured);
						}}>Restore</Button
					>
				{:else}<Button
						variant="secondary"
						onclick={() => {
							if (featured) select(featured);
						}}>Open profile</Button
					>{/if}
			</aside>
		{/if}
	</div>
{:else}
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
	.directory {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.directory-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		gap: 10px;
		min-height: 48px;
		padding: 6px 12px;
		border-radius: var(--mg-radius-control, 8px);
		background: transparent;
		color: inherit;
		text-align: start;
	}
	.directory-row:hover {
		background: var(--mg-control-hover, #303030);
	}
	.directory-copy {
		display: grid;
		gap: 2px;
	}
	.directory-row span {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.featured-name {
		margin: 0 0 3px;
	}
	.scout-meta {
		margin: 0 0 8px;
	}
	.latest {
		padding-block: 8px;
		border-top: 1px solid var(--mg-line-subtle, #414141);
	}

	.skeleton {
		height: 50px;
		margin: 8px 0;
	}
</style>
