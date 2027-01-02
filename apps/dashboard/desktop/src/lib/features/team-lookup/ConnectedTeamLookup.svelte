<script lang="ts">
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import MetricDetail from './MetricDetail.svelte';
	import BreakdownDetail from './BreakdownDetail.svelte';
	import {
		getTournamentMetricRanks,
		type MetricRanking,
	} from '#lib/api/endpoints.ts';
	import { motionDuration } from '#lib/shared/motion/duration.ts';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	import { fly, slide } from 'svelte/transition';
	import TeamMatchSchedule from '#lib/features/scouting/TeamMatchSchedule.svelte';
	import {
		getOverviewStatistics,
		type OverviewStatistics,
	} from '#lib/api/endpoints.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import {
		Button,
		TextArea,
		Dialog,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import { IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	import LookupSourceSelect from './LookupSourceSelect.svelte';
	import Segments from '#lib/features/team-lookup/Segments.svelte';
	import MetricHistoryChart from '#lib/features/team-lookup/MetricHistoryChart.svelte';
	import FavoriteTeamButton from './FavoriteTeamButton.svelte';
	import TeamLookupPage from './TeamLookupPage.svelte';
	import DesktopLookupOverview from './desktop/OverviewLayout.svelte';
	import ScoreDistribution from './desktop/ScoreDistribution.svelte';
	import WorkspaceHeader from './desktop/WorkspaceHeader.svelte';
	import MetricCards from './desktop/MetricCards.svelte';
	import Sparkline from './desktop/Sparkline.svelte';
	import BreakdownGrid from './desktop/BreakdownGrid.svelte';
	import type { MetricGroup } from './desktop/metric-cards';
	import { SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import ScheduleSnapshot from './desktop/ScheduleSnapshot.svelte';
	import {
		readWorkspaceForms,
		demoPitFormId,
		samplePitForm,
		stagingPitPreview,
		workspaceLookup,
	} from './workspaceForms.ts';
	import type { FormDefinition } from '#lib/features/forms/domain.ts';
	import { qualificationRecord } from './qualificationRecord.ts';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import { metricCategories, breakdowns, formatMetric } from '#lib/metrics.ts';
	import {
		categoryMetricsQuery,
		breakdownMetricsQuery,
		notesQuery,
		metricDetailsQuery,
		breakdownDetailsQuery,
		updateNote,
		type CategoryMetrics,
		type BreakdownMetrics,
		type Note,
		type MetricDetails,
		type BreakdownDetailsReport,
	} from '#lib/api/endpoints.ts';
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const params = $derived((page.shallow?.url ?? page.url).searchParams),
		number = $derived(Number(params.get('team') ?? session.teamLookup.team)),
		item = $derived(params.get('item') ?? ''),
		team = $derived(
			session.roster?.find((t) => t.number === number) ?? {
				number,
				name: 'Team',
				branding: {},
			},
		);
	let record = $state<string | null>(null);
	const standing = $derived(
		session.standings.find(
			(row) => row.team.number === number && row.eventId === session.event?.id,
		),
	);
	const overview = $derived(
		!['lookup.metric', 'lookup.breakdown'].includes(route),
	);
	let tournamentRanks = $state<Record<string, MetricRanking[]>>({});
	let statistics = $state<OverviewStatistics>();
	const scoringCards = [
		{ label: 'Lovat', key: 'rawLovatScore', metric: 'rawLovatScore' },
		{ label: 'OPR', key: 'opr', metric: 'opr' },
		{ label: 'Avg. Total', key: 'averageTotal', metric: 'totalPoints' },
		{ label: 'Avg. Auto', key: 'averageAuto', metric: 'autoPoints' },
		{ label: 'Avg. Teleop', key: 'averageTeleop', metric: 'teleopPoints' },
		{ label: 'Avg. Endgame', key: null, metric: 'endgamePoints' },
		{ label: 'Driver Ability', key: null, metric: 'driverAbility' },
	] as const;
	let brokenPhoto = $state('');
	const account = $derived(session.user?.email ?? 'demo');
	let history = $state<
		{ metric: string; label: string; color: string; data: MetricDetails }[]
	>([]);
	const section = $derived(session.teamLookup.connectedSection);
	const tab = $derived(session.teamLookup.tab);
	const requestedForm = $derived(params.get('workspaceForm'));
	const needsForms = $derived(
		!team.robotBuildId && (desktop || section === 'Data' || !!requestedForm),
	);
	let workspaceForms = $state<{ workspace: number; forms: FormDefinition[] }>();
	let formsLoading = $state(false);
	let formsError = $state(false);
	const demo = $derived(
		requestedForm === demoPitFormId && stagingPitPreview(session.user?.team),
	);
	const activeWorkspaceForms = $derived(
		workspaceForms?.workspace === session.user?.team
			? (workspaceForms?.forms ?? [])
			: [],
	);
	const formsData = $derived(
		workspaceLookup(
			!team.robotBuildId &&
				demo &&
				!activeWorkspaceForms.some((f) => f.id === demoPitFormId)
				? [...activeWorkspaceForms, samplePitForm(session.event?.id)]
				: team.robotBuildId
					? []
					: activeWorkspaceForms,
			team,
			standing,
			record,
			session.event?.id ?? '',
		),
	);
	const formOptions = $derived(formsData.seasons[0]?.forms ?? []);
	const availableForm = $derived(
		formOptions.some((form) => form.id === requestedForm),
	);
	$effect(() => {
		const workspace = session.user?.team;
		const needed = needsForms;
		if (!workspace || !needed) return;
		let active = true;
		untrack(() => {
			formsLoading = true;
			formsError = false;
			workspaceForms = undefined;
			void readWorkspaceForms()
				.then((forms) => {
					if (active) workspaceForms = { workspace, forms };
				})
				.catch(() => {
					if (active) formsError = true;
				})
				.finally(() => {
					if (active) formsLoading = false;
				});
		});
		return () => {
			active = false;
		};
	});
	function openForm(id: string | null) {
		session.teamLookup.connectedSection = 'Data';
		onaction({
			type: 'navigation.open',
			route: 'lookup.overview',
			params: { team: String(number), ...(id ? { workspaceForm: id } : {}) },
		});
	}
	function leaveForm(section: string) {
		if (section === 'Data') return;
		session.teamLookup.connectedSection = section;
		onaction({
			type: 'navigation.open',
			route: 'lookup.overview',
			params: { team: String(number) },
		});
	}
	const sections = ['Overview', 'Data', 'Matches'];
	let sectionDirection = $state(1);
	function selectSection(next: string) {
		if (section === next) return;
		sectionDirection = Math.sign(
			sections.indexOf(next) - sections.indexOf(section),
		);
		session.teamLookup.connectedSection = next;
	}
	function selectDesktopSection(name: string) {
		if (name.startsWith('form:')) {
			const id = name.slice(5);
			if (formOptions.some((form) => form.id === id)) openForm(id);
			return;
		}
		if (name === 'Overview' || name === 'Matches') selectSection(name);
		else {
			session.teamLookup.tab = name;
			selectSection('Data');
		}
	}
	const hasHistory = $derived(
		history.some((track) =>
			track.data.array.some(
				(point) =>
					typeof point.dataPoint === 'number' &&
					Number.isFinite(point.dataPoint),
			),
		),
	);
	let metrics = $state<CategoryMetrics>({}),
		breakdown = $state<BreakdownMetrics>({}),
		notes = $state<Note[]>([]),
		details = $state<MetricDetails>(),
		segments = $state<BreakdownDetailsReport[]>([]),
		loading = $state(true),
		error = $state(''),
		analysisErrors = $state<Record<string, string>>({}),
		readyPanels = $state<Record<string, boolean>>({}),
		editing = $state<Note>(),
		body = $state(''),
		saving = $state(false);
	const visibleError = $derived(
		error || analysisErrors[section === 'Data' ? tab : section],
	);
	let generation = 0;
	const metric = $derived(
		metricCategories.flatMap((c) => c.metrics).find((m) => m.path === item),
	);
	async function load() {
		const id = ++generation;
		const aliasEvent = session.event?.id?.startsWith('2026')
			? session.event.id
			: undefined;
		if (requestedForm && params.has('item')) return;
		record = null;
		tournamentRanks = {};
		if (
			session.event &&
			route !== 'lookup.metric' &&
			route !== 'lookup.breakdown'
		)
			void getTournamentMetricRanks(
				session.event.id,
				metricCategories
					.flatMap((c) => c.metrics)
					.map((m) => m.path)
					.slice(0, 24),
			)
				.then((rows) => {
					if (id === generation)
						tournamentRanks = { ...tournamentRanks, ...rows };
				})
				.catch(() => {});
		metrics = {};
		statistics = undefined;
		breakdown = {};
		notes = [];
		history = [];
		details = undefined;
		segments = [];
		error = '';
		analysisErrors = {};
		readyPanels = {};
		loading = true;
		try {
			if (!Number.isSafeInteger(number) || number <= 0)
				throw new Error('Choose a valid team.');
			if (route === 'lookup.metric') {
				const [result, ranks] = await Promise.all([
					metricDetailsQuery(number, item, aliasEvent).fn(),
					session.event
						? getTournamentMetricRanks(session.event.id, [item]).catch(
								() => ({}),
							)
						: Promise.resolve({}),
				]);
				if (id === generation) tournamentRanks = ranks;
				if (id === generation) details = result;
			} else if (route === 'lookup.breakdown') {
				const result = await breakdownDetailsQuery(
					number,
					item,
					aliasEvent,
				).fn();
				if (id === generation) segments = result;
			} else {
				async function panel<T>(
					name: string,
					request: Promise<T>,
					apply: (value: T) => void,
				) {
					try {
						const value = await request;
						if (id === generation) apply(value);
					} catch (cause) {
						if (id === generation)
							analysisErrors[name] =
								cause instanceof Error
									? cause.message
									: 'Analysis is unavailable.';
					} finally {
						if (id === generation) readyPanels[name] = true;
					}
				}
				const tracks = [
					{ metric: 'totalPoints', label: 'Total', color: '#b59aff' },
					{ metric: 'teleopPoints', label: 'Tele', color: '#f7b95c' },
					{ metric: 'autoPoints', label: 'Auto', color: '#79d2d5' },
				];
				const eventId = session.event?.id;
				const teamNumber = number;
				// The official standing and qualification record come from different reads.
				// Keep the supplemental record independent of rank, metrics and notes.
				if (eventId && !standing?.record)
					void session.data
						.listQualificationRankings(eventId, 'record')
						.then((rows) => {
							if (id === generation)
								record = qualificationRecord(rows, teamNumber);
						})
						.catch(() => {});
				const overviewRequest = aliasEvent
					? getOverviewStatistics(number, aliasEvent, desktop)
					: Promise.resolve(undefined);
				await Promise.all([
					desktop
						? panel('Metrics', overviewRequest, (value) => {
								statistics = value;
								if (aliasEvent && !value?.metricCards)
									analysisErrors.Metrics = 'Metric histories are unavailable.';
							})
						: panel(
								'Metrics',
								categoryMetricsQuery(number, aliasEvent).fn(),
								(value) => (metrics = value),
							),
					panel(
						'Breakdowns',
						breakdownMetricsQuery(number, aliasEvent).fn(),
						(value) => (breakdown = value),
					),
					panel(
						'Notes',
						notesQuery(number, aliasEvent).fn(),
						(value) => (notes = value),
					),
					panel(
						'Overview',
						Promise.allSettled(
							tracks.map(({ metric }) =>
								metricDetailsQuery(number, metric, aliasEvent).fn(),
							),
						),
						(values) => {
							history = values.flatMap((value, index) =>
								value.status === 'fulfilled'
									? [{ ...tracks[index], data: value.value }]
									: [],
							);
							if (values.every((value) => value.status === 'rejected'))
								analysisErrors.Overview = 'Match history is unavailable.';
						},
					),
					panel('Scoring', overviewRequest, (value) => (statistics = value)),
				]);
			}
		} catch (e) {
			if (id === generation)
				error = e instanceof Error ? e.message : 'Analysis unavailable.';
		} finally {
			if (id === generation) loading = false;
		}
	}
	$effect(() => {
		const key =
			number +
			':' +
			route +
			':' +
			item +
			':' +
			requestedForm +
			':' +
			session.dataRevision +
			':' +
			session.event?.id +
			':' +
			team.robotBuildId;
		untrack(() => void load());
		return () => {
			generation++;
		};
	});
	function detail(path: string, kind: 'metric' | 'breakdown') {
		onaction({
			type: 'navigation.open',
			route: kind === 'metric' ? 'lookup.metric' : 'lookup.breakdown',
			params: { team: String(number), item: path },
		});
	}
	function value(path: string) {
		if (path in metrics) return metrics[path];
		for (const category of Object.values(metrics))
			if (category && typeof category === 'object' && path in category)
				return (category as Record<string, unknown>)[path];
		return undefined;
	}
	function match(key: string) {
		onaction({
			type: 'navigation.open',
			route: 'match.post.blue',
			params: { match: key },
		});
	}
	let noteSearch = $state('');
	const visibleNotes = $derived(
		desktop && noteSearch.trim()
			? notes.filter((note) =>
					[
						note.body,
						note.author ?? '',
						note.matchIdentity.getShortLocalizedDescription(),
					].some((text) =>
						text.toLowerCase().includes(noteSearch.trim().toLowerCase()),
					),
				)
			: notes,
	);
	function card(id: string) {
		const trend = statistics?.metricCards?.[id];
		return {
			observations: trend?.observations ?? [],
			samples: trend?.samples,
			trendLabel:
				trend?.kind === 'opr'
					? 'OPR through qualification appearances and final standings'
					: trend?.kind === 'cumulative'
						? 'Cumulative recorded no shows'
						: 'Observed matches in chronological order',
			trendUnavailable: !!analysisErrors.Metrics,
		};
	}
	function metricRow(
		metric: (typeof metricCategories)[number]['metrics'][number],
	) {
		const rank = tournamentRanks[metric.path]?.find(
			(row) => row.team === number,
		)?.rank;
		const observedValue = statistics?.metricCards?.[metric.path]?.value;
		const formatted =
			observedValue == null ? '—' : formatMetric(metric, observedValue);
		return {
			id: metric.path,
			label: metric.abbreviatedLocalizedName,
			accessibleLabel: metric.localizedName + ', ' + formatted,
			value: formatted,
			rank: rank && observedValue != null ? '#' + rank : undefined,
			...card(metric.path),
		};
	}
	const desktopMetrics: MetricGroup[] = $derived([
		{
			label: 'Overview',
			rows: [
				{
					id: 'rawLovatScore',
					label: 'Lovat Score',
					value:
						statistics?.rawLovatScore == null
							? '—'
							: statistics.rawLovatScore.toFixed(1),
					...card('rawLovatScore'),
					detail: false,
				},
				{
					id: 'opr',
					label: 'OPR',
					value: statistics?.opr == null ? '—' : statistics.opr.toFixed(1),
					...card('opr'),
					detail: false,
				},
				{
					id: 'noShows',
					label: 'No shows',
					value:
						statistics?.metricCards?.noShows?.value == null
							? '—'
							: String(statistics.metricCards.noShows.value),
					...card('noShows'),
					detail: false,
				},
				...(metricCategories
					.find((category) => category.localizedName === 'Overview')
					?.metrics.map(metricRow) ?? []),
			],
		},
		...metricCategories
			.filter((category) => category.localizedName !== 'Overview')
			.map((category) => ({
				label: category.localizedName,
				rows: category.metrics.map(metricRow),
			})),
	]);
	const desktopBreakdowns = $derived(
		breakdowns.map((definition) => ({
			id: definition.path,
			label: definition.localizedName,
			segments: breakdown[definition.path]
				? definition.segments.map((segment) => ({
						id: segment.path,
						label: segment.localizedNameSingular,
						percent: 100 * (breakdown[definition.path]?.[segment.path] ?? 0),
					}))
				: [],
		})),
	);
</script>

{#if requestedForm && availableForm}
	<TeamLookupPage
		{session}
		{route}
		{onaction}
		{desktop}
		workspace={{
			data: formsData,
			form: requestedForm,
			onSource: openForm,
			onSection: leaveForm,
		}}
	/>
{:else}
	<section class="connected-lookup">
		<header>
			<IconButton
				label="Back"
				variant="tertiary"
				onclick={() => onaction({ type: 'navigation.back' })}
				>{#snippet icon()}<img
						src="/design-assets/0ccbb.svg"
						width="20"
						height="20"
						alt=""
					/>{/snippet}</IconButton
			>
			<h1>
				{(metric
					? `${metricCategories.find((c) => c.metrics.some((m) => m.path === item))?.localizedName ?? metric.localizedName} - ${number}`
					: undefined) ??
					(route === 'lookup.breakdown'
						? `${breakdowns.find((b) => b.path === item)?.localizedName ?? 'Breakdown'} - ${number}`
						: 'Team Lookup')}
			</h1>
			<span></span>
		</header>
		<div class="lookup-body" data-layout-role="body">
			{#if requestedForm}
				{#if formsLoading}
					<SkeletonRows label="Loading form responses" height={96} />
				{:else}
					<EmptyState
						title={formsError
							? 'Could not load shared forms'
							: 'No responses for this team'}
					>
						{#snippet action()}<Button
								variant="secondary"
								onclick={() => openForm(null)}>Back to Team Lookup</Button
							>{/snippet}
					</EmptyState>
				{/if}
			{:else}
				{#if overview && section === 'Overview' && team.branding.photo && brokenPhoto !== team.branding.photo}<div
						class="robot-photo compact-robot-photo"
						transition:slide={{ duration: motionDuration(180) }}
					>
						<img
							src={team.branding.photo}
							alt={`Team ${number} robot`}
							onerror={() => (brokenPhoto = team.branding.photo ?? '')}
						/>
					</div>{/if}
				{#if overview && desktop}
					<WorkspaceHeader
						{number}
						displayNumber={team.displayNumber}
						name={team.name}
						logo={team.branding.logo}
						{account}
						favorite={!team.robotBuildId}
						rank={standing?.rank}
						record={standing?.record ?? record}
						event={session.event?.name}
						forms={formOptions}
						active={section === 'Data' ? tab : section}
						onsection={selectDesktopSection}
					/>
				{:else if overview}<div class="lookup-sticky">
						<div class="team-header">
							<TeamLogo {number} src={team.branding.logo} imageSize={38} />
							<h2>
								<strong
									>{team.displayNumber ??
										number}{#if !team.robotBuildId}<FavoriteTeamButton
											{account}
											{number}
										/>{/if}</strong
								>
								<span>{team.name}</span>
							</h2>
							{#if standing}<div class="standing">
									<strong
										>{standing.rank === null
											? '—'
											: `#${standing.rank}`}</strong
									><small>{standing.record ?? record ?? '—'}</small>
								</div>{/if}
						</div>
						<div
							class="tabs team-section-tabs"
							role="tablist"
							aria-label="Team sections"
							use:tabFocus={{
								key: 'connected-team-sections',
								active: section,
								variant: 'tabs',
							}}
						>
							{#each sections as name}<button
									data-motion-tab={name}
									role="tab"
									aria-selected={section === name}
									onclick={() => selectSection(name)}>{name}</button
								>{/each}
						</div>
					</div>{/if}
				{#if visibleError}
					<p class="notice danger" role="alert">{visibleError}</p>
					<Button variant="secondary" onclick={load}>Retry</Button>
				{/if}
				{#if loading && (route === 'lookup.metric' || route === 'lookup.breakdown')}
					<SkeletonRows label="Loading analysis detail" count={3} height={96} />
				{:else if route === 'lookup.metric'}{#if metric && details}<MetricDetail
							{metric}
							choices={metricCategories.find((c) =>
								c.metrics.some((m) => m.path === item),
							)?.metrics ?? [metric]}
							{details}
							rankings={tournamentRanks[item] ?? []}
							team={number}
							onmetric={(path) => detail(path, 'metric')}
							onmatch={match}
							onteam={(team) => onaction({ type: 'lookup.team', team })}
						/>{/if}
				{:else if route === 'lookup.breakdown' && !error}<BreakdownDetail
						path={item}
						rows={segments}
						onreport={(row) =>
							row.report
								? onaction({
										type: 'navigation.open',
										route: 'raw.overview',
										params: { report: row.report, team: String(number) },
									})
								: match(row.match.toMediumKey())}
					/>
				{:else if overview}
					{#key section}<div
							class="section-panel"
							in:fly={{
								x: sectionDirection * 10,
								duration: motionDuration(180),
							}}
						>
							{#if section === 'Matches'}<TeamMatchSchedule
									{desktop}
									{session}
									{onaction}
									team={number}
								/>
							{:else if section === 'Overview'}
								{#snippet scoreSummary()}
									<div
										class="overview-stats"
										aria-busy={loading && !readyPanels.Scoring}
									>
										{#each scoringCards.filter((card) => desktop || card.key !== null) as { label, key, metric: metricId } (metricId)}
											{@const value =
												key === null
													? statistics?.metricCards?.[metricId]?.value
													: statistics?.[key]}
											<div class="stat">
												<strong
													>{#if loading && !readyPanels.Scoring}<span
															class="skeleton score-placeholder"
														></span>{:else}{value == null
															? '—'
															: value.toFixed(1) +
																(metricId === 'driverAbility'
																	? '/5'
																	: '')}{/if}</strong
												><small>{label}</small>
												{#if desktop && readyPanels.Scoring}
													<Sparkline
														values={card(metricId).observations}
														label={card(metricId).trendLabel}
														unavailable={card(metricId).trendUnavailable}
													/>
												{/if}
											</div>{/each}
									</div>
									{#if analysisErrors.Scoring}<p class="notice">
											Some score summaries are unavailable.
										</p>{/if}{/snippet}
								{#if !desktop}{@render scoreSummary()}{/if}
								{#snippet chart(wide: boolean)}
									{#if loading && !readyPanels.Overview}
										<SkeletonRows
											label="Loading team overview"
											count={2}
											height={100}
										/>
									{:else if hasHistory}<MetricHistoryChart
											series={history}
											{wide}
										/>
									{:else}<section class="history-empty">
											<h2>Scouted match scores</h2>
											<EmptyState title="No scored scouting reports" />
										</section>{/if}
								{/snippet}
								<div class="compact-history">{@render chart(false)}</div>
								<div class="desktop-history">
									<DesktopLookupOverview>
										{#snippet main()}
											<div class="performance-card">
												{@render scoreSummary()}
												{@render chart(true)}
											</div>
											{#if readyPanels.Overview && hasHistory}
												<ScoreDistribution
													series={history.map((track) => ({
														label: track.label,
														values: track.data.array.map((point) =>
															typeof point.dataPoint === 'number'
																? point.dataPoint
																: null,
														),
													}))}
													description="Scouted scoring observations in the selected tournament"
												/>
											{/if}
										{/snippet}
										{#snippet side()}
											{#if team.branding.photo && brokenPhoto !== team.branding.photo}<div
													class="robot-photo"
												>
													<img
														src={team.branding.photo}
														alt={`Team ${number} robot`}
														onerror={() =>
															(brokenPhoto = team.branding.photo ?? '')}
													/>
												</div>{/if}
											<ScheduleSnapshot
												{session}
												team={number}
												onview={() => selectSection('Matches')}
												{onaction}
											/>
											<div class="event-context-card">
												<h2>Scouting data</h2>
												<p>
													{history.length
														? 'Available metrics from match scouting'
														: 'No scoring history available'}
												</p>
											</div>
										{/snippet}
									</DesktopLookupOverview>
								</div>
							{:else}{#if !desktop}<div class="analysis-source">
										<LookupSourceSelect
											value="lovat"
											onchange={(id) => {
												if (id && id !== 'lovat') openForm(id);
											}}
											items={[
												{ value: 'lovat', label: 'Lovat Match Scouting' },
												...formOptions.map((form) => {
													const count = formsData.reports.filter(
														(row) => row.forms?.[form.id],
													).length;
													return {
														value: form.id,
														label: `${form.label} (${count} ${count === 1 ? 'report' : 'reports'})`,
													};
												}),
											]}
										/>
									</div>{/if}
								<div
									class="tabs analysis-tabs"
									role="tablist"
									aria-label="Analysis tabs"
									use:tabFocus={{
										key: 'connected-team-analysis',
										active: tab,
										variant: 'tabs',
									}}
								>
									{#each ['Metrics', 'Breakdowns', 'Notes'] as name}<button
											data-motion-tab={name}
											role="tab"
											aria-selected={tab === name}
											onclick={() => (session.teamLookup.tab = name)}
											>{name}</button
										>{/each}
								</div>
								{#if loading && !readyPanels[tab]}
									<SkeletonRows
										label={`Loading ${tab.toLowerCase()}`}
										count={3}
										height={76}
									/>
								{:else if tab === 'Metrics'}
									{#if desktop}<MetricCards
											groups={desktopMetrics}
											onopen={(id) => detail(id, 'metric')}
										/>{:else}
										{#if typeof metrics.noShows === 'number'}
											<h2>Attendance</h2>
											<div class="metrics">
												<div class="stat">
													<strong>{metrics.noShows}</strong><small
														>No shows</small
													>
												</div>
											</div>
										{/if}
										{#each metricCategories as category}<h2>
												{category.localizedName === 'Score'
													? 'Scoring'
													: category.localizedName === 'Driving & Defense'
														? 'Driving and Defense'
														: category.localizedName}
											</h2>
											<div
												class="metrics"
												class:wide={category.metrics.length > 3}
											>
												{#each category.metrics.filter((m) => !m.hideOverview) as metric}<button
														class="stat"
														onclick={() => detail(metric.path, 'metric')}
														><strong
															>{formatMetric(
																metric,
																value(metric.path),
															)}{#if tournamentRanks[metric.path]?.find((row) => row.team === number)?.rank}<span
																	class="metric-rank"
																	>#{tournamentRanks[metric.path].find(
																		(row) => row.team === number,
																	)!.rank}</span
																>{/if}</strong
														><small>{metric.abbreviatedLocalizedName}</small
														></button
													>{/each}
											</div>{/each}{/if}
								{:else if tab === 'Breakdowns'}{#if desktop}<BreakdownGrid
											rows={desktopBreakdowns}
											onopen={(id) => detail(id, 'breakdown')}
										/>{:else}{#each breakdowns as definition}<section
												class="breakdown-card"
											>
												<button
													class="breakdown-heading"
													onclick={() => detail(definition.path, 'breakdown')}
													>{definition.localizedName}<img
														src="/design-assets/ee233.svg"
														width="16"
														height="16"
														alt=""
													/></button
												>
												{#if breakdown[definition.path]}<Segments
														segments={definition.segments.map((segment) => ({
															id: segment.path,
															label: segment.localizedNameSingular,
															percent:
																100 *
																(breakdown[definition.path]?.[segment.path] ??
																	0),
														}))}
													/>{:else}<p class="missing">No data available</p>{/if}
											</section>{/each}{/if}
								{:else}{#if desktop}<div class="notes-toolbar">
											<h2>Scouting notes</h2>
											<SearchField
												label="Search notes"
												placeholder="Search notes"
												bind:value={noteSearch}
											/>
										</div>{/if}{#each [...new Set(visibleNotes.map((note) => note.matchIdentity.localizedTournament))] as event}<h2
										>
											{event}<img
												src="/design-assets/ee233.svg"
												width="16"
												height="16"
												alt=""
											/>
										</h2>
										{#each visibleNotes.filter((note) => note.matchIdentity.localizedTournament === event) as note}<div
												class="note-card"
											>
												<p data-copyable>{note.body}</p>
												<small
													>{note.author ?? 'Unknown author'} · {note.matchIdentity.getShortLocalizedDescription()}</small
												>{#if note.uuid && session.user?.role === 'admin' && note.type === 'note'}<span
														class="edit-note"
														><IconButton
															label="Edit note"
															variant="tertiary"
															onclick={() => {
																editing = note;
																body = note.body;
															}}
															>{#snippet icon()}<img
																	src="/design-assets/9ce61.svg"
																	width="20"
																	height="20"
																	alt=""
																/>{/snippet}</IconButton
														></span
													>{/if}
											</div>{/each}{:else}{#if !analysisErrors.Notes}<EmptyState
												title="No notes"
											/>{/if}{/each}{/if}
							{/if}
						</div>{/key}
				{/if}
			{/if}
		</div>
	</section>
{/if}
<Dialog
	open={!!editing}
	onclose={() => (editing = undefined)}
	title="Edit scouting note"
	><TextArea label="Note" bind:value={body} />{#snippet actions()}<Button
			variant="tertiary"
			disabled={saving}
			onclick={() => (editing = undefined)}>Cancel</Button
		><Button
			disabled={saving || !body.trim()}
			onclick={async () => {
				if (!editing?.uuid || session.user?.role !== 'admin') return;
				saving = true;
				try {
					await updateNote(editing.uuid, body);
					editing.body = body;
					editing = undefined;
				} catch (e) {
					error = e instanceof Error ? e.message : 'Could not update note.';
				} finally {
					saving = false;
				}
			}}>Save</Button
		>{/snippet}</Dialog
>

<style>
	.desktop-history {
		display: none;
	}
	.history-empty,
	.event-context-card {
		background: var(--mg-surface, #262626);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		padding: 16px;
	}
	.event-context-card h2,
	.history-empty h2 {
		margin: 0;
		font-size: 18px;
	}
	:global(.desktop-layout) .connected-lookup {
		background: var(--mg-base, #171717);
	}
	:global(.desktop-layout) .connected-lookup header {
		padding: 8px 12px 0;
	}
	:global(.desktop-layout) .connected-lookup h1 {
		font-size: 16px;
		line-height: 24px;
		text-align: start;
	}
	:global(.desktop-layout) .lookup-body {
		padding: 0 18px 28px;
	}
	:global(.desktop-layout) .lookup-sticky {
		background: var(--mg-base, #171717);
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		padding: 4px 8px 8px;
	}
	:global(.desktop-layout) .team-header {
		margin: 0;
		padding-bottom: 10px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	:global(.desktop-layout) .compact-robot-photo,
	:global(.desktop-layout) .team-section-tabs,
	:global(.desktop-layout) .compact-history,
	:global(.desktop-layout) .analysis-tabs {
		display: none;
	}
	:global(.desktop-layout) .desktop-history {
		display: grid;
		margin-top: 12px;
	}
	:global(.desktop-layout) .connected-lookup .overview-stats {
		grid-template-columns: repeat(auto-fit, minmax(108px, 1fr));
		gap: 8px;
	}
	:global(.desktop-layout) .overview-stats > .stat {
		grid-column: auto;
		align-items: flex-start;
		padding: 10px 12px;
		background: var(--mg-surface, #262626);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
	}
	.notes-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	.notes-toolbar :global(.mg2-search) {
		width: 260px;
		max-width: 100%;
	}
	:global(.desktop-layout) .overview-stats .stat strong {
		font-size: 21px;
		line-height: 26px;
	}
	:global(.desktop-layout) .robot-photo {
		height: auto;
		aspect-ratio: 1.6;
		margin: 0;
	}
	:global(.desktop-layout) .analysis-source {
		max-width: 440px;
	}
	:global(.desktop-layout) .metrics,
	:global(.desktop-layout) .metrics.wide {
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
	}
	:global(.desktop-layout) .breakdown-card {
		max-width: 850px;
	}
	:global(.desktop-layout) .note-card {
		max-width: 1050px;
	}

	.metric-rank {
		color: #b59aff;
		font:
			500 12px/18px Heebo,
			sans-serif;
		margin-left: 6px;
	}
	.metrics .stat small {
		white-space: nowrap;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.score-placeholder {
		display: inline-block;
		width: 40px;
		height: 20px;
	}
	.section-panel {
		position: relative;
	}
	:global(.connected-lookup .mg2-select > label) {
		position: absolute;
		width: 1px;
		height: 1px;
		clip-path: inset(50%);
		overflow: hidden;
	}
	:global(.connected-lookup .mg2-select) {
		gap: 0;
	}
	.connected-lookup .overview-stats {
		grid-template-columns: repeat(6, minmax(0, 1fr));
	}
	.overview-stats > :nth-child(-n + 2) {
		grid-column: span 3;
	}
	.overview-stats > :nth-child(n + 3) {
		grid-column: span 2;
	}
	.connected-lookup .note-card {
		position: relative;
		padding-right: 42px;
	}
	.edit-note {
		position: absolute;
		top: 0;
		right: 0;
	}

	.connected-lookup {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: #1f1f1f;
		color: #e0e0e0;
	}
	header {
		display: grid;
		grid-template-columns: 44px 1fr 44px;
		padding: 12px 4px 8px;
		align-items: center;
	}
	h1 {
		margin: 0;
		font:
			500 17px/24px Roboto,
			sans-serif;
		text-align: center;
	}
	.lookup-body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		padding: 0 26px 26px;
	}
	.lookup-sticky {
		position: sticky;
		top: 0;
		z-index: 5;
		background: #1f1f1f;
		padding-block-end: 8px;
	}
	.lookup-sticky .team-section-tabs {
		margin-block: 4px 0;
	}
	.team-header {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 62px;
		margin-bottom: 10px;
	}
	.team-header h2 {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 0;
		margin: 0;
	}
	.team-header h2 strong {
		display: flex;
		align-items: center;
		font:
			500 28px/36px Heebo,
			sans-serif;
	}
	.team-header span {
		font:
			400 18px/26px Heebo,
			sans-serif;
	}
	.standing {
		display: grid;
		text-align: right;
	}
	.standing strong {
		font:
			500 20px/26px Heebo,
			sans-serif;
	}
	.standing small {
		font:
			400 14px/21px Heebo,
			sans-serif;
	}
	.robot-photo {
		height: 212px;
		border-radius: 7px;
		overflow: hidden;
		margin-bottom: 10px;
	}
	.robot-photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.tabs {
		display: flex;
		gap: 4px;
		margin: 10px 0;
	}
	.tabs button {
		flex: 1;
		min-height: 36px;
		background: transparent;
		color: #b8b8b8;
		border-radius: 8px;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.tabs [aria-selected='true'] {
		background: #424242;
		color: #e6e6e6;
		font-weight: 500;
	}
	h2 {
		margin: 10px 0;
		font:
			500 20px/32px Heebo,
			sans-serif;
	}
	.metrics,
	.overview-stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.metrics.wide {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.stat {
		min-height: 67px;
		border: 1px solid #424242;
		background: #292929;
		color: inherit;
		border-radius: 7px;
		padding: 10px 4px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
	}
	.stat strong {
		font:
			500 18px/26px Heebo,
			sans-serif;
	}
	.stat small {
		font:
			400 14px/21px Heebo,
			sans-serif;
		color: #b8b8b8;
	}
	.breakdown-card {
		border: 1px solid #424242;
		border-radius: 7px;
		overflow: hidden;
		margin: 10px 0;
		background: #292929;
	}
	.breakdown-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px;
		width: 100%;
		min-height: 40px;
		background: transparent;
		color: inherit;
		text-align: start;
		font:
			400 14px/21px Heebo,
			sans-serif;
	}
	.note-card {
		border: 1px solid #424242;
		border-radius: 7px;
		padding: 10px 14px;
		background: #292929;
		margin: 10px 0;
	}
	.note-card p {
		font:
			400 16px/22px Roboto,
			sans-serif;
	}
	small,
	.notice,
	.missing {
		color: #b8b8b8;
		font:
			400 14px/21px Heebo,
			sans-serif;
	}
	.missing {
		padding: 7px 10px;
	}
	.danger {
		color: #ffb4ab;
	}
	:global(.connected-lookup .mg2-select) {
		margin-top: 10px;
	}
</style>
