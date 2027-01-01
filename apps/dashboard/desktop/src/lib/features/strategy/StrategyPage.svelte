<script lang="ts">
	import MatchBrief from './briefing/MatchBrief.svelte';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import AllianceNotes from './AllianceNotes.svelte';
	import DesktopStrategy from './DesktopStrategy.svelte';
	import DesktopMatchStrip from './DesktopMatchStrip.svelte';
	import PredictionBar from '#lib/components/PredictionBar.svelte';
	import { numToStringRounded as fixed } from '#lib/metrics.ts';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import {
		Button,
		Dialog,
		IconButton,
		SearchField,
		TextArea,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import TeamIdentity from '#lib/shared/components/TeamIdentity.svelte';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	import Whiteboard from '#lib/features/strategy/Whiteboard.svelte';
	import {
		validComposition,
		type Phase,
	} from '#lib/features/strategy/model.ts';
	import {
		categoryMetricsQuery,
		matchPredictionQuery,
		qualificationForecastQuery,
		type QualificationForecastRow,
		type MatchPrediction,
	} from '#lib/api/endpoints.ts';
	import { lovatAPI as api, raise } from '#lib/api/client.ts';
	import type { MatchSummary } from '#lib/data/model.ts';
	import {
		bonusNames,
		matchScoreboard,
	} from '#lib/features/reports/matchScoreboard.ts';
	import { formatAnalysisValue, allianceAnalysisParams } from './analysis.ts';
	import { toast } from '#lib/toast.svelte.ts';
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const store = $derived(session.strategy),
		admin = $derived(session.user?.role === 'admin'),
		plan = $derived(store.plan),
		home = $derived(route === 'strategy.home'),
		tool = $derived(
			['strategy.predictor', 'strategy.alliance'].includes(route),
		),
		allianceOnly = $derived(route === 'strategy.alliance');
	const event = $derived(session.event);
	const desktopView = $derived(
		!desktop
			? undefined
			: home
				? 'home'
				: route === 'strategy.plans'
					? 'plans'
					: route === 'strategy.rankings'
						? 'rankings'
						: route === 'strategy.predictor'
							? 'predictor'
							: route === 'strategy.alliance'
								? 'alliance'
								: undefined,
	);
	const teamNames = $derived(
		new Map((session.roster ?? []).map((team) => [team.number, team.name])),
	);
	let forecastRevision = $state(0);
	const canViewPlan = $derived(!!plan && (!plan.private || admin));
	const strategyOverview = $derived(
		route === 'strategy.match' && canViewPlan && store.tab === 'Overview',
	);
	const plannedMatch = $derived(
		session.schedule?.eventId === event?.id
			? session.schedule?.matches.find(
					(candidate) => candidate.key === plan?.matchKey,
				)
			: undefined,
	);
	const showMatchBonuses = $derived(
		!!event?.id.startsWith('2026') && plannedMatch?.level === 'qualification',
	);
	const officialBonuses = $derived(
		showMatchBonuses && plannedMatch?.phase === 'completed' && event
			? matchScoreboard(event.id, plannedMatch)
			: undefined,
	);
	let scoringRates = $state<Record<number, unknown>>({});
	const rankingTabs = ['Rankings', 'RPs', 'Record'] as const;
	let rankingTab = $state<(typeof rankingTabs)[number]>('Rankings');
	let rankingSearch = $state(false);
	let registeredTeams = $state<Set<number>>(new Set());
	let query = $state(''),
		picker = $state<number | null>(null),
		error = $state(''),
		loading = $state(false),
		prediction = $state<MatchPrediction>(),
		forecast = $state<QualificationForecastRow[]>([]),
		request = 0;
	$effect(() => {
		const message = store.storageNotice;
		const canRetry = admin;
		if (
			!message ||
			message === 'Saving…' ||
			!untrack(() => store.showStorageNotice(message))
		)
			return;
		untrack(() =>
			toast.show(message, {
				tone: 'error',
				action: canRetry
					? { label: 'Retry', run: () => store.retrySync() }
					: undefined,
			}),
		);
	});
	$effect(() => {
		const message = error;
		if (message && picker === null) untrack(() => toast.error(message));
	});
	$effect(() => {
		const params = (page.shallow?.url ?? page.url).searchParams;
		const id = params.get('plan');
		const phase = params.get('phase');
		if (
			phase &&
			[
				'auto',
				'transition',
				'inactive',
				'active',
				'endgame',
				'teleop',
			].includes(phase)
		)
			untrack(() => (store.phase = phase as Phase));
		if (id) untrack(() => (store.planId = id));
	});
	$effect(() => {
		const id = plan?.id;
		const target = route;
		untrack(() => {
			if (
				id &&
				plan &&
				target === 'strategy.match' &&
				plan.participants.length === 6
			)
				store.slots = [...plan.participants];
		});
	});
	const tab = $derived(store.tab);
	const shownTeams = $derived(
		store.slots
			.slice(
				store.selectedAlliance === 'red' ? 0 : 3,
				store.selectedAlliance === 'red' ? 3 : 6,
			)
			.filter((n): n is number => n !== null),
	);
	const analysisTeams = $derived(
		allianceOnly
			? store.slots.slice(0, 3).filter((n): n is number => n !== null)
			: shownTeams,
	);
	const allianceStats = $derived(
		allianceOnly || store.selectedAlliance === 'red'
			? prediction?.redAlliance
			: prediction?.blueAlliance,
	);
	$effect(() => {
		const teams = strategyOverview ? analysisTeams : [];
		const revision = session.dataRevision;
		let current = true;
		untrack(() => {
			scoringRates = {};
			if (!teams.length || session.data.kind !== 'api') return;
			for (const team of teams)
				void categoryMetricsQuery(team)
					.fn()
					.then(
						(result) => {
							if (current && revision === session.dataRevision)
								scoringRates = {
									...scoringRates,
									[team]: result.fuelPerSecond,
								};
						},
						() => {},
					);
		});
		return () => {
			current = false;
		};
	});
	const fuel = {
		title: 'Predicted Fuel',
		field: 'fuelScored',
		unit: '',
	} as const;
	const averagePoints = {
		title: 'Average Points',
		field: 'averagePoints',
		unit: '',
	} as const;
	const roster = $derived(
		(session.roster ?? []).filter((team) =>
			`${team.number} ${team.name}`.toLowerCase().includes(query.toLowerCase()),
		),
	);
	const plans = $derived(
		store.plans
			.filter((item) => item.eventId === event?.id && (!item.private || admin))
			.slice()
			.sort((a, b) =>
				a.label.localeCompare(b.label, undefined, { numeric: true }),
			),
	);
	const ownMatches = $derived(
		session.schedule?.eventId === event?.id
			? (session.schedule?.matches.filter((match) =>
					[...match.red, ...match.blue].includes(session.user?.team ?? 0),
				) ?? [])
			: [],
	);
	const forecastRows = $derived(
		forecast
			.map((row, index) => ({
				...row,
				rank: index + 1,
				team: session.roster?.find((team) => team.number === row.teamNumber),
			}))
			.filter(
				(row) =>
					!rankingSearch ||
					`${row.teamNumber} ${row.team?.name ?? ''}`
						.toLowerCase()
						.includes(query.trim().toLowerCase()),
			),
	);
	const title = $derived(
		desktop && route === 'strategy.match' && plan
			? 'Match strategy · ' + plan.label
			: desktop && route === 'strategy.board'
				? 'Match whiteboard'
				: desktop && route === 'strategy.rankings'
					? 'Predicted qualification rankings'
					: home
						? 'Strategy'
						: route === 'strategy.plans'
							? 'Match Plans'
							: route === 'strategy.predictor'
								? 'Match Predictor'
								: route === 'strategy.alliance'
									? 'Alliance Viewer'
									: route === 'strategy.rankings'
										? 'Predicted Rankings'
										: route === 'strategy.board'
											? `${plan?.label ?? 'Whiteboard'} · ${store.phase}`
											: `${event?.name ?? 'Strategy'} - ${plan?.label ?? ''}`,
	);
	const ownAlliance = $derived(
		plan
			? (() => {
					const index = plan.participants.indexOf(session.user?.team ?? 0);
					return index < 0
						? []
						: plan.participants.slice(index < 3 ? 0 : 3, index < 3 ? 3 : 6);
				})()
			: [],
	);
	const boardParticipants = $derived(plan?.participants ?? []);
	$effect(() => {
		const target = route;
		if (target === 'strategy.predictor' || target === 'strategy.alliance')
			return () => {
				request++;
				store.slots = [null, null, null, null, null, null];
				store.selectedAlliance = 'blue';
				picker = null;
			};
	});
	const opponents = $derived(
		plan?.participants.filter((team) => !ownAlliance.includes(team)) ?? [],
	);
	$effect(() => {
		if (
			(route !== 'strategy.plans' && route !== 'strategy.match' && !home) ||
			!event ||
			session.schedule?.eventId === event.id
		)
			return;
		untrack(() => {
			void session.loadSchedule().catch(() => {
				error = 'Could not load the event’s matches.';
			});
		});
	});
	$effect(() => {
		const teams = ownAlliance;
		if (route !== 'strategy.match' || !canViewPlan || !teams.length) return;
		let active = true;
		untrack(() => {
			registeredTeams = new Set();
			if (session.data.kind !== 'api') return;
			void Promise.all(
				teams.map(async (team) => {
					const response = await api.get(
						`/v1/manager/registeredteams/${team}/registrationstatus`,
					);
					return response.ok &&
						response.json<{ status: string }>().status.startsWith('REGISTERED_')
						? team
						: null;
				}),
			)
				.then((results) => {
					if (active)
						registeredTeams = new Set(
							results.filter((team): team is number => team !== null),
						);
				})
				.catch(() => {});
		});
		return () => {
			active = false;
		};
	});
	const phases = [
		{ id: 'auto', label: 'Auto', accessible: 'Autonomous whiteboard' },
		{
			id: 'transition',
			label: 'Transition',
			accessible: 'Transition whiteboard',
		},
		{ id: 'inactive', label: 'Inactive', accessible: 'Inactive whiteboard' },
		{ id: 'active', label: 'Active', accessible: 'Active whiteboard' },
		{ id: 'endgame', label: 'Endgame', accessible: 'Endgame whiteboard' },
	] as const;
	const phaseStrokes = (phase: Phase) =>
		plan?.boards[phase] ??
		(phase === 'active' ? plan?.boards.teleop : undefined) ??
		[];
	const strokePath = (stroke: { points: [number, number][] }) =>
		stroke.points
			.map((p, i) => `${i ? 'L' : 'M'}${p[0] * 368} ${p[1] * 748}`)
			.join(' ');
	const back = () => onaction({ type: 'navigation.back' });
	function run(fn: () => void) {
		error = '';
		try {
			fn();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save.';
		}
	}
	function openMatch(match: MatchSummary | null | undefined) {
		if (!event || !match) return;
		run(() => {
			store.openMatch(event!.id, match);
			store.slots = [...match.red, ...match.blue];
			store.tab = 'Overview';
			onaction({
				type: 'navigation.open',
				route: 'strategy.match',
				params: { plan: store.planId },
			});
		});
	}
	function openPlan(item: NonNullable<typeof plan>) {
		store.planId = item.id;
		store.tab = 'Overview';
		onaction({
			type: 'navigation.open',
			route: 'strategy.match',
			params: { plan: item.id },
		});
	}
	function openQuickBoard() {
		run(() => {
			store.quick(event?.id);
			store.phase = 'auto';
			onaction({
				type: 'navigation.open',
				route: 'strategy.board',
				params: { plan: store.planId, phase: store.phase },
			});
		});
	}
	function select(number: number) {
		if (picker === null) return;
		if (
			store.slots
				.slice(0, allianceOnly ? 3 : 6)
				.some((n, index) => n === number && index !== picker)
		) {
			error = 'A team can only occupy one station.';
			return;
		}
		store.slots = store.slots.map((n, index) =>
			index === picker ? number : n,
		);
		picker = null;
		query = '';
		error = '';
	}
	async function predict() {
		const count = allianceOnly ? 3 : 6,
			slots = allianceOnly ? store.slots.slice(0, 3) : store.slots;
		const invalid = validComposition(slots, count);
		prediction = undefined;
		loading = false;
		const id = ++request;
		if (invalid) {
			error = slots.some((n) => n !== null) ? invalid : '';
			return;
		}
		loading = true;
		error = '';
		try {
			if (session.data.kind === 'mock') {
				const score = (team: number) => 80 + (team % 90);
				const red = slots.slice(0, 3).map((n) => n!);
				const blue = slots.slice(3, 6).map((n) => n!);
				const rs = red.reduce((s, n) => s + score(n), 0),
					bs = blue.reduce((s, n) => s + score(n), 0);
				const alliance = (teams: number[], total: number) => ({
					teams: teams.map((team) => ({
						team,
						fuelScored: Math.round(score(team) * 0.75),
						role: null,
						averagePoints: score(team),
						paths: [],
					})),
					totalPoints: total,
					l1StartTime: [],
					l2StartTime: [],
					l3StartTime: [],
					totalFuelOutputted: teams.reduce(
						(sum, team) => sum + Math.round(score(team) * 0.75),
						0,
					),
					totalBallThroughput: 0,
				});
				prediction = {
					redWinning: allianceOnly ? null : rs / (rs + bs),
					blueWinning: allianceOnly ? null : bs / (rs + bs),
					redAlliance: alliance(red, rs),
					blueAlliance: alliance(blue, bs),
				};
			} else if (allianceOnly) {
				const response = await api.get(
					'/v1/analysis/alliance',
					allianceAnalysisParams(slots as number[]),
				);
				if (!response.ok) raise(response, 'Alliance data is unavailable.');
				const result = response.json<MatchPrediction['redAlliance']>();
				if (id === request)
					prediction = {
						redWinning: null,
						blueWinning: null,
						redAlliance: result,
						blueAlliance: result,
					};
			} else {
				const result = await matchPredictionQuery(
					slots.slice(0, 3) as number[],
					slots.slice(3, 6) as number[],
				).fn();
				if (id === request) prediction = result;
			}
		} catch (e) {
			if (id === request)
				error = e instanceof Error ? e.message : 'Prediction unavailable.';
		} finally {
			if (id === request) loading = false;
		}
	}
	$effect(() => {
		const key =
			store.slots.join(',') +
			'|' +
			route +
			'|' +
			canViewPlan +
			'|' +
			session.dataRevision;
		untrack(() => {
			if (tool || (route === 'strategy.match' && canViewPlan)) void predict();
		});
		return () => {
			request++;
		};
	});
	$effect(() => {
		if (route !== 'strategy.rankings' || !event) return;
		forecastRevision;
		const eventId = event.id;
		const id = ++request;
		untrack(() => {
			loading = true;
			error = '';
			void (async () => {
				try {
					if (session.data.kind === 'mock') {
						forecast = session.standings.map((row) => ({
							teamNumber: row.team.number,
							rankingPoints: row.rankingPoints ?? null,
							matchesPlayed: row.played ?? 0,
							wins: Number(row.record?.split('-')[0] ?? 0),
							losses: Number(row.record?.split('-')[1] ?? 0),
							ties: Number(row.record?.split('-')[2] ?? 0),
						}));
					} else {
						const rows = await qualificationForecastQuery(eventId).fn();
						if (id === request) forecast = rows;
					}
				} catch (e) {
					if (id === request)
						error = e instanceof Error ? e.message : 'Forecast unavailable.';
				} finally {
					if (id === request) loading = false;
				}
			})();
		});
		return () => {
			request++;
		};
	});
</script>

<Page
	{title}
	large={home || desktop}
	titleRowActions={desktop}
	back={home ? undefined : back}
	wash={!desktop && (home || route === 'strategy.plans')}
	docked={home}
	fullscreen={!desktop && route === 'strategy.board'}
>
	{#snippet actions()}
		{#if desktop && route === 'strategy.plans' && admin && (session.matchStatus?.next || ownMatches[0])}
			<Button
				onclick={() => openMatch(session.matchStatus?.next ?? ownMatches[0])}
				>Create match plan</Button
			>
		{:else if desktop && route === 'strategy.home' && admin}
			<Button
				variant="secondary"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'settings.export' })}
				>Export data</Button
			>
		{:else if !desktop && route === 'strategy.rankings'}
			<IconButton
				label={rankingSearch ? 'Close search' : 'Search rankings'}
				variant="tertiary"
				onclick={() => {
					rankingSearch = !rankingSearch;
					query = '';
				}}
			>
				{#snippet icon()}<img
						src="/design-assets/cc651.svg"
						width="24"
						height="24"
						alt=""
					/>{/snippet}
			</IconButton>
		{/if}
	{/snippet}
	{#if loading}<div
			class="forecast-loading"
			aria-label="Loading forecast"
			role="status"
			aria-busy="true"
		>
			{#each [0, 1, 2] as item (item)}<div class="skeleton"></div>{/each}
		</div>{/if}
	{#if desktopView}
		{#key desktopView}
			<DesktopStrategy
				view={desktopView}
				{session}
				{plans}
				matches={ownMatches}
				forecast={forecastRows}
				{prediction}
				{loading}
				onopenmatch={openMatch}
				onopenplan={openPlan}
				ontool={(target) =>
					onaction({ type: 'navigation.open', route: target })}
				onpick={(index) => {
					picker = index;
					query = '';
				}}
				onrun={() =>
					desktopView === 'rankings' ? forecastRevision++ : void predict()}
				onlookup={(team) => onaction({ type: 'lookup.team', team })}
				onquick={admin ? openQuickBoard : undefined}
			/>
		{/key}
	{:else if home}
		<div class="strategy-menu">
			<p class="section-label">Match Strategy</p>
			<button
				class="list-row card"
				disabled={!session.matchStatus?.next}
				onclick={() => openMatch(session.matchStatus?.next)}
				><span class="text"
					><strong
						>{event?.team ? `${event.team}’s next match` : 'Next match'}</strong
					><small
						>{session.matchStatus?.next?.label ?? 'No upcoming match'}</small
					></span
				><img
					src="/design-assets/ee233.svg"
					width="18"
					height="18"
					alt=""
				/></button
			>
			<button
				class="list-row card"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'strategy.plans' })}
				><span class="text"
					><strong>Match Plans</strong><small
						>{ownMatches
							.map((match) => match.label)
							.slice(0, 6)
							.join(', ') || 'No scheduled matches'}</small
					></span
				><img
					src="/design-assets/ee233.svg"
					width="18"
					height="18"
					alt=""
				/></button
			>
			<p class="section-label">Tools</p>
			{#each [{ label: 'Predicted Qual Rankings', route: 'strategy.rankings', hint: 'Qualification forecast' }, { label: 'Match Predictor', route: 'strategy.predictor', hint: 'Custom teams' }, { label: 'Alliance Viewer', route: 'strategy.alliance', hint: 'Custom teams' }] as entry}<button
					class="list-row card"
					onclick={() =>
						onaction({
							type: 'navigation.open',
							route: entry.route as
								| 'strategy.rankings'
								| 'strategy.predictor'
								| 'strategy.alliance',
						})}
					><span class="text"
						><strong>{entry.label}</strong><small>{entry.hint}</small></span
					><img
						src="/design-assets/ee233.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>{/each}
			{#if admin}
				<button
					class="list-row card"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'settings.export' })}
					><span class="text"><strong>Export Data</strong></span><img
						src="/design-assets/ee233.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>
				<button
					class="list-row card"
					onclick={() =>
						run(() => {
							store.quick(event?.id);
							store.phase = 'auto';
							onaction({
								type: 'navigation.open',
								route: 'strategy.board',
								params: { plan: store.planId, phase: store.phase },
							});
						})}
					><span class="text"><strong>Quick Whiteboard</strong></span><img
						src="/design-assets/ee233.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>{/if}
		</div>
	{:else if route === 'strategy.plans'}
		<SearchField
			label="Search match plans"
			bind:value={query}
		/>{#each ownMatches.filter((match) => match.label
				.toLowerCase()
				.includes(query.trim().toLowerCase())) as match (match.key)}
			<button class="list-row card" onclick={() => openMatch(match)}>
				<span class="text"><strong>{match.label}</strong></span>
				<img src="/design-assets/ee233.svg" width="16" height="16" alt="" />
			</button>
		{/each}
		{#each plans.filter((item) => !item.private && !ownMatches.some((match) => match.key === item.matchKey) && item.label
					.toLowerCase()
					.includes(query.toLowerCase())) as item}<button
				class="list-row card"
				onclick={() => {
					store.planId = item.id;
					store.tab = 'Overview';
					onaction({
						type: 'navigation.open',
						route: 'strategy.match',
						params: { plan: item.id },
					});
				}}
				><span class="text"
					><strong>{item.label}</strong><small
						>{new Date(item.updatedAt).toLocaleString()}</small
					></span
				><img
					src="/design-assets/ee233.svg"
					width="16"
					height="16"
					alt=""
				/></button
			>{/each}{#if !ownMatches.length && !plans.some((item) => !item.private)}<EmptyState
				title="No match plans"
			/>{/if}
	{:else if route === 'strategy.board'}
		{#if plan && (!plan.private || admin)}{#key desktop ? store.phase : 'narrow'}<Whiteboard
					teams={session.roster ?? []}
					redTeams={plan.participants.slice(0, 3)}
					blueTeams={plan.participants.slice(3, 6)}
					markers={boardParticipants.map(
						(team, index) =>
							plan.markers?.[store.phase]?.find(
								(marker) => marker.team === team,
							) ?? {
								team,
								x: 0.25 + (index % 3) * 0.25,
								y: index < 3 ? 0.8 : 0.2,
							},
					)}
					onmarkers={(markers) => store.saveMarkers(markers)}
					strokes={phaseStrokes(store.phase)}
					editable={admin}
					{desktop}
					phase={store.phase}
					matchLabel={plan.label}
					onphase={(phase) => {
						store.phase = phase;
						onaction({
							type: 'navigation.open',
							route: 'strategy.board',
							params: { plan: store.planId, phase },
						});
					}}
					temporary={plan.private && plan.matchKey === null}
					onsave={(strokes) => store.saveBoard(strokes)}
					onclose={back}
				/>{/key}{:else}<EmptyState
				title="Board unavailable"
				body="This board is not shared with your current role."
			/>{/if}
	{:else if route === 'strategy.rankings'}
		<div
			class="ranking-tabs"
			use:tabFocus={{
				key: 'forecast-ranking',
				active: rankingTab,
				variant: 'tabs',
			}}
		>
			{#each rankingTabs as value}<button
					data-motion-tab={value}
					aria-pressed={rankingTab === value}
					onclick={() => (rankingTab = value)}>{value}</button
				>{/each}
		</div>
		{#if rankingSearch}<SearchField
				label="Search rankings"
				bind:value={query}
			/>{/if}
		{#if !loading}
			{#each forecastRows as row (row.teamNumber)}
				<button
					class="forecast-team"
					use:teamColor={row.teamNumber}
					onclick={() =>
						onaction({ type: 'lookup.team', team: row.teamNumber })}
				>
					<TeamLogo
						number={row.teamNumber}
						src={row.team?.branding.logo}
						color={row.team?.branding.color}
						imageSize={38}
					/>
					<span class="slot-label">
						<strong
							>{row.teamNumber}{row.team ? ' - ' + row.team.name : ''}<img
								src="/design-assets/ee233.svg"
								width="14"
								height="14"
								alt=""
							/></strong
						>
						<small
							>{row.rankingPoints ?? '—'} RP / {row.matchesPlayed || '—'} QM</small
						>
					</span>
					<span class="forecast-value"
						>{rankingTab === 'Rankings'
							? row.rank
							: rankingTab === 'RPs'
								? (row.rankingPoints ?? '—')
								: [row.wins, row.losses, row.ties].join('-')}</span
					>
				</button>
			{:else}<EmptyState
					title={rankingSearch && query
						? 'No matching teams'
						: 'Forecast unavailable'}
				/>{/each}
		{/if}
	{:else if tool || route === 'strategy.match'}
		<div class="match-strategy" class:desktop>
			{#if route === 'strategy.match'}
				{#if !plan || (plan.private && !admin)}<EmptyState
						title="No strategy plan yet"
					/>{:else}
					{#if desktop && plannedMatch}
						<DesktopMatchStrip
							match={plannedMatch}
							names={teamNames}
							onopen={() =>
								onaction({
									type: 'navigation.open',
									route:
										plannedMatch?.phase === 'completed'
											? 'match.post.blue'
											: 'match.pre.blue',
									params: { match: plannedMatch!.key },
								})}
						/>
					{/if}
					{#if !desktop || !plannedMatch}
						{#each [{ label: 'Your alliance', teams: ownAlliance }, { label: 'Opponents', teams: opponents.length === 3 ? opponents : [] }] as group, index (group.label)}
							{#if group.teams.length}
								{#if index && ownAlliance.length}<div class="strategy-versus">
										vs
									</div>{/if}
								<div class="alliance-chips" aria-label={group.label}>
									{#each group.teams as number (number)}
										{@const team = session.roster?.find(
											(entry) => entry.number === number,
										)}
										<button
											class:lovat-team={group.label === 'Your alliance' &&
												registeredTeams.has(number)}
											use:teamColor={{ number, flat: !allianceOnly }}
											onclick={() =>
												onaction({ type: 'lookup.team', team: number })}
										>
											{#if team}<TeamIdentity {team} stacked />{:else}<strong
													>{number}</strong
												>{/if}
										</button>
									{/each}
								</div>{/if}
						{/each}
					{/if}
					<div
						class="tabs"
						use:tabFocus={{ key: 'strategy', active: tab, variant: 'tabs' }}
					>
						{#each desktop && plannedMatch ? ['Overview', 'Whiteboards', 'Notes', 'Briefing'] : ['Overview', 'Whiteboards', 'Notes'] as value}<button
								data-motion-tab={value}
								aria-pressed={tab === value}
								onclick={() => (store.tab = value)}>{value}</button
							>{/each}
					</div>
					{#if desktop && tab === 'Briefing' && plannedMatch && plan.eventId === event?.id}
						<MatchBrief
							{session}
							match={plannedMatch}
							onlookup={(team) => onaction({ type: 'lookup.team', team })}
							onreport={(report, team) =>
								onaction({
									type: 'navigation.open',
									route: 'raw.overview',
									params: { report, team: String(team) },
								})}
						/>
					{:else if tab === 'Whiteboards'}<div class="board-grid">
							{#each phases as phase}<button
									class="phase-board"
									aria-label={phase.accessible}
									onclick={() => {
										store.phase = phase.id;
										onaction({
											type: 'navigation.open',
											route: 'strategy.board',
											params: { plan: store.planId, phase: phase.id },
										});
									}}
								>
									<span class="board-surface"
										><span class="field-miniature"
											><img
												src="/design-assets/fcd7d.svg"
												width="748"
												height="367.628"
												alt=""
											/><svg viewBox="0 0 368 748" aria-hidden="true"
												>{#each phaseStrokes(phase.id) as stroke}<path
														d={strokePath(stroke)}
														fill="none"
														stroke={stroke.color}
														stroke-width={stroke.width}
														stroke-linecap="round"
													/>{/each}</svg
											></span
										></span
									><span>{phase.label}</span>
								</button>{/each}
						</div>
					{/if}
				{/if}
			{/if}
			{#if tool || strategyOverview}
				{#if allianceOnly}
					<div class="alliance-summary">
						<h2>Lineup</h2>
						<section
							class="alliance-totals"
							aria-label="Alliance totals"
							aria-live="polite"
							aria-busy={loading}
						>
							<span class="analysis-value">
								<small>Avg. fuel output</small>
								<strong
									>{formatAnalysisValue(
										allianceStats?.totalFuelOutputted,
									)}</strong
								>
							</span>
							<span class="analysis-value">
								<small>Avg. points</small>
								<strong
									>{formatAnalysisValue(allianceStats?.totalPoints)}</strong
								>
							</span>
							{#if loading}<span class="alliance-loading" role="status"
									>Loading alliance metrics…</span
								>{/if}
						</section>
					</div>
				{/if}
				{#if tool}<div class="alliances" class:single={allianceOnly}>
						{#each [0, ...(allianceOnly ? [] : [1])] as alliance}<div>
								{#each [0, 1, 2] as station}{@const index =
										alliance * 3 + station}{@const team = session.roster?.find(
										(team) => team.number === store.slots[index],
									)}<button
										class="slot"
										class:empty-slot={!team}
										use:teamColor={{
											number: team?.number ?? 0,
											flat: !allianceOnly,
										}}
										aria-label={`${alliance === 0 ? 'R' : 'B'}${station + 1}: ${team?.number ?? 'Choose team'}`}
										onclick={() => {
											picker = index;
											query = '';
										}}
										>{#if team}<TeamLogo
												number={team.number}
												src={team.branding.logo}
												color={team.branding.color}
												imageSize={38}
											/><span class="slot-label"
												><strong>{team.number}</strong><small>{team.name}</small
												></span
											>{:else}Choose team{/if}</button
									>{/each}
							</div>
							{#if alliance === 0 && !allianceOnly}<span class="versus">vs</span
								>{/if}{/each}
					</div>{/if}
				{#if !allianceOnly}<PredictionBar
						red={prediction?.redAlliance.totalPoints ?? null}
						blue={prediction?.blueAlliance.totalPoints ?? null}
						probability={prediction?.redWinning ?? null}
					/>
					<div class="tabs">
						{#each ['red', 'blue'] as alliance}<button
								aria-pressed={store.selectedAlliance === alliance}
								onclick={() =>
									(store.selectedAlliance = alliance as 'red' | 'blue')}
								>{alliance === 'red' ? 'Red' : 'Blue'}</button
							>{/each}
					</div>{/if}
				{#if strategyOverview}
					<section
						class="alliance-analysis analysis-breakdown"
						aria-label="Alliance breakdown"
					>
						<div class="analysis-heading">
							<h2>
								{store.selectedAlliance === 'red' ? 'Red' : 'Blue'} alliance
							</h2>
							<span class="analysis-value"
								><small>Fuel output</small><strong
									>{formatAnalysisValue(
										allianceStats?.totalFuelOutputted,
									)}</strong
								></span
							>
						</div>
						{#if loading}<p role="status">Loading predictions…</p>{/if}
						{#each analysisTeams as number (number)}
							{@const team = session.roster?.find(
								(entry) => entry.number === number,
							)}
							{@const stats = allianceStats?.teams.find(
								(entry) => entry.team === number,
							)}
							<button
								class="analysis-team list-row card"
								onclick={() => onaction({ type: 'lookup.team', team: number })}
							>
								<span class="analysis-team-identity">
									<TeamLogo
										{number}
										src={team?.branding.logo}
										color={team?.branding.color}
										size={32}
										imageSize={27}
									/>
									<span class="text"
										><strong>{number}</strong><small
											>{team?.name ?? 'Team'}</small
										></span
									>
								</span>
								<span class="analysis-team-stats">
									<span class="analysis-value"
										><small>Avg. points</small><strong
											>{formatAnalysisValue(stats?.averagePoints)}</strong
										></span
									>
									<span class="analysis-value"
										><small>Scoring rate</small><strong
											>{formatAnalysisValue(
												scoringRates[number],
												' bps',
											)}</strong
										></span
									>
								</span>
							</button>
						{/each}
					</section>
					{#if desktop && plan}
						<aside
							class="alliance-analysis desktop-board-preview"
							aria-label="Whiteboard preview"
						>
							<h2>Whiteboard</h2>
							<img
								src="/design-assets/fcd7d.svg"
								width="748"
								height="367.628"
								alt="2026 competition field"
							/>
							<Button
								onclick={() => {
									store.phase = 'auto';
									onaction({
										type: 'navigation.open',
										route: 'strategy.board',
										params: { plan: store.planId, phase: store.phase },
									});
								}}>Open whiteboard</Button
							>
						</aside>
					{/if}
					{#if showMatchBonuses}
						<section
							class="alliance-analysis"
							aria-label="Qualification bonuses"
						>
							<h2>Qualification bonuses</h2>
							{#if !officialBonuses}
								<p>Official bonuses are available after the match.</p>
							{:else}
								<div class="analysis-bonuses">
									{#each bonusNames as name, i (name)}
										<span>{name}</span>
										{#each ['red', 'blue'] as side}
											{@const earned =
												side === 'red'
													? officialBonuses.red.bonuses?.[i]
													: officialBonuses.blue.bonuses?.[i]}
											<span class:earned class="bonus-{side}"
												>{side === 'red' ? 'Red' : 'Blue'}: {earned == null
													? '—'
													: earned
														? 'Earned'
														: 'Not earned'}</span
											>
										{/each}
									{/each}
								</div>
							{/if}
						</section>
					{/if}
				{/if}
				{#each strategyOverview ? [] : allianceOnly ? [averagePoints] : [fuel] as section (section.field)}
					<h2>{section.title}</h2>
					{#each analysisTeams as number (number)}
						{@const team = session.roster?.find((row) => row.number === number)}
						{@const value = allianceStats?.teams.find(
							(row) => row.team === number,
						)?.[section.field]}
						<button
							class="list-row card predicted-team"
							use:teamColor={{ number, flat: !allianceOnly }}
							onclick={() => onaction({ type: 'lookup.team', team: number })}
						>
							<TeamLogo
								{number}
								src={team?.branding.logo}
								color={team?.branding.color}
								imageSize={38}
							/>
							<span class="text"
								><strong>{number}</strong><small>{team?.name ?? 'Team'}</small
								></span
							>
							<strong
								>{value == null ? '—' : fixed(value) + section.unit}</strong
							>
						</button>
					{/each}
				{/each}
			{/if}
			{#if route === 'strategy.match' && canViewPlan && plan}
				<!-- Keep the shared-note draft and its save queue mounted across tabs. -->
				<section
					class="alliance-analysis"
					aria-label={strategyOverview
						? 'Alliance notes summary'
						: 'Alliance notes'}
					hidden={tab === 'Whiteboards' ||
						tab === 'Briefing' ||
						(strategyOverview && !ownAlliance.length)}
				>
					{#if strategyOverview}
						<div class="analysis-heading">
							<h2>Alliance notes</h2>
							<Button variant="tertiary" onclick={() => (store.tab = 'Notes')}
								>View notes</Button
							>
						</div>
					{/if}
					<AllianceNotes
						{session}
						match={plan.matchKey}
						teams={ownAlliance}
						local={plan.notes}
						summary={strategyOverview}
						onsave={(team, value) => store.saveNote(team, value)}
					/>
				</section>
			{/if}
		</div>
	{/if}
</Page>
<Dialog
	open={picker !== null}
	onclose={() => (picker = null)}
	title="Select team"
	><SearchField label="Search event teams" bind:value={query} />
	<div class="team-options">
		{#each roster as team}<button
				class="team-option"
				use:teamColor={{ number: team.number, flat: !allianceOnly }}
				onclick={() => select(team.number)}
				><TeamIdentity {team} stacked /></button
			>{/each}
	</div>
	{#if error}<p role="alert">{error}</p>{/if}{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => {
				if (picker !== null)
					store.slots = store.slots.map((value, index) =>
						index === picker ? null : value,
					);
				picker = null;
			}}>Clear station</Button
		><Button variant="tertiary" onclick={() => (picker = null)}>Cancel</Button
		>{/snippet}</Dialog
>

<style>
	.ranking-tabs {
		display: flex;
		position: relative;
		padding: 2px;
		gap: 2px;
		margin-bottom: 10px;
		border: 1px solid var(--mg-line-edge);
		border-radius: 8px;
		background: var(--mg-field, #191919);
	}
	.ranking-tabs button {
		flex: 1;
		min-height: 30px;
		color: inherit;
		border-radius: 6px;
		background: transparent;
	}
	.ranking-tabs button[aria-pressed='true'] {
		background: var(--mg-control-selected, #373737);
	}
	.forecast-team,
	.team-option {
		display: flex;
		align-items: center;
		gap: 7px;
		width: 100%;
		min-height: 52px;
		padding: 6px;
		margin-bottom: 10px;
		border: 1px solid #424242;
		border-radius: 7px;
		background-color: #292929;
		color: inherit;
		text-align: start;
	}
	.forecast-team .slot-label strong {
		display: flex;
		align-items: center;
		gap: 3px;
	}
	.forecast-team .slot-label strong {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		font-size: 14px;
	}
	.forecast-value {
		margin-inline-start: auto;
		padding-inline-end: 12px;
		white-space: nowrap;
		font:
			500 20px/28px Heebo,
			sans-serif;
	}
	.strategy-versus {
		text-align: center;
		margin-block: 4px;
		color: #b7b7b7;
	}
	.forecast-loading {
		display: grid;
		gap: 10px;
	}
	.forecast-loading .skeleton {
		height: 52px;
	}
	.alliance-chips button.lovat-team {
		border-color: var(--mg-primary, #b59aff);
	}
	.alliance-chips button {
		justify-content: start;
		padding: 5px;
		min-width: 0;
		overflow: hidden;
	}
	.alliance-chips {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
		margin: 0 0 10px;
	}
	.alliance-chips button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 48px;
		border: 1px solid #424242;
		border-radius: 7px;
		color: inherit;
		background: #292929;
	}
	.alliance-chips strong {
		font:
			500 18px/24px Heebo,
			sans-serif;
	}
	.board-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 42px 20px;
		margin: 10px 0 0;
		justify-items: center;
	}
	.phase-board {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		padding: 0;
		color: #e0e0e0;
		background: transparent;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.phase-board:last-child {
		grid-column: 1/-1;
	}
	.board-surface {
		position: relative;
		display: block;
		width: 115px;
		height: 215px;
		border: 10px solid #424242;
		border-radius: 7px;
		overflow: hidden;
		background: #1f1f1f;
	}
	.field-miniature {
		position: absolute;
		top: 0;
		left: 0;
		width: 367.628px;
		height: 748px;
		transform: scale(0.2584);
		transform-origin: top left;
	}
	.field-miniature img {
		position: absolute;
		left: 50%;
		top: 50%;
		max-width: none;
		transform: translate(-50%, -50%) rotate(-90deg);
	}
	.field-miniature svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.slot-label {
		display: grid;
		min-width: 0;
		text-align: start;
	}
	.slot-label strong {
		font:
			500 16px/24px Heebo,
			sans-serif;
	}
	.slot-label small {
		font:
			400 10px/15px Heebo,
			sans-serif;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.single {
		gap: 5px;
	}
	.alliance-analysis {
		margin: 14px 0 20px;
	}
	.alliance-analysis h2 {
		margin: 0;
	}
	.alliance-analysis p {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
	}
	.analysis-heading {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.analysis-heading > h2 {
		flex: 1;
		min-width: 0;
	}
	.analysis-value {
		display: grid;
		text-align: end;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.analysis-value strong {
		font-size: 16px;
	}
	.analysis-heading .analysis-value strong {
		font-size: 20px;
	}
	.analysis-value small {
		font-size: 11px;
	}
	.analysis-team {
		justify-content: space-between;
	}
	.analysis-team-identity {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.analysis-team-stats {
		display: flex;
		justify-content: flex-end;
		flex: none;
		gap: 12px;
	}
	.analysis-bonuses {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		gap: 6px 10px;
		margin-top: 8px;
		font-size: 12px;
	}
	.bonus-red.earned {
		color: #ffa099;
	}
	.bonus-blue.earned {
		color: #b1c6ff;
	}
	.alliance-summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.alliance-summary h2 {
		margin: 0;
	}
	.alliance-totals {
		position: relative;
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: 16px;
		margin-inline-start: auto;
		padding: 8px 12px;
		border-radius: 8px;
		background: var(--mg-surface, #292929);
	}
	.alliance-totals strong {
		font-size: 20px;
	}
	.alliance-loading {
		position: absolute;
		width: 1px;
		height: 1px;
		clip-path: inset(50%);
		overflow: hidden;
		white-space: nowrap;
	}
	.alliances.single > div {
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 5px;
	}
	.single .slot {
		width: 100%;
	}
	.predicted-team {
		min-height: 52px;
		padding: 6px;
		border-radius: 7px;
		margin: 10px 0;
	}
	.predicted-team .text {
		gap: 0;
	}
	.predicted-team .text strong {
		font:
			500 16px/24px Heebo,
			sans-serif;
	}
	.predicted-team small {
		font:
			400 10px/15px Heebo,
			sans-serif;
	}
	.predicted-team > strong {
		margin-left: auto;
		font:
			500 28px/36px Heebo,
			sans-serif;
	}

	.strategy-menu :global(.list-row.card) {
		min-height: 65px;
		box-sizing: border-box;
		margin: 0 0 12px;
		padding: 9px 14px;
		border-radius: 7px;
	}
	.strategy-menu :global(.list-row.card strong) {
		font:
			500 16px/24px Heebo,
			sans-serif;
	}
	.strategy-menu :global(.list-row.card small) {
		font:
			400 14px/21px Heebo,
			sans-serif;
	}
	.section-label {
		font:
			500 13px/16px Roboto,
			sans-serif;
		margin: 0 0 12px;
	}
	.tabs {
		position: relative;
		display: flex;
		margin: 8px 0 16px;
	}
	.tabs button {
		position: relative;
		z-index: 1;
		flex: 1;
		min-height: 36px;
		padding: 8px;
		border-radius: 8px;
		background: transparent;
		color: inherit;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.tabs button[aria-pressed='true'] {
		background: var(--mg-surface, #424242);
	}
	.alliances {
		display: flex;
		align-items: center;
		gap: 9px;
		margin: 10px 0 9px;
	}
	.versus {
		font:
			500 20px/24px Heebo,
			sans-serif;
	}
	.alliances > div {
		display: grid;
		gap: 5px;
		flex: 1;
		min-width: 0;
	}
	.slot {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 52px;
		min-width: 0;
		width: 100%;
		padding: 6px;
		background: var(--mg-surface, #292929);
		color: inherit;
		border: 1px solid #424242;
		border-radius: 8px;
		text-align: start;
		overflow: hidden;
	}
	.empty-slot {
		justify-content: center;
		text-align: center;
	}
	.slot :global(.name) {
		font-size: 13px;
	}
	.team-options {
		max-height: 320px;
		overflow: auto;
	}
	p {
		overflow-wrap: anywhere;
	}

	.match-strategy.desktop {
		display: grid;
		gap: 14px;
		grid-template-columns: minmax(0, 2fr) minmax(215px, 1fr);
	}
	.match-strategy.desktop > :global(*) {
		grid-column: 1 / -1;
	}
	.match-strategy.desktop > .alliance-analysis {
		grid-column: auto;
		margin: 0;
		padding: 16px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		background: var(--mg-surface, #252525);
	}
	.match-strategy.desktop > .analysis-breakdown {
		grid-column: 1;
	}
	.match-strategy.desktop > .desktop-board-preview {
		grid-column: 2;
		align-self: start;
	}
	.desktop-board-preview img {
		display: block;
		width: 100%;
		height: auto;
		margin: 10px 0;
	}
	.match-strategy.desktop > .alliance-analysis:only-of-type {
		grid-column: 1 / -1;
	}
	.match-strategy.desktop .tabs {
		justify-content: start;
		gap: 8px;
		margin: 0;
	}
	.match-strategy.desktop .tabs button {
		flex: 0 0 auto;
		padding-inline: 14px;
	}
	.match-strategy.desktop .board-grid {
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 20px;
	}
	.match-strategy.desktop .phase-board:last-child {
		grid-column: auto;
	}
	.match-strategy.desktop .alliance-chips {
		margin: 0;
	}
	.match-strategy.desktop .analysis-team {
		min-height: 44px;
	}
</style>
