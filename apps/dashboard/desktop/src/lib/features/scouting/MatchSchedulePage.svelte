<script lang="ts">
	import { page } from '$app/state';
	import WatchGroupsEditor from './watch-groups/WatchGroupsEditor.svelte';
	import SharedStrategySnapshot from '#lib/shared/workspace/SharedStrategySnapshot.svelte';
	import {
		localEventPartition,
		matchingWatchGroups,
		normalizeWatchGroups,
		watchColors,
		type WatchGroup,
	} from './watch-groups/model.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import RefreshButton from '#lib/shared/loading/RefreshButton.svelte';
	import DesktopMatchRow from './desktop/MatchRow.svelte';
	import {
		matchCardForecast,
		type MatchCardForecast,
	} from './desktop/matchForecast.ts';
	import { matchPredictionQuery } from '#lib/api/endpoints.ts';
	import {
		Button,
		IconButton,
		MultiSelect,
		SearchField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { onMount, tick, untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { ScheduledMatch, StationScouting } from '#lib/data/model.ts';
	import {
		breakLabel,
		matchBadge,
		matchDestination,
		matchLevelFilters,
		reportsLabel,
		scheduleRows,
	} from '#lib/features/scouting/schedule.ts';

	let {
		session,
		route,
		onaction,
		desktop: wide = false,
	}: FeaturePageProps = $props();
	const searchKey = 'search:scouting.matches';
	const assets = '/design-assets/match-schedule';

	const team = $derived(session.values[searchKey] ?? '');
	const roster = $derived(session.roster ?? []);
	const names = $derived(
		new Map(roster.map((entry) => [entry.number, entry.name])),
	);
	const schedule = $derived(
		session.schedule?.eventId === session.event?.id
			? session.schedule
			: undefined,
	);
	const watchScope = $derived(
		wide
			? localEventPartition(session.data.kind, session.user, session.event?.id)
			: null,
	);
	let loadedWatchScope = $state<string | null>(null);
	let watchGroups = $state<WatchGroup[]>([]);
	let selectedGroup = $state('');
	let watchNotice = $state('');
	const activeGroups = $derived(
		watchScope && watchScope === loadedWatchScope ? watchGroups : [],
	);
	$effect(() => {
		const scope = watchScope;
		untrack(() => {
			loadedWatchScope = scope;
			watchGroups = scope
				? normalizeWatchGroups(loadDraft(scope, 'watch-groups', []))
				: [];
			selectedGroup = '';
			watchNotice = '';
		});
	});
	function updateWatchGroups(groups: WatchGroup[]) {
		if (!watchScope || loadedWatchScope !== watchScope) return;
		watchGroups = normalizeWatchGroups(groups);
		if (!watchGroups.some((group) => group.id === selectedGroup))
			selectedGroup = '';
		watchNotice = saveDraft(watchScope, 'watch-groups', watchGroups) ?? '';
	}
	const watchFilter = $derived(
		activeGroups.find((group) => group.id === selectedGroup),
	);
	const rows = $derived(
		schedule
			? scheduleRows(schedule, {
					team,
					levels: session.scouting.matchLevels,
					names,
					watchedTeams:
						wide && watchFilter ? new Set(watchFilter.teams) : undefined,
				})
			: [],
	);
	let now = $state(Math.floor(Date.now() / 1000));
	let refreshing = $state(false);
	let failed = $state(false);
	let body: HTMLDivElement;
	let refreshingEvent: string | undefined;
	let forecasts = $state<Record<string, MatchCardForecast>>({});
	const current = $derived(
		schedule?.matches.find((match) => match.phase === 'in-progress'),
	);
	const next = $derived(
		session.matchStatus?.eventId === schedule?.eventId
			? schedule?.matches.find(
					(match) => match.key === session.matchStatus?.next?.key,
				)
			: undefined,
	);
	$effect(() => {
		const targets = [current, next].filter(
			(match): match is ScheduledMatch => !!match,
		);
		const eventId = schedule?.eventId;
		if (!eventId || !wide || session.data.kind !== 'api') return;
		let active = true;
		forecasts = {};
		for (const match of new Map(
			targets.map((item) => [item.key, item]),
		).values()) {
			if (
				match.phase === 'completed' ||
				match.red.length !== 3 ||
				match.blue.length !== 3
			)
				continue;
			void matchPredictionQuery(match.red, match.blue)
				.fn()
				.then((value) => {
					if (active)
						forecasts = {
							...forecasts,
							[match.key]: matchCardForecast(eventId, match.level, value),
						};
				})
				.catch(() => {});
		}
		return () => {
			active = false;
		};
	});

	async function refresh() {
		const eventId = session.event?.id;
		if (!eventId || (refreshing && eventId === refreshingEvent)) return;
		refreshingEvent = eventId;
		refreshing = true;
		failed = false;
		try {
			await Promise.all([session.loadSchedule(), session.refreshMatchStatus()]);
			if (refreshingEvent === eventId) now = Math.floor(Date.now() / 1000);
		} catch {
			if (refreshingEvent === eventId && session.event?.id === eventId)
				failed = true;
		} finally {
			if (refreshingEvent === eventId) refreshing = false;
		}
	}

	$effect(() => {
		if (session.event && !schedule) untrack(() => void refresh());
	});
	// A changed filter shows its results from the top.
	let filterKey: string | undefined;
	$effect(() => {
		const key = `${team}|${session.scouting.matchLevels.join(',')}|${selectedGroup}`;
		untrack(() => {
			if (filterKey !== undefined && key !== filterKey && body)
				body.scrollTop = 0;
			filterKey = key;
		});
	});

	const matchTitle = (match: ScheduledMatch) =>
		`${match.level === 'qualification' ? 'Qualification' : 'Elimination'} ${match.number}`;

	function open(match: ScheduledMatch, allowLive = false) {
		const destination =
			matchDestination(match) ??
			(allowLive && match.phase === 'in-progress' ? 'prediction' : null);
		if (!destination) return;
		onaction({
			type: 'navigation.open',
			route: destination === 'results' ? 'match.post.blue' : 'match.pre.blue',
			params: { match: match.key },
		});
	}

	onMount(() => {
		// The team-selected view starts filtered to the event's own team.
		if (route === 'scouting.matches.team' && !session.values[searchKey])
			session.values[searchKey] = String(session.event?.team ?? '');
		// Badges count down; refresh the clock every 30 seconds.
		const timer = setInterval(
			() => (now = Math.floor(Date.now() / 1000)),
			30_000,
		);
		void tick().then(() =>
			untrack(() => {
				const saved = session.scrolls[route];
				const focus = (page.shallow?.url ?? page.url).searchParams.get('focus');
				const focused =
					focus &&
					Array.from(
						body.querySelectorAll<HTMLElement>('[data-match-key]'),
					).find((el) => el.dataset.matchKey === focus);
				if (focused) focused.scrollIntoView({ block: 'start' });
				else if (saved !== undefined) body.scrollTop = saved;
				else
					body
						.querySelector<HTMLElement>('[data-phase="in-progress"]')
						?.scrollIntoView({ block: 'start' });
			}),
		);
		return () => clearInterval(timer);
	});
</script>

{#snippet station(entry: StationScouting, align: string, color: 'blue' | 'red')}
	<div class="station" style:align-items={align}>
		<span class="team">{entry.team}</span>
		<span class="scouter" class:unassigned={!entry.scouter}>
			{#if entry.submitted}<img
					src={`${assets}/check-${color}.svg`}
					width="18"
					height="18"
					alt="Submitted"
				/>{/if}{entry.scouter ?? 'Unassigned'}
		</span>
		{#if entry.externalReports > 0}<span class="reports"
				>{reportsLabel(entry.externalReports)}</span
			>{/if}
	</div>
{/snippet}

<section class="schedule-page">
	<div class="desktop-header">
		<div>
			<small>Event &amp; matches</small>
			<h1>Match schedule</h1>
		</div>
		<div class="header-buttons">
			{#if wide}
				{#key watchScope}<WatchGroupsEditor
						groups={activeGroups}
						{roster}
						onchange={updateWatchGroups}
						disabled={!watchScope}
					/>{/key}
				{#if watchScope && session.data.kind === 'api' && session.event}
					{#key watchScope}<SharedStrategySnapshot
							kind="watch-groups"
							id={session.event.id}
							label="watch groups"
							value={{
								id: session.event.id,
								eventId: session.event.id,
								groups: activeGroups,
							}}
							editable={session.user?.role === 'admin'}
							oncopy={(value) =>
								updateWatchGroups(
									normalizeWatchGroups((value as { groups?: unknown })?.groups),
								)}
						/>{/key}
				{/if}
			{/if}
			<Button disabled={refreshing} onclick={refresh}>Refresh</Button>
		</div>
	</div>
	<header>
		<IconButton
			variant="tertiary"
			label="Back"
			onclick={() => onaction({ type: 'navigation.back' })}
		>
			{#snippet icon()}<img
					src={`${assets}/back.svg`}
					width="20"
					height="20"
					alt=""
				/>{/snippet}
		</IconButton>
		<h1>Match Schedule</h1>
		<RefreshButton
			label="Refresh match schedule"
			{refreshing}
			onclick={refresh}
		/>
	</header>

	<!-- Filters stay put while the long schedule scrolls beneath them. -->
	<div class="filters">
		<div class="desktop-filter">
			<SearchField
				label="Filter by team or match"
				placeholder="Filter by team or match"
				bind:value={() => team, (value) => (session.values[searchKey] = value)}
			/>
		</div>
		<input
			class="team-filter"
			type="search"
			inputmode="numeric"
			placeholder="Filter by teams"
			aria-label="Filter by teams"
			value={team}
			oninput={(event) =>
				(session.values[searchKey] = event.currentTarget.value.replace(
					/\D/g,
					'',
				))}
		/>
		<div class="levels">
			<MultiSelect
				label="Match type"
				items={matchLevelFilters.map((value) => ({ value, label: value }))}
				bind:value={
					() => session.scouting.matchLevels,
					(value) => (session.scouting.matchLevels = value)
				}
			/>
		</div>
	</div>

	{#if wide && activeGroups.length}
		<div class="watch-filters" role="group" aria-label="Filter watch groups">
			<button aria-pressed={!selectedGroup} onclick={() => (selectedGroup = '')}
				>All groups</button
			>
			{#each activeGroups as group (group.id)}
				<button
					aria-pressed={selectedGroup === group.id}
					onclick={() =>
						(selectedGroup = selectedGroup === group.id ? '' : group.id)}
				>
					<span class="watch-dot" style:background={watchColors[group.color]}
					></span>{group.name}
				</button>
			{/each}
		</div>
	{/if}
	{#if watchNotice}<p class="notice" role="alert">{watchNotice}</p>{/if}
	<div
		class="schedule-body"
		data-layout-role="body"
		bind:this={body}
		onscroll={(event) =>
			(session.scrolls[route] = event.currentTarget.scrollTop)}
	>
		{#if failed}
			<p class="notice" role="alert">
				{schedule
					? 'Couldn’t refresh the schedule. Showing the last loaded matches.'
					: 'Couldn’t load the schedule.'}
			</p>
		{/if}

		{#if refreshing || (!schedule && session.event && !failed)}
			<SkeletonRows label="Loading match schedule" height={138} />
		{:else if failed && !schedule}
			<button class="schedule-retry" onclick={refresh}>Try again</button>
		{:else if !schedule?.matches.length}
			<div class="empty">
				<h2>No matches scheduled yet</h2>
				<p>The schedule appears here once the event publishes it.</p>
			</div>
		{:else if !rows.length}
			<div class="empty">
				<h2>
					{team ? `No matches with ${team}` : 'No matches with these filters'}
				</h2>
				<p>Try searching for another team or refining your filters</p>
				<Button
					variant="secondary"
					onclick={() => {
						session.values[searchKey] = '';
						session.scouting.matchLevels = [];
						selectedGroup = '';
					}}>Clear filters</Button
				>
			</div>
		{:else}
			{#each rows as row (row.kind === 'match' ? row.match.key : `break:${row.item.kind}`)}
				{#if row.kind === 'match'}
					{@const match = row.match}
					{@const destination = matchDestination(match)}
					<article
						class="match"
						data-match-key={match.key}
						data-phase={match.phase}
					>
						<div class="desktop-row">
							<DesktopMatchRow
								{match}
								eventId={schedule.eventId}
								teams={roster}
								selectedTeam={session.event?.team ?? undefined}
								ownNext={next?.key === match.key}
								prediction={forecasts[match.key]}
								onopen={() => open(match, true)}
								onteam={(number) =>
									onaction({ type: 'lookup.team', team: number })}
							/>
							{#if wide}
								{@const matching = matchingWatchGroups(match, activeGroups)}
								{#if matching.length}<div
										class="match-watch-groups"
										aria-label="Watched teams in match"
									>
										{#each matching as group (group.id)}
											<span style:--watch-color={watchColors[group.color]}
												><b>{group.name}</b> · {group.teams.join(', ')}</span
											>
										{/each}
									</div>{/if}
							{/if}
						</div>
						<button
							class="match-header"
							disabled={!destination}
							aria-label={`${matchTitle(match)}, ${matchBadge(match, now).toLowerCase()}`}
							onclick={() => open(match)}
						>
							<span class="title">{matchTitle(match)}</span>
							<span class="badge">{matchBadge(match, now)}</span>
							{#if destination === 'results'}<img
									class="trailing"
									src={`${assets}/chevron-right.svg`}
									width="24"
									height="24"
									alt=""
								/>{:else if destination === 'prediction'}<img
									class="trailing"
									src={`${assets}/chart.svg`}
									width="24"
									height="24"
									alt=""
								/>{/if}
						</button>
						<div class="alliance blue" aria-label="Blue alliance">
							{#each match.blueStations as entry, index (entry.team)}
								{@render station(
									entry,
									['flex-start', 'center', 'flex-end'][index]!,
									'blue',
								)}
							{/each}
						</div>
						<div class="alliance red" aria-label="Red alliance">
							{#each match.redStations as entry, index (entry.team)}
								{@render station(
									entry,
									['flex-start', 'center', 'flex-end'][index]!,
									'red',
								)}
							{/each}
						</div>
					</article>
				{:else}
					{@const label = breakLabel(row.item, schedule.matches)}
					<div class="break">
						<span class="title">{label.title}</span>
						<span class="detail">{label.detail}</span>
					</div>
				{/if}
			{/each}
		{/if}
	</div>
</section>

<style>
	.header-buttons {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.watch-filters {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 0 6px 10px;
	}
	.watch-filters button {
		display: flex;
		gap: 6px;
		align-items: center;
		color: inherit;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 6px;
		background: transparent;
		padding: 6px 9px;
	}
	.watch-filters button[aria-pressed='true'] {
		border-color: var(--mg-primary, #b59aff);
		background: var(--mg-control-selected, #373737);
	}
	.watch-dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	.match-watch-groups {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 5px 10px;
	}
	.match-watch-groups span {
		border-inline-start: 3px solid var(--watch-color);
		color: var(--watch-color);
		background: var(--mg-surface, #292929);
		padding: 3px 7px;
		border-radius: 4px;
		font-size: 11px;
	}

	.desktop-header,
	.desktop-filter,
	.desktop-row {
		display: none;
	}
	:global(.desktop-layout) .schedule-page {
		background: var(--mg-base, #171717);
	}
	:global(.desktop-layout) .desktop-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 26px 6px 8px;
		gap: 16px;
	}
	:global(.desktop-layout) .desktop-header small {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	:global(.desktop-layout) .desktop-header h1 {
		text-align: start;
		font:
			500 var(--mg-text-title-lg, 28px)/var(--mg-text-title-lg-lh, 36px) Roboto,
			sans-serif;
	}
	:global(.desktop-layout) .desktop-filter {
		display: block;
		width: min(300px, 48%);
	}
	:global(.desktop-layout) .desktop-row {
		display: block;
	}
	:global(.desktop-layout) .schedule-page > header,
	:global(.desktop-layout) .team-filter,
	:global(.desktop-layout) .match > .match-header,
	:global(.desktop-layout) .match > .alliance {
		display: none;
	}
	:global(.desktop-layout) .filters {
		flex-direction: row;
		align-items: center;
		padding: 8px 6px 16px;
	}
	:global(.desktop-layout) .schedule-body {
		padding: 0 6px 28px;
	}
	:global(.desktop-layout) .match {
		background: transparent;
		border-radius: 12px;
	}
	.schedule-retry {
		color: var(--mg-primary, #b59aff);
		padding: 12px;
	}
	.schedule-page {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: var(--mg-base, #1f1f1f);
		color: #e0e0e0;
	}
	header {
		display: grid;
		grid-template-columns: 44px 1fr 44px;
		align-items: center;
		padding: 12px 4px 0;
	}
	h1 {
		margin: 0;
		text-align: center;
		color: #e6e6e6;
		font:
			500 var(--mg-text-title-sm, 17px) / var(--mg-text-title-sm-lh, 24px)
				Roboto,
			sans-serif;
	}
	.filters {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 16px 26px 10px;
		position: relative;
		z-index: 1;
	}
	.schedule-body {
		flex: 1;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 0 26px calc(120px + env(safe-area-inset-bottom));
	}
	.team-filter {
		box-sizing: border-box;
		width: 100%;
		height: 44px;
		flex-shrink: 0;
		padding: 0 var(--space-3, 12px);
		border: 1px solid var(--mg-line-default, #666);
		border-radius: var(--mg-radius-control, 8px);
		background: var(--mg-field, rgba(0, 0, 0, 0.3));
		color: var(--mg-fg-primary, #e6e6e6);
		font:
			400 var(--mg-text-body, 15px) / var(--mg-text-body-lh, 22px) Roboto,
			sans-serif;
		appearance: none;
	}
	.team-filter::placeholder {
		color: var(--mg-fg-tertiary, #9a9a9a);
	}
	.team-filter::-webkit-search-cancel-button {
		filter: invert(0.7);
	}
	.levels {
		flex-shrink: 0;
	}
	.levels :global(.mg2-combo > label),
	.levels :global(.mg2-combo label:first-child) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.match {
		flex-shrink: 0;
		border-radius: 7px;
		overflow: clip;
		background: #292929;
	}
	.match-header {
		display: flex;
		align-items: center;
		gap: 7px;
		width: 100%;
		min-height: 44px;
		padding: 10px 8px 10px 10px;
		background: transparent;
		color: inherit;
		text-align: start;
	}
	.match-header:disabled {
		cursor: default;
		opacity: 1;
	}
	.title {
		font:
			500 14px/normal Heebo,
			sans-serif;
		color: #e0e0e0;
		white-space: nowrap;
	}
	.badge {
		padding: 7px;
		border-radius: 5px;
		background: #424242;
		color: #e0e0e0;
		font:
			500 10px/7px Heebo,
			sans-serif;
		letter-spacing: 0.4px;
		white-space: nowrap;
	}
	.trailing {
		margin-left: auto;
		flex-shrink: 0;
	}
	.alliance {
		display: flex;
		align-items: flex-start;
		padding: 10px;
	}
	.alliance.blue {
		background: #364077;
		--station-accent: #9ba6e5;
	}
	.alliance.red {
		background: #793f3e;
		--station-accent: #e59c9b;
	}
	.station {
		flex: 1 0 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
		font-family: Roboto, sans-serif;
	}
	.team {
		font-size: 18px;
		color: #e0e0e0;
	}
	.scouter,
	.reports {
		display: flex;
		align-items: center;
		gap: 1px;
		font-size: 12px;
		color: var(--station-accent);
		white-space: nowrap;
	}
	.scouter.unassigned {
		opacity: 0.7;
	}
	.break {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-shrink: 0;
		padding: 10px 8px 10px 10px;
		font-family: Heebo, sans-serif;
		font-weight: 500;
		white-space: nowrap;
	}
	.break .detail {
		font-size: 12px;
		color: #b4b4b4;
	}
	.empty {
		padding: 32px 10px;
		text-align: center;
	}
	.empty h2 {
		margin: 0 0 6px;
		font:
			500 17px/24px Roboto,
			sans-serif;
	}
	.empty p,
	.notice {
		margin: 0;
		color: #9a9a9a;
		font-size: 14px;
	}
</style>
