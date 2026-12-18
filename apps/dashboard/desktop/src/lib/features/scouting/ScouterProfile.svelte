<script lang="ts">
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import {
		Button,
		Dialog,
		IconButton,
		SearchField,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import {
		archiveScouter,
		renameScouter,
		unarchiveScouter,
		type ScouterReportInfo,
	} from '#lib/api/endpoints.ts';
	import { queryCache } from '#lib/api/query.svelte.ts';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Icon from '#lib/components/Icon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { Scout } from '#lib/models/types.ts';
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import Page from '#lib/shared/workspace/Page.svelte';
	import ScoutingDesktop from './desktop/ScoutingDesktop.svelte';
	import ScouterActionIcon from './ScouterActionIcon.svelte';
	import {
		listScouterDirectory,
		listScouterHistory,
		saveDemoScouterName,
		setDemoScouterArchived,
	} from './scouterProfiles.ts';

	let { session, onaction, desktop = false }: FeaturePageProps = $props();
	const params = $derived((page.shallow?.url ?? page.url).searchParams);
	const id = $derived(params.get('scouter') ?? '');
	const archiveOrigin = $derived(params.get('archived') === 'true');
	const admin = $derived(session.user?.role === 'admin');
	let profile = $state<Scout>(),
		archived = $state(false);
	let reports = $state<ScouterReportInfo[]>([]),
		query = $state('');
	let loading = $state(true),
		error = $state(''),
		historyError = $state('');
	let modal = $state<'rename' | 'archive'>();
	let draft = $state(''),
		saving = $state(false),
		mutationError = $state('');
	let generation = 0;
	const dateFormat = new Intl.DateTimeFormat(undefined, {
		dateStyle: 'medium',
	});
	const rows = $derived(
		reports.filter((r) =>
			[
				r.teamNumber,
				r.matchIdentity.getShortLocalizedDescription(),
				r.matchIdentity.localizedTournament,
			]
				.join(' ')
				.toLowerCase()
				.includes(query.trim().toLowerCase()),
		),
	);

	async function load() {
		const request = ++generation;
		const key = id;
		const data = session.data;
		const first = archiveOrigin;
		loading = true;
		error = historyError = '';
		profile = undefined;
		reports = [];
		try {
			if (!key || !session.user?.team) throw new Error('Scouter not found.');
			const known = (await listScouterDirectory(data, first)).find(
				(s) => s.id === key,
			);
			if (request !== generation) return;
			const person =
				known ??
				(await listScouterDirectory(data, !first)).find((s) => s.id === key);
			if (request !== generation) return;
			if (!person) throw new Error('Scouter not found.');
			profile = person;
			archived = known ? first : !first;
			try {
				const history = await listScouterHistory(
					data,
					key,
					`${session.user?.team}:${session.user?.email}`,
				);
				if (request === generation) reports = history;
			} catch (e) {
				if (request === generation)
					historyError =
						e instanceof Error ? e.message : 'Could not load reports.';
			}
		} catch (e) {
			if (request === generation)
				error = e instanceof Error ? e.message : 'Could not load the scouter.';
		} finally {
			if (request === generation) loading = false;
		}
	}
	$effect(() => {
		void id;
		void archiveOrigin;
		void session.dataRevision;
		void session.user?.team;
		untrack(() => {
			query = '';
			modal = undefined;
			saving = false;
			mutationError = '';
			void load();
		});
		return () => {
			generation++;
		};
	});

	function openModal(value: 'rename' | 'archive') {
		if (!profile || !admin || saving) return;
		draft = profile.name;
		mutationError = '';
		modal = value;
	}
	async function update(operation: 'rename' | 'archive' | 'restore') {
		const person = profile;
		if (!admin || !person || saving) return;
		const label = draft.trim();
		if (
			operation === 'rename' &&
			(!label || label === person.name || label.length > 200)
		)
			return;
		const request = generation;
		saving = true;
		mutationError = '';
		try {
			if (operation === 'rename') {
				if (session.data.kind === 'api') await renameScouter(person.id, label);
				else saveDemoScouterName(person.id, label);
				if (request === generation) profile = { ...person, name: label };
			} else {
				const next = operation === 'archive';
				if (session.data.kind === 'api')
					await (next ? archiveScouter : unarchiveScouter)(person.id);
				else setDemoScouterArchived(person, next);
				if (request === generation) archived = next;
			}
			if (session.data.kind === 'api') queryCache.clearAll();
			if (request === generation) modal = undefined;
		} catch (e) {
			if (request === generation)
				mutationError =
					e instanceof Error ? e.message : 'Could not update the scouter.';
		} finally {
			if (request === generation) saving = false;
		}
	}
	function back() {
		if ((page.state.dashboardHistory ?? []).length)
			onaction({ type: 'navigation.back' });
		else
			onaction({
				type: 'navigation.open',
				route: archiveOrigin ? 'scouting.archived' : 'scouting.scouters',
				replace: true,
			});
	}
	function openReport(report: ScouterReportInfo) {
		onaction({
			type: 'navigation.open',
			route: 'raw.overview',
			params: { report: report.reportId, team: String(report.teamNumber) },
		});
	}
	function reportDate(value?: string | null) {
		if (!value) return '';
		const date = new Date(value);
		return Number.isFinite(date.getTime()) ? dateFormat.format(date) : '';
	}
</script>

{#snippet profileActions()}
	{#if profile && admin}
		<IconButton
			label="Rename scouter"
			variant="tertiary"
			disabled={saving}
			onclick={() => openModal('rename')}
		>
			{#snippet icon()}<ScouterActionIcon action="rename" />{/snippet}
		</IconButton>
		<IconButton
			label={archived ? 'Restore scouter' : 'Archive scouter'}
			variant="tertiary"
			disabled={saving}
			onclick={() => (archived ? void update('restore') : openModal('archive'))}
		>
			{#snippet icon()}<ScouterActionIcon
					action={archived ? 'restore' : 'archive'}
				/>{/snippet}
		</IconButton>
	{/if}
{/snippet}

{#if desktop}
	<ScoutingDesktop
		title={profile
			? profile.name + (archived ? ' · Archived' : '')
			: 'Scouter profile'}
		active="Scouters"
		{onaction}
		actions={profileActions}
	>
		<div class="scout-tools">
			<div class="scout-search">
				<SearchField
					label="Search reports"
					placeholder="Search reports"
					bind:value={query}
				/>
			</div>
		</div>
		<div class="scout-columns">
			<section class="scout-panel">
				<h2><Icon name="description" size={16} />All reports</h2>
				{#if mutationError && !modal}<p role="alert" class="notice">
						{mutationError}
					</p>{/if}
				{#if error || historyError}
					<p role="alert" class="notice">{error || historyError}</p>
					<Button variant="secondary" onclick={load}>Retry</Button>
				{:else if loading}<SkeletonRows label="Loading reports" />
				{:else if rows.length}
					{#if reports.length === 500}<p role="status" class="notice">
							Showing the latest 500 reports.
						</p>{/if}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users can scroll this named region.) -->
					<div
						class="scout-table-scroll"
						tabindex="0"
						role="region"
						aria-label="Scouter report history"
					>
						<table class="scout-table">
							<thead
								><tr
									>{#each ['Match', 'Team', 'Event', 'Flag'] as column (column)}<th
											scope="col">{column}</th
										>{/each}</tr
								></thead
							>
							<tbody>
								{#each rows as report (report.reportId)}
									<tr>
										<td
											><button
												class="scout-link"
												onclick={() => openReport(report)}
												aria-label={'Open ' +
													report.matchIdentity.getShortLocalizedDescription() +
													' report for team ' +
													report.teamNumber}
												>{report.matchIdentity.getShortLocalizedDescription()}</button
											></td
										>
										<td>{report.teamNumber}</td>
										<td>{report.matchIdentity.localizedTournament}</td>
										<td
											>{#if report.flagged}<span
													class="report-flag"
													role="img"
													aria-label="Flagged report"
													><Icon name="flag" size={18} fill /></span
												>{:else}—{/if}</td
										>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{:else}<EmptyState
						title={query.trim() ? 'No matching reports' : 'No reports yet'}
					/>{/if}
			</section>
		</div>
	</ScoutingDesktop>
{:else}
	<Page
		title={profile
			? profile.name + (archived ? ' · Archived' : '')
			: 'Scouter profile'}
		{back}
		centeredActions
		contentInset={5}
		actions={profileActions}
	>
		{#if error}<p role="alert" class="notice">{error}</p>
			<Button variant="secondary" onclick={load}>Retry</Button>
		{:else}
			<h2>All reports</h2>
			<SearchField
				label="Search reports"
				placeholder="Search reports"
				bind:value={query}
			/>
			{#if mutationError && !modal}<p role="alert" class="notice">
					{mutationError}
				</p>{/if}
			{#if loading}<SkeletonRows label="Loading reports" />
			{:else if historyError}
				<p role="alert" class="notice">{historyError}</p>
				<Button variant="secondary" onclick={load}>Retry</Button>
			{:else}
				{#if reports.length === 500}<p role="status" class="notice">
						Showing the latest 500 reports.
					</p>{/if}
				{#each rows as report (report.reportId)}
					{@const date = reportDate(report.startTime)}
					<button
						type="button"
						class="list-row"
						onclick={() =>
							onaction({
								type: 'navigation.open',
								route: 'raw.overview',
								params: {
									report: report.reportId,
									team: String(report.teamNumber),
								},
							})}
					>
						<span class="text">
							<strong
								>{report.teamNumber} in {report.matchIdentity.getShortLocalizedDescription()}</strong
							>
							<small
								>{report.matchIdentity.localizedTournament}{date
									? ' · ' + date
									: ''}</small
							>
						</span>
						{#if report.flagged}
							<span
								class="report-flag"
								role="img"
								aria-label="Flagged report"
								title="Flagged report"
							>
								<Icon name="flag" size={18} fill />
							</span>
						{/if}
						<img src="/design-assets/111c6.svg" width="16" height="16" alt="" />
					</button>
				{:else}<EmptyState
						title={query.trim() ? 'No matching reports' : 'No reports yet'}
					/>{/each}
			{/if}
		{/if}
	</Page>
{/if}

<Dialog
	open={!!modal}
	title={modal === 'rename'
		? 'Rename scouter'
		: `Archive ${profile?.name ?? 'scouter'}?`}
	onclose={() => {
		if (!saving) {
			modal = undefined;
			mutationError = '';
		}
	}}
>
	{#if modal === 'rename'}<TextField label="Name" bind:value={draft} />
	{:else if modal === 'archive'}<p>
			{profile?.name} won’t be available for new assignments. Their reports stay visible,
			and you can restore them later.
		</p>{/if}
	{#if mutationError}<p role="alert" class="notice">{mutationError}</p>{/if}
	{#snippet actions()}
		<Button
			variant="secondary"
			disabled={saving}
			onclick={() => (modal = undefined)}>Cancel</Button
		>
		<Button
			disabled={saving ||
				(modal === 'rename' &&
					(!draft.trim() ||
						draft.trim().length > 200 ||
						draft.trim() === profile?.name))}
			onclick={() => {
				if (modal) void update(modal);
			}}>{modal === 'rename' ? 'Rename' : 'Archive'}</Button
		>
	{/snippet}
</Dialog>

<style>
	.report-flag {
		display: flex;
		color: var(--mg-danger, #ff9d9d);
		flex: none;
	}

	h2 {
		margin: 0 0 8px;
	}
</style>
