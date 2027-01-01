<script lang="ts">
	import {
		Button,
		Checkbox,
		MultiSelect,
		SearchField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { EventSchedule } from '#lib/data/model.ts';
	import {
		getTournamentMetricRanks,
		type MetricRanking,
	} from '#lib/api/endpoints.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import RefreshButton from '#lib/shared/loading/RefreshButton.svelte';
	import { officialMatchScores } from '#lib/features/team-lookup/public-results.ts';
	import { saveTextFile } from '#lib/download.ts';
	import {
		buildRows,
		columns,
		csv,
		defaultColumns,
		formatCell,
		MAX_COMPARE,
		MAX_VISIBLE_COLUMNS,
		officialColumns,
		orderRows,
		scoutingColumns,
		toggleTeam,
	} from './model.ts';
	import MetricTable from './MetricTable.svelte';
	import ComparisonCharts from './ComparisonCharts.svelte';

	let { session, onaction, desktop = false }: FeaturePageProps = $props();
	const eventId = $derived(session.event?.id);
	const canScout = $derived(
		session.data.kind === 'api' && !!eventId?.startsWith('2026'),
	);
	let visible = $state([...defaultColumns]);
	let search = $state('');
	let selected = $state<number[]>([]);
	let pin = $state(true);
	let sort = $state('rank'),
		ascending = $state(true);
	let refresh = $state(0);
	let schedule = $state<EventSchedule>();
	let scoutMetrics = $state<Record<string, MetricRanking[]>>({});
	let loading = $state(false),
		scoutLoading = $state(false);
	let error = $state(''),
		scoutError = $state(''),
		exportError = $state('');
	let loadedEvent: string | undefined;
	let requestedMetrics = $state<string[]>([]);
	const roster = $derived(session.roster ?? []);
	const result = $derived(
		buildRows(roster, session.standings, eventId ?? '', schedule, scoutMetrics),
	);
	const displayed = $derived(
		orderRows(result, sort, ascending, selected, pin, search),
	);
	const selectedRows = $derived(
		selected.flatMap((n) => result.find((r) => r.team.number === n) ?? []),
	);
	const availableColumns = $derived(canScout ? columns : officialColumns);
	const columnChoices = $derived(
		availableColumns.map((c) => ({
			value: c.id,
			label: c.label,
			disabled:
				visible.length >= MAX_VISIBLE_COLUMNS && !visible.includes(c.id),
		})),
	);
	const scoutChoices = $derived(
		visible
			.filter((c) => c.startsWith('scout:'))
			.map((c) => c.slice(6))
			.sort(),
	);
	const rosterReady = $derived(
		session.roster !== undefined && !session.rosterFailed,
	);

	function changeColumns(next: string[]) {
		visible = [...new Set(next)]
			.filter((id) => availableColumns.some((c) => c.id === id))
			.slice(0, MAX_VISIBLE_COLUMNS);
		if (sort !== 'team' && !visible.includes(sort)) {
			sort = 'team';
			ascending = true;
		}
	}
	function changeSort(id: string) {
		if (id === sort) ascending = !ascending;
		else {
			sort = id;
			ascending = id === 'team' || id === 'rank' || id === 'scoreSpread';
		}
	}
	function changeTeam(team: number) {
		selected = toggleTeam(selected, team);
	}

	$effect(() => {
		const event = eventId;
		const own = session.user?.team;
		const revision = session.dataRevision;
		refresh;
		let active = true;
		untrack(() => {
			// Clear old event/tenant data before any new request resolves.
			schedule = undefined;
			error = '';
			loading = false;
			if (loadedEvent !== event) {
				loadedEvent = event;
				selected =
					own != null && roster.some((t) => t.number === own) ? [own] : [];
				search = '';
				if (!canScout)
					changeColumns(visible.filter((c) => !c.startsWith('scout:')));
				requestedMetrics = [];
			}
			if (!event) return;
			loading = true;
			void session.data
				.listSchedule(event)
				.then((data) => {
					if (
						!active ||
						data.eventId !== event ||
						revision !== session.dataRevision ||
						event !== eventId
					)
						return;
					// Only the explicit mock adapter may use the bundled historic score fixtures.
					schedule =
						session.data.kind === 'mock'
							? {
									...data,
									matches: data.matches.map((match) => {
										if (match.phase !== 'completed' || match.scores)
											return match;
										const official = officialMatchScores(
											event,
											match.number,
											match.level,
										);
										return official
											? {
													...match,
													scores: {
														red: { score: official.red, auto: null },
														blue: { score: official.blue, auto: null },
													},
												}
											: match;
									}),
								}
							: data;
				})
				.catch(() => {
					if (active)
						error = 'Completed qualification scores could not be loaded.';
				})
				.finally(() => {
					if (active) loading = false;
				});
		});
		return () => {
			active = false;
		};
	});

	// Deliberate batch loading on user demand: no per-team history fanout.
	$effect(() => {
		const event = eventId;
		const ids = requestedMetrics;
		const revision = session.dataRevision;
		refresh;
		let active = true;
		untrack(() => {
			scoutMetrics = {};
			scoutError = '';
			scoutLoading = false;
			if (!event || !canScout || !ids.length) return;
			scoutLoading = true;
			void getTournamentMetricRanks(event, ids)
				.then((data) => {
					if (active && event === eventId && revision === session.dataRevision)
						scoutMetrics = data;
				})
				.catch(() => {
					if (active)
						scoutError =
							'Scout metrics could not be loaded for this event and source selection.';
				})
				.finally(() => {
					if (active) scoutLoading = false;
				});
		});
		return () => {
			active = false;
		};
	});
	const scoutPending = $derived(
		scoutChoices.join(',') !== requestedMetrics.join(','),
	);
	async function exportRows() {
		exportError = '';
		if (!eventId) return;
		try {
			await saveTextFile(
				`${eventId}-team-comparison.csv`,
				csv(displayed, visible),
			);
		} catch {
			exportError = 'Could not save the comparison CSV.';
		}
	}
</script>

<Page
	title="Team comparison"
	large={desktop}
	titleRowActions={desktop}
	back={() => onaction({ type: 'navigation.back' })}
>
	{#snippet actions()}
		<RefreshButton
			label="Refresh comparison"
			refreshing={loading || scoutLoading}
			onclick={() => {
				refresh++;
				void session.refreshEvent().catch(() => {});
			}}
		/>
	{/snippet}
	{#if !eventId}
		<EmptyState title="Select a tournament" />
	{:else if !rosterReady && !roster.length}
		<EmptyState title="Tournament roster unavailable" />
	{:else}
		<p class="summary">{session.event?.name} · {result.length} teams</p>
		{#if session.data.kind === 'mock'}<p class="notice">
				Preview data from historical event fixtures. Only completed
				qualifications in the preview are included.
			</p>{/if}
		{#if error}<p role="alert" class="notice">{error}</p>{/if}
		{#if !rosterReady && roster.length}<p role="alert" class="notice">
				Showing the last loaded roster. Refresh to retry.
			</p>{/if}
		{#if loading}<p role="status" class="notice">
				Loading qualification history…
			</p>{/if}
		<div class="toolbar">
			<div class="search">
				<SearchField
					label="Filter teams"
					placeholder="Team number or name"
					value={search}
					oninput={(event) => {
						search = event.currentTarget.value;
					}}
				/>
			</div>
			<div class="columns">
				<MultiSelect
					label={'Columns (' + visible.length + '/' + MAX_VISIBLE_COLUMNS + ')'}
					items={columnChoices}
					bind:value={() => visible, changeColumns}
					placeholder="Choose event metrics"
				/>
			</div>
			<div class="actions">
				<Checkbox
					label="Pin compared teams"
					checked={pin}
					onchange={() => {
						pin = !pin;
					}}
				/>
				<Button
					variant="secondary"
					disabled={!displayed.length ||
						loading ||
						scoutLoading ||
						scoutPending}
					onclick={exportRows}>Export CSV</Button
				>
			</div>
		</div>
		{#if canScout && scoutChoices.length}
			<div class="scout-toolbar">
				<p class="notice">
					Scout metrics use your configured source filters, restricted to this
					tournament. The API returns numeric aggregates, but not sample counts.
					Missing values are shown as —.
				</p>
				{#if scoutPending || scoutError}
					<Button
						variant="secondary"
						disabled={scoutLoading}
						onclick={() => {
							requestedMetrics = [...scoutChoices];
							refresh++;
						}}>Load selected scout metrics</Button
					>
				{/if}
				{#if scoutLoading}<p role="status">Loading scout metrics…</p>{/if}
				{#if scoutError}<p role="alert">{scoutError}</p>{/if}
			</div>
		{/if}
		{#if exportError}<p role="alert">{exportError}</p>{/if}
		<p class="notice">
			Official alliance results describe all three robots, not individual
			contributions. Last 4 is the four latest completed qualification
			appearances (or fewer); the counts beneath values show known / eligible
			results. A tie earns half a win. — means unavailable.
		</p>
		<MetricTable
			rows={displayed}
			{visible}
			{sort}
			{ascending}
			{selected}
			onsort={changeSort}
			ontoggle={changeTeam}
			onteam={(team) => onaction({ type: 'lookup.team', team })}
		/>
		<div class="compare-heading">
			<h2>Compare teams ({selectedRows.length}/{MAX_COMPARE})</h2>
			{#if selected.length}
				<Button
					variant="tertiary"
					onclick={() => {
						selected = [];
					}}>Clear selection</Button
				>
			{/if}
		</div>
		<div class="selection">
			{#each selectedRows as row (row.team.number)}
				<div class="selected-card">
					<div class="card-title">
						<strong>{row.team.number}</strong><Button
							variant="tertiary"
							onclick={() => changeTeam(row.team.number)}>Remove</Button
						>
					</div>
					<span class="name">{row.team.name}</span>
					<div class="readings">
						<span
							>Overall <b
								>{formatCell('allianceScore', row.cells.allianceScore.value)}</b
							><small
								>{row.cells.allianceScore.samples}/{row.cells.allianceScore
									.eligible} known</small
							></span
						>
						<span
							>Last 4 <b
								>{formatCell('recentScore', row.cells.recentScore.value)}</b
							><small
								>{row.cells.recentScore.samples}/{row.cells.recentScore
									.eligible} known</small
							></span
						>
						<span
							>Change <b
								>{formatCell('scoreChange', row.cells.scoreChange.value)}</b
							></span
						>
					</div>
				</div>
			{:else}<p class="notice">
					Choose teams in the table to compare their latest qualification
					results.
				</p>{/each}
		</div>
		<ComparisonCharts
			rows={result}
			{selected}
			available={[
				...officialColumns.map((c) => c.id),
				...scoutingColumns
					.filter(
						(c) =>
							visible.includes(c.id) &&
							Object.hasOwn(scoutMetrics, c.id.slice(6)),
					)
					.map((c) => c.id),
			]}
		/>
	{/if}
</Page>

<style>
	.summary {
		color: var(--mg-fg-secondary, #b7b7b7);
		margin: 0 0 12px;
	}
	.toolbar {
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
		align-items: flex-end;
		margin-bottom: 8px;
	}
	.search {
		flex: 1 1 210px;
		min-width: 0;
	}
	.columns {
		flex: 1 1 245px;
		min-width: 0;
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.scout-toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.scout-toolbar p {
		flex: 1 1 320px;
	}
	.compare-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-top: 18px;
	}
	.selection {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 205px), 1fr));
		gap: 12px;
	}
	.selected-card {
		padding: 10px;
		border: 1px solid var(--mg-line-edge, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #292929);
		min-width: 0;
	}
	.card-title {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.name {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.readings {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 4px;
		margin-top: 10px;
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	.readings b {
		display: block;
		font-size: 17px;
		font-weight: 500;
	}
	.readings small {
		font-size: 10px;
	}
</style>
