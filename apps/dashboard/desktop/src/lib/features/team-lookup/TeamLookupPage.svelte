<script lang="ts">
	import Glyph from '#lib/components/Icon.svelte';
	import FavoriteTeamButton from './FavoriteTeamButton.svelte';
	import { answerPhotos } from './answerPhotos.ts';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import { motionDuration } from '#lib/shared/motion/duration.ts';
	import { fly } from 'svelte/transition';
	import TeamMatchSchedule from '#lib/features/scouting/TeamMatchSchedule.svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { untrack, tick } from 'svelte';
	import {
		IconButton,
		ProgressBar,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import LookupSourceSelect from './LookupSourceSelect.svelte';
	import FormPhotoCarousel from './FormPhotoCarousel.svelte';
	import FormAttachment from './FormAttachment.svelte';
	import MetricDetail from './MetricDetail.svelte';
	import BreakdownDetail from './BreakdownDetail.svelte';
	import { formMetricDetail, formBreakdownDetail } from './formDetails.ts';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { RouteName } from '#lib/app/routing/routes.ts';
	import { routePath } from '#lib/app/routing/routes.ts';
	import {
		answerText,
		distribution,
		isAnswered,
		metricStanding,
		robotPhotos,
		scopedReports,
		type Answer,
		type Form,
		type LookupData,
		type Question,
		type Report,
	} from '#lib/features/team-lookup/model.ts';
	import MatchScoreChart from '#lib/features/team-lookup/MatchScoreChart.svelte';
	import LovatNotes from '#lib/features/team-lookup/LovatNotes.svelte';
	import NotePager from '#lib/features/team-lookup/NotePager.svelte';
	import Segments from '#lib/features/team-lookup/Segments.svelte';
	import DesktopLookupOverview from './desktop/OverviewLayout.svelte';
	import ScoreDistribution from './desktop/ScoreDistribution.svelte';
	import RecentResults from './desktop/RecentResults.svelte';
	import WorkspaceHeader from './desktop/WorkspaceHeader.svelte';
	import MetricCards from './desktop/MetricCards.svelte';
	import Sparkline from './desktop/Sparkline.svelte';
	import BreakdownGrid from './desktop/BreakdownGrid.svelte';
	import HistoricalMatches from './desktop/HistoricalMatches.svelte';
	import { scoreDistribution } from './desktop/score-distribution';
	import type { MetricGroup } from './desktop/metric-cards';
	import {
		metricCategories as legacyMetricCategories,
		breakdowns as legacyBreakdowns,
	} from '#lib/metrics.ts';

	let {
		session,
		route,
		onaction,
		workspace,
		desktop = false,
	}: FeaturePageProps & {
		workspace?: {
			data: LookupData;
			form: string;
			onSource: (id: string | null) => void;
			onSection: (section: string) => void;
		};
	} = $props();
	const lookup = $derived(session.teamLookup);
	const data = $derived(workspace?.data ?? lookup.data);
	const tabs = ['Metrics', 'Breakdowns', 'Notes'];
	function selectDesktopSection(name: string) {
		if (name.startsWith('form:')) {
			const id = name.slice(5);
			if (!season?.forms.some((form) => form.id === id)) return;
			if (workspace) {
				if (id !== workspace.form) workspace.onSource(id);
			} else {
				lookup.form = id;
				lookup.section = 'Data';
			}
			return;
		}
		if (workspace) {
			if (name === 'Overview' || name === 'Matches') workspace.onSection(name);
			else {
				selectTab(name);
				workspace.onSource(null);
			}
			return;
		}
		if (name === 'Overview' || name === 'Matches') {
			lookup.form = undefined;
			lookup.section = name;
		} else {
			lookup.section = 'Data';
			lookup.form = undefined;
			selectTab(name);
		}
	}
	const questionIcon = {
		text: 'd943f',
		rating: '525a5',
		single: '1e9b7',
		multiple: 'f2888',
		photo: '9d7f9',
		boolean: '1e9b7',
	};
	// SvelteKit exposes shallow changes separately from the loaded page URL.
	const currentUrl = $derived(page.shallow?.url ?? page.url);
	const params = $derived(currentUrl.searchParams);
	const requestedTeam = $derived(Number(params.get('team')));
	const teamNumber = $derived(
		Number.isSafeInteger(requestedTeam) && requestedTeam > 0
			? requestedTeam
			: lookup.team,
	);
	const account = $derived(session.user?.email ?? 'demo');
	const team = $derived(data.teams.find((team) => team.number === teamNumber));
	const source = $derived(
		data.sources.find(
			(source) => source.id === (params.get('source') ?? lookup.source),
		) ??
			data.sources.find(
				(source) => source.eventUrl && source.teamStandings?.[teamNumber],
			) ??
			data.sources[0],
	);
	const season = $derived(
		data.seasons.find((season) => season.id === source.season),
	);
	const scoped = $derived(scopedReports(data, source));
	const reports = $derived(
		scoped.filter((report) => report.team === teamNumber),
	);
	const photos = $derived(team ? robotPhotos(data, team, source) : []);
	let photoIndex = $state(0);
	const photo = $derived(photos[photoIndex] ?? photos[0]);
	let brokenPhoto = $state<string>();
	$effect(() => {
		const scope = `${teamNumber}:${source.id}`;
		if (scope) photoIndex = 0;
	});
	const initialSection = $derived(
		route === 'lookup.summary'
			? 'Overview'
			: route === 'lookup.matches-reference' || params.get('tab') === 'matches'
				? 'Matches'
				: undefined,
	);
	const section = $derived(workspace ? 'Data' : lookup.section);
	$effect(() => {
		if (!desktop || workspace || route !== 'lookup.overview') return;
		const requested = teamNumber;
		untrack(() => {
			if (lookup.desktopOverviewTeam === requested) return;
			lookup.desktopOverviewTeam = requested;
			lookup.section = 'Overview';
			lookup.form = undefined;
		});
	});
	$effect(() => {
		const requested = initialSection;
		if (requested) lookup.section = requested;
	});
	const detailFormId = $derived(params.get('form'));
	const form = $derived(
		['lookup.question', 'lookup.metric', 'lookup.breakdown'].includes(route) &&
			detailFormId &&
			(!workspace || workspace.form === detailFormId)
			? season?.forms.find((form) => form.id === detailFormId)
			: undefined,
	);
	const question = $derived(
		form?.questions.find((question) => question.id === params.get('item')),
	);
	const ratingDetail = $derived(
		form &&
			question?.kind === 'rating' &&
			(route === 'lookup.metric' || route === 'lookup.question')
			? formMetricDetail(form, question, answers(form, question))
			: undefined,
	);
	const choiceDetail = $derived(
		form &&
			question &&
			['single', 'multiple', 'boolean'].includes(question.kind) &&
			(route === 'lookup.breakdown' || route === 'lookup.question')
			? formBreakdownDetail(form, question, answers(form, question))
			: undefined,
	);
	const metric = $derived(
		route === 'lookup.metric' && !detailFormId
			? season?.categories
					.flatMap((category) => category.metrics)
					.find((metric) => metric.id === params.get('item'))
			: undefined,
	);
	const breakdown = $derived(
		route === 'lookup.breakdown' && !detailFormId
			? season?.breakdowns.find((item) => item.id === params.get('item'))
			: undefined,
	);
	const report = $derived(
		route === 'lookup.report'
			? reports.find((report) => report.id === params.get('item'))
			: undefined,
	);
	const overview = $derived(
		['lookup.overview', 'lookup.summary', 'lookup.matches-reference'].includes(
			route,
		),
	);
	const category = $derived(
		season?.categories.find((group) =>
			group.metrics.some((item) => item.id === metric?.id),
		),
	);
	const title = $derived(
		overview
			? 'Team Lookup'
			: ((metric ? (category?.label ?? metric.label) : undefined) ??
					breakdown?.label ??
					question?.label ??
					(report ? (report.match ?? 'Scouting report') : 'Details')),
	);
	const scrollKey = $derived(
		overview
			? section === 'Data'
				? `overview:${workspace?.form ?? lookup.form ?? 'lovat'}`
				: `overview:${section}`
			: `${route}:${teamNumber}:${source.id}:${params.toString()}`,
	);
	$effect(() => {
		const selectedTeam = requestedTeam,
			selectedSource = overview ? params.get('source') : null;
		untrack(() => {
			if (Number.isSafeInteger(selectedTeam) && selectedTeam > 0)
				lookup.team = selectedTeam;
			if (
				selectedSource &&
				data.sources.some((option) => option.id === selectedSource)
			)
				lookup.source = selectedSource;
		});
	});
	let body = $state<HTMLElement>();
	let sourceField = $state<HTMLElement>();
	let bodyHeight = $state(0);
	let tabsHeight = $state(36);
	let teamHeaderHeight = $state(0);
	let scrollTop = $state(0);
	const tabPinOffset = () =>
		sourceField
			? sourceField.offsetTop + sourceField.offsetHeight + 10 - teamHeaderHeight
			: Infinity;
	const tabsPinned = $derived(scrollTop > 0 && scrollTop >= tabPinOffset() - 1);
	function selectTab(tab: string) {
		if (lookup.tab === tab) return;
		// Keep the tabs in place while the content below changes.
		if (body && body.scrollTop > tabPinOffset())
			body.scrollTop = tabPinOffset();
		lookup.tab = tab;
	}

	$effect(() => {
		const element = body,
			key = scrollKey;
		if (element)
			untrack(() => {
				const top = lookup.scrolls[key] ?? 0;
				void tick().then(() => {
					if (body === element && scrollKey === key) element.scrollTop = top;
				});
			});
	});
	const selectedForm = $derived(
		season?.forms.find((form) => form.id === (workspace?.form ?? lookup.form)),
	);
	const detailMatches = $derived(
		metric
			? reports.filter((report) => isAnswered(report.metrics?.[metric.id]))
			: [],
	);
	const chartScale = $derived.by(() => {
		const values = metric
			? detailMatches.map((report) => report.metrics?.[metric.id] ?? 0)
			: [];
		const min = Math.min(0, ...values),
			max = Math.max(0, ...values);
		const step = 10 ** Math.floor(Math.log10(Math.max(1, (max - min) / 5)));
		const interval = Math.ceil(Math.max(1, (max - min) / 5) / step) * step;
		const lower = Math.floor(min / interval) * interval,
			upper = Math.max(interval, Math.ceil(max / interval) * interval);
		return {
			lower,
			upper,
			ticks: Array.from(
				{ length: 1 + (upper - lower) / interval },
				(_, index) => upper - index * interval,
			),
		};
	});
	function chartPercent(value: number) {
		return (
			(100 * (value - chartScale.lower)) / (chartScale.upper - chartScale.lower)
		);
	}

	let breakdownFilter = $state('');
	const segment = $derived(
		breakdown?.options.find((option) => option.id === breakdownFilter) ??
			breakdown?.options.find((option) =>
				reports.some(
					(report) => report.breakdowns?.[breakdown?.id ?? ''] === option.id,
				),
			),
	);
	const scopedForm = $derived(season?.forms[0]);
	const customLabel = $derived(
		scopedForm?.label ??
			data.seasons.find((season) => season.forms.length)?.forms[0].label ??
			'Custom form',
	);
	const sourceItems = $derived(
		workspace
			? [
					{ value: 'lovat', label: 'Lovat Match Scouting' },
					...(season?.forms ?? []).map((form) => ({
						value: form.id,
						label: sourceItem(
							form.label,
							reports.filter((row) => row.forms?.[form.id]).length,
						),
					})),
				]
			: [
					{
						value: 'lovat',
						label: source.eventUrl
							? `${desktop ? 'Official match results' : source.label} · ${reports.length} matches`
							: sourceItem(
									source.displayName ?? 'Demo Match Scouting',
									reports.length,
								),
					},
					{
						value: 'custom',
						label: sourceItem(
							customLabel,
							scopedForm
								? reports.filter(
										(report) => report.forms?.[scopedForm.id] != null,
									).length
								: 0,
						),
						disabled: !scopedForm,
					},
				],
	);
	function sourceItem(label: string, count: number) {
		return `${label} (${count} ${count === 1 ? 'report' : 'reports'})`;
	}
	function setSource(value: string | null) {
		if (workspace) return workspace.onSource(value === 'lovat' ? null : value);
		if (value === 'lovat') lookup.form = undefined;
		else if (value === 'custom' && scopedForm) lookup.form = scopedForm.id;
	}

	const officialMatches = $derived(
		reports.filter((report) => report.officialMatch),
	);
	function setMetric(id: string) {
		const url = new URL(currentUrl.href);
		url.searchParams.set('item', id);
		replaceState(url, page.state);
	}
	function noteRow(
		form: Form,
		question: Question,
		entry: Report,
		answer: Answer,
	) {
		return {
			id: `${form.id}:${question.id}:${entry.id}`,
			text: answerText(question, answer),
			attribution: [entry.scouter, entry.match].filter(Boolean).join(' · '),
		};
	}
	function follow(
		event: MouseEvent,
		target: RouteName,
		item: string,
		formId?: string,
	) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		onaction({
			type: 'navigation.open',
			route: target,
			params: detailParams(item, formId),
		});
	}

	const format = (value: number | undefined, unit?: string) =>
		value === undefined
			? '—'
			: `${new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)}${unit ? (/^[s%/]/.test(unit) ? unit : ' ' + unit) : ''}`;
	function detailParams(item: string, form?: string) {
		return {
			team: String(teamNumber),
			source: source.id,
			item,
			...(form ? { form } : {}),
			...(workspace ? { workspaceForm: workspace.form } : {}),
		};
	}
	function openFormReport(id: string) {
		onaction({
			type: 'navigation.open',
			route: 'lookup.report',
			params: detailParams(id),
		});
	}
	function answers(form: Form, question: Question) {
		return reports.flatMap((report) => {
			const answer = report.forms?.[form.id]?.[question.id];
			return isAnswered(answer) ? [{ report, answer }] : [];
		});
	}
	const rawDesktopMetricGroups: MetricGroup[] = $derived([
		...(season?.categories ?? []).map((category) => ({
			label: category.label,
			rows: category.metrics.map((item) => {
				const standing = metricStanding(item, scoped, teamNumber);
				const stats = scoreDistribution(
					reports.map((report) => report.metrics?.[item.id]),
				);
				const formatted = format(standing.value, item.units);
				return {
					id: item.id,
					label: item.label,
					value: formatted,
					rank:
						standing.rank && item.showRank !== false
							? '#' + standing.rank
							: undefined,
					samples: stats?.count ?? 0,
					observations: reports.map((report) => report.metrics?.[item.id]),
					range: stats
						? format(stats.min, item.units) +
							' – ' +
							format(stats.max, item.units)
						: undefined,
					href:
						routePath('lookup.metric') +
						'?' +
						new URLSearchParams(detailParams(item.id)),
					accessibleLabel: `${item.label}, ${formatted}, ${standing.rank ? `Rank ${standing.rank} of ${standing.total}` : 'Unranked'}`,
				};
			}),
		})),
		...(source.eventUrl && season?.label === '2026'
			? legacyMetricCategories.map((category) => ({
					label: category.localizedName,
					rows: category.metrics.map((metric) => ({
						id: metric.path,
						label: metric.abbreviatedLocalizedName,
						value: '—',
						detail: false,
					})),
				}))
			: []),
		...(season?.label === '2026'
			? [
					{
						label: 'Overview',
						rows: [
							{
								id: 'rawLovatScore',
								label: 'Lovat Score',
								value:
									source.demoOverview?.[teamNumber]?.rawLovatScore.toFixed(1) ??
									'—',
								detail: false,
							},
							{
								id: 'opr',
								label: 'OPR',
								value: source.demoOverview?.[teamNumber]?.opr.toFixed(1) ?? '—',
								detail: false,
							},
							{
								id: 'noShows',
								label: 'No shows',
								value:
									source.demoOverview?.[teamNumber]?.noShows.toString() ?? '—',
								detail: false,
							},
						],
					},
				]
			: []),
	]);

	const desktopMetricGroups: MetricGroup[] = $derived.by(() => {
		const overviewRows = rawDesktopMetricGroups
			.filter((group) => group.label === 'Overview')
			.flatMap((group) => group.rows);
		return [
			...(overviewRows.length
				? [{ label: 'Overview', rows: overviewRows }]
				: []),
			...rawDesktopMetricGroups.filter((group) => group.label !== 'Overview'),
		];
	});

	const desktopBreakdowns = $derived([
		...(source.eventUrl && season?.label === '2026'
			? legacyBreakdowns.map((definition) => ({
					id: definition.path,
					label: definition.localizedName,
					segments: [],
					detail: false,
				}))
			: []),
		...(season?.breakdowns ?? []).map((item) => ({
			id: item.id,
			label: item.label,
			href:
				routePath('lookup.breakdown') +
				'?' +
				new URLSearchParams(detailParams(item.id)),
			segments: distribution(
				item.options,
				reports
					.map((report) => report.breakdowns?.[item.id])
					.filter(isAnswered),
			),
		})),
	]);
	function openDesktopDetail(id: string, target: RouteName) {
		onaction({
			type: 'navigation.open',
			route: target,
			params: detailParams(id),
		});
	}
</script>

{#snippet link(
	target: RouteName,
	item: string,
	label: string,
	value: string,
	subtitle?: string,
	formId?: string,
	icon?: string,
)}
	{@const search = detailParams(item, formId)}
	<a
		class="result"
		href={routePath(target) + '?' + new URLSearchParams(search)}
		onclick={(event) => {
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
				return;
			event.preventDefault();
			onaction({ type: 'navigation.open', route: target, params: search });
		}}
	>
		{#if icon}<img
				class="question-icon"
				src={`/design-assets/${icon}.svg`}
				alt=""
			/>{/if}
		<span class="result-label"
			><strong>{label}</strong>{#if subtitle}<small>{subtitle}</small
				>{/if}</span
		>
		<span class="detail-value"
			>{value} <img src="/design-assets/ee233.svg" alt="" /></span
		>
	</a>
{/snippet}

{#snippet reportLink(report: Report, value: string)}
	{@render link(
		'lookup.report',
		report.id,
		report.match ?? 'Team report',
		value,
		report.scouter ?? report.officialMatch?.color,
	)}
{/snippet}

{#snippet original(question: Question, answer: Answer)}
	{#if question.kind === 'photo'}
		{#each answerPhotos(answer) as photo}
			<FormAttachment class="answer-photo" src={photo} alt={question.label} />
		{:else}
			<p class="original-answer">No photo</p>
		{/each}
	{:else if Array.isArray(answer) && answer.length}
		<ul class="answer-chips">
			{#each answer as selection}<li>
					{answerText(question, selection)}
				</li>{/each}
		</ul>
	{:else}<p class="original-answer">{answerText(question, answer)}</p>{/if}
{/snippet}

{#snippet robotMedia()}{#if photo && brokenPhoto !== photo}
		<div class="robot-photo">
			<img
				src={photo}
				alt={`Team ${teamNumber} robot`}
				onerror={() => (brokenPhoto = photo)}
			/>
			{#if photos.length > 1}
				<div class="photo-navigation">
					<button
						type="button"
						aria-label="Previous robot photo"
						onclick={() =>
							(photoIndex = (photoIndex + photos.length - 1) % photos.length)}
						><Glyph name="chevron_left" size={24} /></button
					>
					<span>{photoIndex + 1} / {photos.length}</span>
					<button
						type="button"
						aria-label="Next robot photo"
						onclick={() => (photoIndex = (photoIndex + 1) % photos.length)}
						><Glyph name="chevron_right" size={24} /></button
					>
				</div>
			{/if}
		</div>
	{/if}{/snippet}

<section class="lookup" class:overview>
	<header>
		<IconButton
			variant="tertiary"
			label="Back"
			onclick={() => onaction({ type: 'navigation.back' })}
		>
			{#snippet icon()}<img src="/design-assets/0ccbb.svg" alt="" />{/snippet}
		</IconButton>
		<h1>
			{title}{metric || breakdown || ratingDetail || choiceDetail
				? ` - ${teamNumber}`
				: ''}
		</h1>
		<span></span>
	</header>
	<div
		class="lookup-body"
		bind:this={body}
		bind:clientHeight={bodyHeight}
		style:--lookup-body-height={`${bodyHeight}px`}
		style:--lookup-tabs-height={`${tabsHeight}px`}
		style:--lookup-team-height={`${teamHeaderHeight}px`}
		onscroll={(event) => {
			scrollTop = event.currentTarget.scrollTop;
			lookup.scrolls[scrollKey] = scrollTop;
		}}
	>
		{#if overview}
			{#if desktop}
				<WorkspaceHeader
					number={teamNumber}
					name={team?.name}
					logo={team?.logo}
					{account}
					rank={source.teamStandings?.[teamNumber]?.rank}
					record={source.teamStandings?.[teamNumber]?.record}
					event={workspace
						? (session.event?.name ?? source.label)
						: source.eventUrl
							? source.label
							: source.label + ' · Demo'}
					forms={(season?.forms ?? []).filter((form) =>
						reports.some((report) => report.forms?.[form.id]),
					)}
					active={section === 'Data'
						? selectedForm
							? 'form:' + selectedForm.id
							: lookup.tab
						: section}
					onsection={selectDesktopSection}
				/>
			{:else}
				<div class="lookup-hero">
					<div class="lookup-identity">
						{#if !desktop}<div class="compact-media">
								{@render robotMedia()}
							</div>{/if}
						<div class="team-header" bind:clientHeight={teamHeaderHeight}>
							<TeamLogo number={teamNumber} src={team?.logo} imageSize={38} />
							<h2>
								<strong
									>{teamNumber}<FavoriteTeamButton
										{account}
										number={teamNumber}
									/></strong
								>
								{#if team}<span>{team.name}</span>{/if}
							</h2>
							{#if source.teamStandings?.[teamNumber]}
								<div class="team-standing">
									<strong>#{source.teamStandings[teamNumber].rank}</strong
									><small>{source.teamStandings[teamNumber].record}</small>
								</div>
							{/if}
						</div>
					</div>
				</div>
				<div
					class="lookup-tabs lookup-sections"
					aria-label="Team Lookup sections"
				>
					{#each ['Overview', 'Data', 'Matches'] as name}
						<button
							type="button"
							aria-pressed={section === name}
							onclick={() => (lookup.section = name)}>{name}</button
						>
					{/each}
				</div>
			{/if}
			{#key section}<div
					class="section-panel"
					in:fly={{
						x: section === 'Overview' ? -12 : 12,
						duration: motionDuration(180),
					}}
				>
					{#if section === 'Overview'}
						<div class="desktop-overview">
							<DesktopLookupOverview>
								{#snippet main()}
									<div class="performance-card">
										<div class="desktop-hero-details">
											{#if reports.length}
												<div class="desktop-metrics" aria-label="Team metrics">
													{#each (season?.categories[0]?.metrics ?? []).slice(0, 5) as item (item.id)}
														{@const standing = metricStanding(
															item,
															scoped,
															teamNumber,
														)}
														<a
															class="metric-tile"
															href={routePath('lookup.metric') +
																'?' +
																new URLSearchParams(detailParams(item.id))}
															onclick={(event) =>
																follow(event, 'lookup.metric', item.id)}
														>
															<span
																>{format(
																	standing.value,
																	item.units,
																)}{#if standing.rank && item.showRank !== false}<small
																		>#{standing.rank}</small
																	>{/if}</span
															>
															<span>{item.label}</span>
															<Sparkline
																values={reports.map(
																	(report) => report.metrics?.[item.id],
																)}
															/>
														</a>
													{/each}
												</div>
											{/if}
										</div>
										{#if officialMatches.length}
											<MatchScoreChart {reports} wide />
										{:else}<section class="desktop-blank">
												<h3>Match history</h3>
												<p>No official match scores for this source.</p>
												{#if reports.length}<button
														class="text-action"
														onclick={() => selectDesktopSection('Metrics')}
														>View scouting metrics <Glyph
															name="chevron_right"
															size={18}
														/></button
													>{/if}
											</section>{/if}
									</div>
									{#if officialMatches.length}
										<ScoreDistribution
											series={[
												{
													label: 'Alliance',
													values: officialMatches.map(
														(r) => r.metrics?.scoreFor,
													),
												},
												{
													label: 'Opponent',
													values: officialMatches.map(
														(r) => r.metrics?.scoreAgainst,
													),
												},
												{
													label: 'Margin',
													values: officialMatches.map((r) => {
														const a = r.metrics?.scoreFor,
															b = r.metrics?.scoreAgainst;
														return a == null || b == null ? null : a - b;
													}),
												},
											]}
											description="Official alliance scores · not individual robot contribution"
										/>{/if}
								{/snippet}
								{#snippet side()}
									{#if photo && brokenPhoto !== photo}
										<div class="desktop-overview-media">
											{@render robotMedia()}
										</div>
									{/if}
									{#if officialMatches.length}
										<RecentResults
											reports={officialMatches}
											onview={() => selectDesktopSection('Matches')}
											compact
										/>
									{/if}
									<div class="data-provenance">
										<strong>{reports.length}</strong>
										{source.eventUrl
											? 'official qualification matches'
											: 'scouting reports'}<small
											>{source.eventUrl
												? 'Official event results from The Blue Alliance'
												: 'Data in selected source'}</small
										>
										{#if source.eventUrl}<a
												href={source.eventUrl}
												target="_blank"
												rel="noreferrer"
												>View tournament on The Blue Alliance <Glyph
													name="chevron_right"
													size={14}
												/></a
											>{/if}
									</div>
								{/snippet}
							</DesktopLookupOverview>
						</div>
						<div class="overview-panel compact-overview">
							{#if reports.length}
								{#each (season?.categories[0]?.metrics ?? []).slice(0, 3) as item (item.id)}
									{@const standing = metricStanding(item, scoped, teamNumber)}
									{@render link(
										'lookup.metric',
										item.id,
										item.label,
										format(standing.value, item.units),
									)}
								{/each}
								{#if source.eventUrl}
									<section class="event-overview">
										<h3>Event</h3>
										<a
											class="source-link"
											href={source.eventUrl}
											target="_blank"
											rel="noreferrer">{source.label}</a
										>
									</section>
									<MatchScoreChart {reports} />
								{/if}
							{:else}<p>No info for this team in {source.label}.</p>{/if}
						</div>
					{:else if section === 'Matches'}
						{#if desktop && source.eventUrl && source.id !== session.event?.id}
							<HistoricalMatches
								reports={officialMatches}
								event={source.label}
							/>
						{:else}<TeamMatchSchedule
								{desktop}
								{session}
								{onaction}
								team={teamNumber}
							/>{/if}
					{:else}
						{#if !desktop}
							<div class="source-field" bind:this={sourceField}>
								<LookupSourceSelect
									items={sourceItems}
									value={workspace?.form ?? (selectedForm ? 'custom' : 'lovat')}
									onchange={setSource}
								/>
							</div>
						{/if}
						{#if !selectedForm}
							<div
								class="lookup-tabs overview-tabs"
								class:pinned={tabsPinned}
								aria-label="Team lookup views"
								bind:clientHeight={tabsHeight}
							>
								{#each tabs as tab}<button
										aria-pressed={lookup.tab === tab}
										onclick={() => selectTab(tab)}>{tab}</button
									>{/each}
							</div>
						{/if}
						{#if desktop && selectedForm && !reports.some((report) => report.forms?.[selectedForm.id])}
							<section class="desktop-blank" aria-label={selectedForm.label}>
								<h3>{selectedForm.label}</h3>
								<p>No responses for this team and tournament.</p>
							</section>
						{:else if !reports.length && !desktop}<p>
								No {source.eventUrl ? 'published matches' : 'scouting reports'} for
								this team in {source.label}.
							</p>
						{:else}
							<div
								class="overview-panel"
								hidden={!!selectedForm || lookup.tab !== 'Metrics'}
							>
								{#if desktop}<MetricCards
										groups={desktopMetricGroups}
										onopen={(id) => openDesktopDetail(id, 'lookup.metric')}
									/>{:else}
									{#each season?.categories ?? [] as category (category.id)}
										<section class="metric-group">
											<a
												class="category"
												href={routePath('lookup.metric') +
													'?' +
													new URLSearchParams(
														detailParams(category.metrics[0].id),
													)}
												onclick={(event) =>
													follow(
														event,
														'lookup.metric',
														category.metrics[0].id,
													)}
												>{category.label}<img
													src="/design-assets/ee233.svg"
													alt=""
												/></a
											>
											<div class="metric-tiles">
												{#each category.metrics as item (item.id)}
													{@const standing = metricStanding(
														item,
														scoped,
														teamNumber,
													)}
													<a
														class="metric-tile"
														aria-label={`${item.label}, ${format(standing.value, item.units)}, ${standing.rank ? `Rank ${standing.rank} of ${standing.total}` : 'Unranked'}`}
														href={routePath('lookup.metric') +
															'?' +
															new URLSearchParams(detailParams(item.id))}
														onclick={(event) =>
															follow(event, 'lookup.metric', item.id)}
													>
														<span
															>{format(standing.value, item.units)}
															{#if standing.rank && item.showRank !== false}<small
																	>#{standing.rank}</small
																>{/if}</span
														>
														<span>{item.label}</span>
													</a>
												{/each}
											</div>
										</section>
									{/each}{/if}
							</div>
							<div
								class="overview-panel"
								hidden={!!selectedForm || lookup.tab !== 'Breakdowns'}
							>
								{#if desktop}<BreakdownGrid
										rows={desktopBreakdowns}
										onopen={(id) => openDesktopDetail(id, 'lookup.breakdown')}
									/>{:else}
									{#each season?.breakdowns ?? [] as item (item.id)}
										{@const values = reports
											.map((report) => report.breakdowns?.[item.id])
											.filter(isAnswered)}
										<section class="breakdown-card">
											{@render link(
												'lookup.breakdown',
												item.id,
												item.label,
												'',
											)}
											{#if values.length}<Segments
													segments={distribution(item.options, values)}
												/>{/if}
										</section>
									{:else}<p>
											No breakdowns configured for this season.
										</p>{/each}{/if}
							</div>
							<div
								class="overview-panel"
								hidden={!!selectedForm || lookup.tab !== 'Notes'}
							>
								{#key `${source.id}:${teamNumber}`}
									<LovatNotes
										{desktop}
										{reports}
										sourceLabel={source.label}
										edits={lookup.noteEdits}
										onedit={(id, text) => (lookup.noteEdits[id] = text)}
										reportHref={(id) =>
											routePath('lookup.report') +
											'?' +
											new URLSearchParams(detailParams(id))}
										onreport={(event, id) => follow(event, 'lookup.report', id)}
									/>
								{/key}
							</div>
							{#if selectedForm}
								{@const form = selectedForm}
								{@const responses = reports.filter(
									(report) => report.forms?.[form.id] != null,
								)}
								{#if desktop}<div class="form-title">
										<h3>{form.label}</h3>
										<small
											>{responses.length}
											{responses.length === 1 ? 'response' : 'responses'}</small
										>
									</div>{/if}
								<section
									class="form-answers"
									aria-label={desktop ? form.label : undefined}
								>
									{#each form.questions as question (form.id + ':' + question.id)}
										{@const rows = answers(form, question)}
										{@const aggregate = responses.length > 1}
										{@const chart =
											aggregate &&
											rows.length > 0 &&
											['boolean', 'single', 'multiple'].includes(question.kind)}
										<div
											class="answer-summary"
											class:aggregate={chart}
											class:spacious={question.kind === 'photo' ||
												question.kind === 'text' ||
												(question.kind === 'multiple' && !chart)}
										>
											{#if question.kind === 'text' || question.kind === 'photo'}
												<div class="question-heading">
													<img
														src={`/design-assets/${questionIcon[question.kind]}.svg`}
														alt=""
													/>
													<strong>{question.label}</strong>
												</div>
												{#key `${source.id}:${teamNumber}:${form.id}:${question.id}`}
													{#if question.kind === 'photo'}
														<FormPhotoCarousel
															label={question.label}
															photos={rows.flatMap(({ answer }) =>
																answerPhotos(answer),
															)}
														/>
													{:else}
														<NotePager
															label={question.label}
															notes={rows.map((row) =>
																noteRow(form, question, row.report, row.answer),
															)}
														/>
													{/if}
												{/key}
											{:else}
												{@const icon = questionIcon[question.kind]}
												{@const value =
													question.kind === 'rating' && aggregate && rows.length
														? `${format(rows.reduce((total, row) => total + Number(row.answer), 0) / rows.length)}${question.max ? '/' + question.max : ''}`
														: !aggregate &&
															  rows.length === 1 &&
															  ['rating', 'single', 'boolean'].includes(
																	question.kind,
															  )
															? answerText(question, rows[0].answer)
															: ''}
												{#if aggregate && rows.length}
													{@render link(
														question.kind === 'rating'
															? 'lookup.metric'
															: 'lookup.breakdown',
														question.id,
														question.label,
														value,
														undefined,
														form.id,
														icon,
													)}
												{:else}
													<div class="question-heading">
														<img src={`/design-assets/${icon}.svg`} alt="" />
														<div class="result-label">
															<strong>{question.label}</strong>
															{#if question.kind === 'multiple'}<small
																	>Multiple Select</small
																>{/if}
														</div>
														{#if value}<strong class="question-value"
																>{value}</strong
															>{/if}
													</div>
												{/if}
												{#if !rows.length}
													<p class="no-answer">No answer</p>
												{:else if chart && question.kind === 'multiple' && question.options}
													<div class="multi-breakdown">
														{#each distribution( question.options, rows.map((row) => row.answer) ) as item (item.id)}
															<div class="option">
																<span>{item.label}</span>
																<ProgressBar
																	label={item.label}
																	value={item.percent}
																	tone="accent"
																/>
															</div>
														{/each}
													</div>
												{:else if chart && question.kind === 'boolean'}
													{@const yes =
														(100 *
															rows.filter((row) => row.answer === true)
																.length) /
														rows.length}
													<Segments
														segments={[
															{ id: 'yes', label: 'Yes', percent: yes },
															{ id: 'no', label: 'No', percent: 100 - yes },
														]}
														form
													/>
												{:else if chart && question.kind === 'single' && question.options}
													<Segments
														segments={distribution(
															question.options,
															rows.map((row) => row.answer),
														)}
														form
													/>
												{:else if !aggregate && question.kind === 'multiple'}
													{@render original(question, rows[0].answer)}
												{/if}
											{/if}
										</div>
									{/each}
								</section>
							{/if}
						{/if}
					{/if}
				</div>{/key}
		{:else if ratingDetail && question}
			<MetricDetail
				metric={{
					path: question.id,
					localizedName: question.label,
					abbreviatedLocalizedName: question.label,
				}}
				form={ratingDetail}
				team={teamNumber}
				onmatch={openFormReport}
			/>
			{#if ratingDetail.points.length}
				<section>
					<h3>Form responses</h3>
					{#each ratingDetail.points as entry (entry.id)}
						{@const report = reports.find((row) => row.id === entry.id)}
						{#if report}{@render reportLink(
								report,
								answerText(question, entry.value),
							)}{/if}
					{/each}
				</section>
			{/if}
		{:else if choiceDetail}
			{#key `${form?.id}:${question?.id}`}
				<BreakdownDetail form={choiceDetail} onformreport={openFormReport} />
			{/key}
		{:else if metric}
			{@const standing = metricStanding(metric, scoped, teamNumber)}
			{@const difference =
				standing.value !== undefined && standing.average !== undefined
					? standing.value - standing.average
					: undefined}
			{#if category}<div class="lookup-tabs" aria-label="Category metrics">
					{#each category.metrics as item (item.id)}
						<button
							type="button"
							aria-pressed={item.id === metric.id}
							onclick={() => setMetric(item.id)}>{item.label}</button
						>
					{/each}
				</div>{/if}
			<div class="summary">
				<div>
					<strong
						>{format(standing.value, metric.units)}
						{#if standing.rank}<small
								aria-label={`Rank ${standing.rank} of ${standing.total}`}
								>#{standing.rank}</small
							>{/if}</strong
					><span>This team</span>
				</div>
				<div>
					<strong>{format(standing.average, metric.units)}</strong><span
						>All teams</span
					>
				</div>
				<div>
					<strong
						>{difference !== undefined && difference > 0 ? '+' : ''}{format(
							difference,
							metric.units,
						)}</strong
					><span>Difference</span>
				</div>
			</div>
			{#if detailMatches.length}<div
					class="chart"
					aria-label={`${metric.label} by match`}
				>
					<span class="chart-axis">{metric.label}</span>
					<div class="chart-ticks" aria-hidden="true">
						{#each chartScale.ticks as value}<span>{format(value)}</span>{/each}
					</div>
					<div
						class="chart-bars"
						style:--tick-spacing={`${225 / (chartScale.ticks.length - 1)}px`}
					>
						{#each detailMatches as entry (entry.id)}
							{@const value = entry.metrics?.[metric.id] ?? 0}
							<a
								href={routePath('lookup.report') +
									'?' +
									new URLSearchParams(detailParams(entry.id))}
								onclick={(event) => follow(event, 'lookup.report', entry.id)}
								aria-label={`${entry.match ?? 'Team report'}, ${format(value, metric.units)}`}
							>
								<span class="chart-plot"
									><span
										class="chart-column"
										style:--bar-height={`${Math.abs(chartPercent(value) - chartPercent(0))}%`}
										style:--bar-baseline={`${chartPercent(Math.min(value, 0))}%`}
										><span>{format(value)}</span></span
									></span
								>
								<small
									>{entry.match?.replace('Qualification ', 'Q') ??
										'Report'}</small
								>
							</a>
						{/each}
					</div>
				</div>{/if}
			<section>
				<h3>{source.eventUrl ? 'Qualification matches' : 'Match reports'}</h3>
				{#each reports.filter( (report) => isAnswered(report.metrics?.[metric.id]) ) as entry (entry.id)}
					{@render reportLink(
						entry,
						format(entry.metrics?.[metric.id] ?? undefined, metric.units),
					)}
				{:else}<p>No recorded values.</p>{/each}
			</section>
		{:else if breakdown}
			<div class="breakdown-tabs" aria-label="Breakdown segments">
				{#each breakdown.options as option (option.id)}
					<button
						aria-pressed={segment?.id === option.id}
						onclick={() => (breakdownFilter = option.id)}
						>{#if segment?.id === option.id}<img
								src="/design-assets/e1d2e.svg"
								alt=""
							/>{/if}{option.label}</button
					>
				{/each}
			</div>
			<section class="breakdown-reports">
				<h3>{source.label}</h3>
				{#each reports.filter((report) => report.breakdowns?.[breakdown.id] === segment?.id && segment) as entry (entry.id)}
					{@render reportLink(entry, '')}
				{:else}<p>No recorded matches for this segment.</p>{/each}
			</section>
		{:else if form && question}
			<section>
				{#each answers(form, question) as row (row.report.id)}
					<div class="answer">
						{@render reportLink(row.report, '')}{@render original(
							question,
							row.answer,
						)}
					</div>
				{:else}<p>No recorded answers.</p>{/each}
			</section>
		{:else if report}
			<section>
				<h3>{report.match ?? 'Team report'}</h3>
				{#if report.officialMatch}
					<p>{report.event} · {report.officialMatch.color} alliance</p>
					<p>Alliance {report.officialMatch.teams.join(', ')}</p>
					<p>Opponents {report.officialMatch.opponents.join(', ')}</p>
					<a
						class="source-link"
						href={report.officialMatch.url}
						target="_blank"
						rel="noreferrer">View on The Blue Alliance</a
					>
				{:else if report.scouter}
					<p>Scouted by {report.scouter}</p>
				{/if}
				{#if lookup.noteEdits[report.id] ?? report.note}<p>
						{lookup.noteEdits[report.id] ?? report.note}
					</p>{/if}
			</section>
			{#each (season?.categories ?? []).filter((group) => group.metrics.length) as category (category.id)}
				{@const captured = category.metrics.filter((item) =>
					isAnswered(report.metrics?.[item.id]),
				)}
				{#if captured.length}<section>
						<h3>{category.label}</h3>
						{#each captured as item (item.id)}<p>
								{item.label} · {format(
									report.metrics?.[item.id] ?? undefined,
									item.units,
								)}
							</p>{/each}
					</section>{/if}
			{/each}
			{#each season?.breakdowns ?? [] as item (item.id)}
				{@const value = report.breakdowns?.[item.id]}{#if value}<section>
						<h3>{item.label}</h3>
						<p>
							{item.options.find((option) => option.id === value)?.label ??
								value}
						</p>
					</section>{/if}
			{/each}
			{#each season?.forms ?? [] as item (item.id)}
				{#if report.forms?.[item.id]}<section>
						<h3>{item.label}</h3>
						{#each report.capturedFormQuestions?.[item.id] ?? item.questions as question (question.id)}
							{@const answer =
								report.forms?.[item.id]?.[
									question.id
								]}{#if isAnswered(answer)}<p>{question.label}</p>
								{@render original(question, answer)}{/if}
						{/each}
					</section>{/if}
			{/each}
		{:else}<p>Details are unavailable for this data source.</p>{/if}
	</div>
</section>

<style>
	.desktop-hero-details,
	.desktop-overview {
		display: none;
	}
	.lookup-hero,
	.lookup-identity {
		display: contents;
	}
	:global(.desktop-layout) .lookup {
		background: var(--mg-base, #171717);
	}
	:global(.desktop-layout) .lookup > header {
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		padding: 8px 12px 0;
	}
	:global(.desktop-layout) .lookup h1 {
		text-align: start;
		font:
			500 16px/24px Roboto,
			sans-serif;
	}
	:global(.desktop-layout) .lookup-body {
		padding: 0 18px 28px;
	}
	:global(.desktop-layout) .lookup-hero {
		display: block;
	}
	:global(.desktop-layout) .lookup-identity {
		display: block;
		min-width: 0;
	}
	:global(.desktop-layout) .compact-media {
		display: none;
	}
	.compact-media {
		display: contents;
	}
	:global(.desktop-layout) .robot-photo {
		height: auto;
		aspect-ratio: 1.6;
	}
	:global(.desktop-layout) .robot-photo img {
		height: 100%;
		top: 0;
	}
	:global(.desktop-layout) .team-header {
		position: static;
		min-width: 0;
		background: none;
		padding: 4px 8px 10px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	:global(.desktop-layout) .desktop-hero-details {
		display: grid;
		gap: 12px;
	}
	:global(.desktop-layout) .desktop-metrics {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
		gap: 10px;
	}
	:global(.desktop-layout) .desktop-metrics .metric-tile {
		min-width: 0;
		text-align: left;
		padding: 12px 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #262626);
	}
	:global(.desktop-layout) .desktop-metrics .metric-tile span:first-child {
		font-size: 21px;
		line-height: 26px;
	}
	:global(.desktop-layout) .source-field {
		max-width: none;
		display: flex;
		gap: 12px;
		align-items: end;
		flex-wrap: wrap;
	}
	:global(.desktop-layout) .source-field :global(.mg2-select) {
		min-width: 220px;
	}
	:global(.desktop-layout) .overview-panel:not([hidden]):has(.metric-group) {
		grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
		align-items: start;
		gap: 20px;
	}
	:global(.desktop-layout) .overview-panel:not([hidden]):has(.breakdown-card) {
		grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
		align-items: start;
		gap: 16px;
	}
	.data-provenance {
		font-size: 14px;
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: baseline;
		gap: 4px 8px;
		padding: 12px 14px;
		border-top: 1px solid var(--mg-line-subtle, #424242);
	}
	.data-provenance a {
		grid-column: 1/-1;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 12px;
		color: var(--mg-primary, #b59aff);
		text-decoration: none;
	}
	.data-provenance a:hover {
		text-decoration: underline;
	}
	.data-provenance strong {
		font-size: 22px;
		line-height: 26px;
		font-weight: 500;
	}
	.data-provenance small {
		grid-column: 1/-1;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		font-size: 12px;
	}
	.desktop-blank {
		padding: 20px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #262626);
	}
	.desktop-blank p {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.text-action {
		display: flex;
		align-items: center;
		gap: 6px;
		background: transparent;
		border: 0;
		color: var(--mg-primary, #b59aff);
		padding: 0;
		cursor: pointer;
	}
	:global(.desktop-layout) .lookup-sections,
	:global(.desktop-layout) .lookup.overview .overview-tabs,
	:global(.desktop-layout) .compact-overview {
		display: none;
	}
	:global(.desktop-layout) .section-panel {
		min-width: 0;
	}
	:global(.desktop-layout) .desktop-overview {
		display: grid;
		gap: 12px;
	}
	:global(.desktop-layout) .lookup-body .overview-panel {
		min-height: 0;
	}
	:global(.desktop-layout) .lookup-body .metric-tiles {
		grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
	}
	:global(.desktop-layout) .lookup-body .chart {
		width: min(100%, 860px);
		align-self: start;
	}
	.lookup {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: #1f1f1f;
	}
	header {
		display: grid;
		grid-template-columns: 44px 1fr 44px;
		align-items: center;
		padding: 12px 4px 8px;
	}
	h1 {
		font-size: 17px;
		font-weight: 500;
		text-align: center;
		line-height: 24px;
		margin: 0;
	}
	h2,
	h3 {
		margin: 0;
		font-weight: 500;
	}
	h3,
	.category {
		font:
			500 20px/26px Heebo,
			sans-serif;
	}
	.lookup-body {
		position: relative;
		overflow-anchor: none;
		overflow: auto;
		flex: 1;
		padding: 0 26px 26px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.lookup-body > * {
		flex-shrink: 0;
	}
	.robot-photo {
		/* The compact hero uses display:contents, so its photo is a flex item. */
		flex-shrink: 0;
		height: 212px;
		border-radius: 10px;
		overflow: hidden;
		position: relative;
	}
	.robot-photo img {
		position: absolute;
		width: 100%;
		height: 107.21%;
		object-fit: cover;
		top: 0.11%;
	}
	.photo-navigation {
		position: absolute;
		inset: auto 8px 8px auto;
		display: flex;
		gap: 4px;
		align-items: center;
		background: #171717db;
		border-radius: 8px;
		font-size: 12px;
	}
	.photo-navigation button {
		width: 34px;
		height: 36px;
		background: none;
		color: inherit;
		font-size: 23px;
		cursor: pointer;
	}
	.event-overview {
		padding: 12px;
		border: 1px solid #424242;
		background: #262626;
		border-radius: 8px;
	}
	.team-header {
		flex-shrink: 0;
		position: sticky;
		top: 0;
		z-index: 3;
		background: #1f1f1f;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 57px;
	}
	.team-header h2 {
		display: grid;
		font-size: 18px;
		line-height: 24px;
		font-weight: 400;
	}
	.team-header h2 strong {
		display: flex;
		align-items: center;
		font-size: 28px;
		line-height: 34px;
		font-weight: 500;
		letter-spacing: -1px;
	}
	.team-standing {
		margin-left: auto;
		display: grid;
		min-width: 48px;
	}
	.team-standing strong {
		font-size: 18px;
		font-weight: 500;
	}
	.team-standing small {
		font-size: 13px;
	}
	.overview-panel {
		display: grid;
		align-content: start;
		min-height: max(
			0px,
			calc(
				var(--lookup-body-height) - var(--lookup-team-height) -
					var(--lookup-tabs-height) - 10px
			)
		);
		gap: 10px;
	}
	.overview-panel[hidden] {
		display: none;
	}
	.question-heading {
		display: flex;
		align-items: center;
		gap: 12px;
		font:
			500 15px/22px Roboto,
			sans-serif;
	}
	.question-heading img,
	.answer-summary .result > img {
		flex-shrink: 0;
	}
	.question-heading strong {
		font-weight: 500;
	}
	.question-heading small {
		display: block;
		margin-top: 2px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	.question-value {
		margin-inline-start: auto;
		font-size: 16px;
		white-space: nowrap;
	}

	.lookup-tabs {
		display: flex;
		gap: 4px;
	}
	.overview-tabs {
		position: sticky;
		top: var(--lookup-team-height);
		z-index: 2;
		background: #1f1f1f;
	}
	.overview-tabs.pinned::after {
		content: '';
		position: absolute;
		inset: 100% -26px auto;
		height: 9px;
		background: #1f1f1f;
		border-bottom: 1px solid #424242;
		box-shadow: 0 4px 6px #0004;
		pointer-events: none;
	}
	.source-link {
		color: #b59aff;
	}

	.lookup-tabs button {
		flex: 1;
		background: transparent;
		color: #b7b7b7;
		padding: 8px 4px;
		border-radius: 8px;
		font:
			400 15px/20px Roboto,
			sans-serif;
		cursor: pointer;
		text-decoration: none;
		text-align: center;
	}
	.lookup-tabs button[aria-pressed='true'] {
		background: #424242;
		color: #e6e6e6;
		font-weight: 500;
	}
	.metric-group {
		display: grid;
		gap: 6px;
	}
	.category {
		display: flex;
		gap: 6px;
		align-items: center;
		color: inherit;
		text-decoration: none;
	}
	.metric-tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.metric-tile,
	.summary > div {
		background: #262626;
		border: 1px solid #424242;
		border-radius: 8px;
		min-width: 0;
		padding: 10px 9px;
		text-align: center;
		display: grid;
		gap: 2px;
		color: inherit;
		text-decoration: none;
	}
	.metric-tile span:first-child,
	.summary strong {
		font:
			500 18px/24px Roboto,
			sans-serif;
	}
	.metric-tile span:last-child {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.metric-tile span:last-child,
	.summary span {
		font:
			400 14px/20px Roboto,
			sans-serif;
		color: #b7b7b7;
	}
	.metric-tile small,
	.summary small {
		color: #b59aff;
		font:
			500 13px/18px Roboto,
			sans-serif;
		margin-left: 4px;
	}
	.result {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px;
		color: inherit;
		text-decoration: none;
		min-height: 42px;
	}
	.result-label {
		flex: 1;
		min-width: 0;
	}
	.result strong,
	.result small {
		display: block;
	}
	.result strong {
		font-weight: 500;
	}
	.result small,
	.original-answer {
		color: #b7b7b7;
	}
	.detail-value {
		display: flex;
		align-items: center;
		gap: 8px;
		text-align: right;
	}
	.breakdown-card,
	.answer-summary,
	.breakdown-reports .result,
	.answer .result,
	.chart {
		background: #262626;
		border: 1px solid #424242;
		border-radius: 8px;
		overflow: hidden;
	}
	.form-answers,
	.breakdown-reports {
		display: grid;
		gap: 10px;
	}
	.form-answers {
		margin-block-start: 15px;
	}
	:global(.desktop-layout) .form-answers {
		display: block;
		columns: 340px 3;
		column-gap: 12px;
		margin-top: 10px;
	}
	:global(.desktop-layout) .form-answers .answer-summary {
		border-radius: 8px;
		break-inside: avoid;
		margin-bottom: 12px;
		width: 100%;
		box-sizing: border-box;
	}
	:global(.desktop-layout) .form-answers .answer-summary.spacious {
		grid-column: span 1;
		min-width: 0;
	}
	.form-title {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	.form-title h3 {
		font:
			500 20px/26px Roboto,
			sans-serif;
	}
	.form-title small {
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
	.answer-summary {
		border-radius: 12px;
	}
	.answer-summary > .question-heading,
	.answer-summary .result {
		box-sizing: border-box;
		min-height: 54px;
		padding: 5px 15px;
		gap: 12px;
	}
	.answer-summary .result {
		font:
			500 15px/22px Roboto,
			sans-serif;
	}
	.answer-summary .result .detail-value {
		font-size: 16px;
		gap: 12px;
		white-space: nowrap;
	}
	.answer-summary.aggregate {
		background: #292929;
		border-radius: 7px;
	}
	.answer-summary.aggregate .result {
		min-height: 42px;
		padding: 9px 8px 9px 15px;
		gap: 8px;
	}
	.answer-summary.aggregate:has(.multi-breakdown) .result {
		padding-inline-start: 10px;
		gap: 7px;
	}
	.answer-summary.spacious {
		display: grid;
		gap: 12px;
		padding: 15px;
	}
	.answer-summary.spacious > .question-heading,
	.answer-summary.spacious .result {
		min-height: 24px;
		padding: 0;
	}
	.answer-summary.spacious .answer-chips {
		margin: 0;
	}
	.no-answer {
		margin: 0 15px 10px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
	:global(.answer-photo) {
		display: block;
		width: 100%;
		border-radius: 7px;
		object-fit: cover;
	}
	.multi-breakdown {
		display: grid;
		gap: 5px;
		padding: 0 14px 10px;
	}
	.option {
		display: grid;
		grid-template-columns: minmax(60px, 20%) minmax(0, 1fr);
		align-items: center;
		gap: 11px;
		font:
			400 12px/14px Roboto,
			sans-serif;
	}
	.option :global(.mg2-progress) {
		width: 100%;
	}
	.summary {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.summary > div {
		padding: 10px 3px;
		min-width: 0;
	}
	.chart {
		position: relative;
		display: flex;
		align-items: center;
		padding: 30px 10px 14px;
	}
	.chart-axis {
		writing-mode: vertical-rl;
		transform: rotate(180deg);
		font-size: 13px;
	}
	.chart-bars {
		display: flex;
		justify-content: space-around;
		flex: 1;
		min-width: 0;
		overflow: auto;
		padding: 16px 4px 0;
		background: repeating-linear-gradient(
				to bottom,
				#424242 0,
				transparent 1px calc(var(--tick-spacing) - 1px),
				#424242 var(--tick-spacing)
			)
			no-repeat 0 16px / 100% 225px;
	}
	.chart-bars a {
		flex: 1;
		min-width: 40px;
		display: grid;
		grid-template-rows: 225px auto;
		justify-items: center;
		align-items: end;
		gap: 4px;
		color: inherit;
		text-decoration: none;
	}
	.chart-column {
		width: 24px;
		height: var(--bar-height);
		min-height: 2px;
		max-height: 100%;
		background: #b59aff;
		border-radius: 4px 4px 0 0;
		position: absolute;
		bottom: var(--bar-baseline);
		left: 50%;
		translate: -50% 0;
	}
	.chart-ticks {
		align-self: start;
		height: 247px;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		color: #b7b7b7;
		padding-right: 8px;
		font-size: 13px;
		transform: translateY(5px);
	}
	.chart-plot {
		position: relative;
		display: block;
		width: 100%;
		height: 225px;
	}
	.chart-column span {
		position: absolute;
		left: 50%;
		bottom: 100%;
		transform: translateX(-50%);
		color: #b7b7b7;
		font-size: 13px;
	}
	.chart-bars small {
		background: #262626;
		color: #b7b7b7;
	}
	.breakdown-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.breakdown-tabs button {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		border: 1px solid #424242;
		background: #2d2d2d;
		color: inherit;
		border-radius: 8px;
		padding: 8px 12px;
		font:
			400 15px/20px Roboto,
			sans-serif;
	}
	.breakdown-tabs button[aria-pressed='true'] {
		background: #40356a;
		color: #dfd2ff;
	}
	.answer-chips {
		list-style: none;
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		padding: 0;
		margin: 0 10px 8px;
	}
	.answer-chips li {
		display: flex;
		align-items: center;
		min-height: 36px;
		border: 1px solid var(--mg-v2-color-border-edge, #ffffff14);
		border-radius: var(--mg-v2-radius-chip, 8px);
		padding: 4px 12px;
		background: var(--mg-v2-color-bg-chip-off, #ffffff14);
		color: var(--mg-v2-color-fg-primary, #e6e6e6);
		font:
			500 13px/16px Roboto,
			sans-serif;
	}

	a:focus-visible,
	button:focus-visible {
		outline: 2px solid #b59aff;
		outline-offset: -2px;
	}
</style>
