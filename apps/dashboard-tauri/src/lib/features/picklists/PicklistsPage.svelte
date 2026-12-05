<script lang="ts">
	import {
		Button,
		Dialog,
		TextField,
		SearchField,
		EmptyState,
		IconButton,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import { picklistWeights } from '#lib/metrics.ts';
	import { downloadText, csvCell } from '#lib/shared/workspace/storage.ts';
	import { copy } from '#lib/features/forms/domain.ts';
	let { session, route, onaction }: FeaturePageProps = $props();
	const store = $derived(session.picklists),
		current = $derived(store.picklist),
		admin = $derived(session.user?.role === 'admin'),
		library = $derived(['picklists.list', 'picklists.empty'].includes(route)),
		editing = $derived(route === 'picklists.create'),
		teamPage = $derived(route === 'picklists.team');
	let query = $state(''),
		name = $state(''),
		weights = $state<Record<string, number>>({}),
		error = $state(''),
		notice = $state(''),
		busy = $state(false),
		settings = $state(false),
		confirmation = $state<'unlock' | 'reset' | 'delete' | null>(null),
		dragged = $state<number>();
	const rows = $derived(
		store.picklists.filter((item) =>
			item.name.toLowerCase().includes(query.toLowerCase()),
		),
	);
	const back = () => onaction({ type: 'navigation.back' });
	async function run(fn: () => void | Promise<void>) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await fn();
		} catch (e) {
			error =
				e instanceof Error
					? e.message
					: 'Could not save. Your draft has been kept.';
		} finally {
			busy = false;
		}
	}
	function create() {
		name = '';
		weights = {};
		store.editingPicklist = false;
		onaction({ type: 'navigation.open', route: 'picklists.create' });
	}
	function choose(id: string) {
		void run(async () => {
			store.picklistId = id;
			await store.loadSelected(session.data);
			onaction({
				type: 'navigation.open',
				route: store.picklist?.unlocked
					? 'picklists.unlocked'
					: 'picklists.detail',
				params: { list: id },
			});
		});
	}
	const teamName = (number: number) =>
		session.roster?.find((team) => team.number === number)?.name ??
		`Team ${number}`;
	const shown = (value: number | undefined) =>
		value === undefined
			? '—'
			: value.toLocaleString(undefined, { maximumFractionDigits: 2 });
	function exportList() {
		if (!current) return;
		downloadText(
			'picklist.csv',
			[
				['Rank', 'Team', 'Name', 'Score'].map(csvCell).join(','),
				...current.teams.map((number, index) =>
					[index + 1, number, teamName(number), current.scores?.[number] ?? '']
						.map(csvCell)
						.join(','),
				),
			].join('\r\n'),
			'text/csv',
		);
	}
</script>

<Page
	title={library
		? 'Picklists'
		: editing
			? store.editingPicklist
				? 'Edit Picklist'
				: 'Create Picklist'
			: teamPage
				? String(store.picklistTeam)
				: (current?.name ?? 'Picklist')}
	large={library}
	back={library ? undefined : back}
>
	{#snippet actions()}{#if library && admin}<IconButton
				label="Create picklist"
				variant="tertiary"
				onclick={create}
				>{#snippet icon()}<img
						src="/design-assets/6a11d.svg"
						width="20"
						height="20"
						alt=""
					/>{/snippet}</IconButton
			>{:else if !editing && current}<IconButton
				label="Picklist settings"
				variant="tertiary"
				onclick={() => (settings = true)}
				>{#snippet icon()}<span
						class="material-symbols-outlined"
						aria-hidden="true">settings</span
					>{/snippet}</IconButton
			>{/if}{/snippet}
	{#if error}<p role="alert" class="notice danger">
			{error}
		</p>{/if}{#if notice}<p role="status" class="notice">{notice}</p>{/if}
	{#if library}
		<SearchField
			label="Search picklists"
			placeholder="Search picklists"
			bind:value={query}
		/>{#each rows as item}<button
				class="list-row"
				onclick={() => choose(item.id)}
				><span class="text"
					><strong>{item.name}</strong><small>{item.byline}</small></span
				><img
					src="/design-assets/111c6.svg"
					width="16"
					height="16"
					alt=""
				/></button
			>{/each}{#if !rows.length}<EmptyState
				title={query ? 'No matching picklists' : 'No picklists yet'}
				body={admin
					? 'Create a picklist to compare your event teams.'
					: 'Picklists shared with your team appear here.'}
			/>{/if}
	{:else if editing}
		{#if !admin}<EmptyState
				title="Read-only access"
				body="An Admin creates or changes picklists."
			/>{:else}<div class="fields">
				<TextField label="Name" bind:value={name} maxlength={200} />
				<h2>Metric weights</h2>
				{#each picklistWeights as metric}<label class="weight"
						><span>{metric.localizedName}</span><input
							type="range"
							min="0"
							max="10"
							step="1"
							aria-label={metric.localizedName}
							value={weights[metric.localizedName] ?? 3}
							oninput={(e) =>
								(weights = {
									...weights,
									[metric.localizedName]: Number(e.currentTarget.value),
								})}
						/><output>{weights[metric.localizedName] ?? 3}</output></label
					>{/each}
			</div>{/if}
	{:else if teamPage && current}
		<h2>{store.picklistTeam} - {teamName(store.picklistTeam)}</h2>
		<div class="card">
			<strong
				>Weighted score: {shown(current.scores?.[store.picklistTeam])}</strong
			>
			<p class="notice">
				Score uses the selected weights and available scouting observations.
			</p>
		</div>
		{#if current.contributions?.find((row) => row.teamNumber === store.picklistTeam)}{#each current.contributions.find((row) => row.teamNumber === store.picklistTeam)?.zScoresWeighted ?? [] as item}<div
					class="list-row"
				>
					<span class="text"><strong>{item.type}</strong></span><span
						>{shown(item.result)}</span
					>
				</div>{/each}{:else}<p class="notice">
				Per-metric contribution details are unavailable for this snapshot.
			</p>{/if}<Button
			variant="secondary"
			onclick={() =>
				onaction({ type: 'lookup.team', team: store.picklistTeam })}
			>Open Team Lookup</Button
		>
	{:else if current}
		<p class="notice">
			{current.unlocked ? 'Manual order' : 'Weighted order'} · {current.shared
				? 'Shared with team'
				: 'On this device'}{!admin ? ' · Read-only' : ''}
		</p>
		<table>
			<thead
				><tr
					><th>Rank</th><th>Team</th><th>Score</th
					>{#if current.unlocked && admin}<th>Move</th>{/if}</tr
				></thead
			><tbody
				>{#each current.teams as number, index (number)}<tr
						draggable={!!current.unlocked && admin}
						ondragstart={() => (dragged = number)}
						ondragover={(e) => {
							if (admin && current.unlocked) e.preventDefault();
						}}
						ondrop={() => {
							if (admin && dragged) {
								store.moveTeam(dragged, number);
								store.persist();
							}
							dragged = undefined;
						}}
						onkeydown={(e) => {
							if (
								admin &&
								current.unlocked &&
								e.altKey &&
								['ArrowUp', 'ArrowDown'].includes(e.key)
							) {
								e.preventDefault();
								const target =
									current.teams[index + (e.key === 'ArrowUp' ? -1 : 1)];
								if (target !== undefined) store.moveTeam(number, target);
							}
						}}
						tabindex={current.unlocked && admin ? 0 : undefined}
						><td>{index + 1}</td><td
							><button
								class="team-button"
								onclick={() => {
									store.picklistTeam = number;
									onaction({
										type: 'navigation.open',
										route: 'picklists.team',
									});
								}}>{number}<small>{teamName(number)}</small></button
							></td
						><td>{shown(current.scores?.[number])}</td
						>{#if current.unlocked && admin}<td
								><button
									aria-label={`Move ${number} up`}
									disabled={index === 0}
									onclick={() =>
										store.moveTeam(number, current.teams[index - 1])}>↑</button
								><button
									aria-label={`Move ${number} down`}
									disabled={index === current.teams.length - 1}
									onclick={() =>
										store.moveTeam(number, current.teams[index + 1])}>↓</button
								></td
							>{/if}</tr
					>{/each}</tbody
			>
		</table>
		{#if !current.teams.length}<EmptyState
				title="No team data"
				body="Teams appear when observations are available for this event."
			/>{/if}{#if current.unlocked && admin}<Button
				disabled={busy}
				onclick={() =>
					run(async () => {
						await store.saveOrder(session.data, session.user?.role);
						notice = 'Order saved';
					})}>Save order</Button
			>{/if}
	{:else}<EmptyState
			title="Picklist unavailable"
			body="It may have been removed or is no longer shared."
		/>{/if}
	{#snippet footer()}{#if editing && admin}<Button
				disabled={busy}
				onclick={() =>
					run(async () => {
						if (!name.trim()) throw new Error('Enter a picklist name.');
						store.weights = weights;
						if (store.editingPicklist && current) {
							current.name = name.trim();
							current.weights = copy(weights);
						} else store.addPicklist(name.trim());
						store.persist();
						await store.analyze(session.data);
						store.persist();
						onaction({ type: 'navigation.open', route: 'picklists.detail' });
					})}
				>{store.editingPicklist ? 'Save changes' : 'Create Picklist'}</Button
			>{/if}{/snippet}
</Page>
<Dialog bind:open={settings} title="Picklist settings"
	>{#if current}<div class="fields">
			{#if admin}<Button
					variant="secondary"
					onclick={() => {
						if (session.data.kind === 'api' && current.source !== 'local')
							store.addPicklist(current.name + ' copy', true);
						name = store.picklist!.name;
						weights = copy(store.picklist!.weights);
						store.editingPicklist = true;
						settings = false;
						onaction({ type: 'navigation.open', route: 'picklists.create' });
					}}
					>{session.data.kind === 'api' && current.source !== 'local'
						? 'Edit a local copy'
						: 'Edit weights and name'}</Button
				><Button
					variant="secondary"
					onclick={() => {
						settings = false;
						confirmation = current.unlocked ? 'reset' : 'unlock';
					}}
					>{current.unlocked
						? 'Reset to weighted order'
						: 'Unlock Picklist'}</Button
				><Button
					variant="secondary"
					onclick={() =>
						run(async () => {
							await store.share(session.data, session.user?.role);
							notice = 'Shared with team';
							settings = false;
						})}>Share with team</Button
				><Button
					variant="secondary"
					onclick={() => {
						store.addPicklist(current.name + ' copy', true);
						store.persist();
						settings = false;
					}}>Duplicate</Button
				><Button
					variant="danger"
					disabled={current.source === 'shared' || current.source === 'mutable'}
					onclick={() => {
						settings = false;
						confirmation = 'delete';
					}}>Delete picklist</Button
				>{/if}<Button variant="secondary" onclick={exportList}
				>Export CSV</Button
			>
		</div>{/if}{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (settings = false)}>Done</Button
		>{/snippet}</Dialog
>
<Dialog
	open={!!confirmation}
	onclose={() => (confirmation = null)}
	title={confirmation === 'unlock'
		? 'Unlock picklist?'
		: confirmation === 'reset'
			? 'Reset manual order?'
			: 'Delete picklist?'}
	><p>
		{confirmation === 'unlock'
			? 'This freezes the current weighted order into a manually editable snapshot.'
			: confirmation === 'reset'
				? 'Your manual changes will be replaced by the current weighted order.'
				: 'This removes this local picklist.'}
	</p>
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (confirmation = null)}>Cancel</Button
		><Button
			onclick={() =>
				run(async () => {
					if (!admin) throw new Error('Read-only access.');
					if (current) {
						if (confirmation === 'unlock') {
							if (session.data.kind === 'api' && current.source === 'shared')
								store.addPicklist(current.name + ' manual', true);
							store.picklist!.unlocked = true;
						}
						if (confirmation === 'reset') {
							await store.analyze(session.data);
							store.resetOrder();
						}
						if (confirmation === 'delete')
							store.picklists = store.picklists.filter(
								(item) => item.id !== current.id,
							);
						store.persist();
						onaction({
							type: 'navigation.open',
							route:
								confirmation === 'delete'
									? 'picklists.list'
									: current.unlocked
										? 'picklists.unlocked'
										: 'picklists.detail',
						});
					}
					confirmation = null;
				})}
			>{confirmation === 'unlock'
				? 'Unlock'
				: confirmation === 'reset'
					? 'Reset'
					: 'Delete'}</Button
		>{/snippet}</Dialog
>

<style>
	.weight {
		display: grid;
		grid-template-columns: minmax(100px, 1fr) 120px 24px;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	.weight input {
		accent-color: var(--mg-primary, #b59aff);
		width: 100%;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: start;
		font:
			400 14px/20px Roboto,
			sans-serif;
	}
	th,
	td {
		text-align: start;
		padding: 10px 6px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	th {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-weight: 400;
	}
	.team-button {
		display: grid;
		gap: 3px;
		min-height: 44px;
		min-width: 90px;
		text-align: start;
		padding: 0;
		background: transparent;
		color: inherit;
	}
	td > button {
		background: transparent;
		color: inherit;
		min-width: 32px;
		min-height: 44px;
	}
	.fields {
		display: grid;
		gap: 14px;
	}
	tr[draggable='true'] {
		cursor: grab;
	}
</style>
