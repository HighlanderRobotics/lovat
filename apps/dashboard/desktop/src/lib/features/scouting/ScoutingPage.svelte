<script lang="ts">
	import { Dialog as FocusDialog } from '@highlanderrobotics/magnolia-svelte';
	import { goto } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import CoverageLegend from './CoverageLegend.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import {
		Button,
		Dialog,
		IconButton,
		SearchField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack, onDestroy } from 'svelte';
	import { readAlliance } from './alliance/api.ts';
	import {
		partnerScoutersAt,
		scoutingOrdinalMap,
		type AllianceCoverage,
		type PartnerShift,
	} from './alliance/model.ts';
	import PartnerScouters from './alliance/PartnerScouters.svelte';
	import { scheduleGroups } from './scheduleGroups.ts';
	import CoverageMarkers from './CoverageMarkers.svelte';
	import TrainingPreview from './desktop/TrainingPreview.svelte';
	import ScoutingDesktop from './desktop/ScoutingDesktop.svelte';
	import CoverageDesk from './desktop/CoverageDesk.svelte';
	import ResponsesDesk from './desktop/ResponsesDesk.svelte';
	import ScouterDirectory from './ScouterDirectory.svelte';
	import ScouterActionIcon from './ScouterActionIcon.svelte';
	import MatchPreview from './MatchPreview.svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { RouteName } from '#lib/app/routing/routes.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	import { lovatAPI as api, raise } from '#lib/api/client.ts';
	import {
		getScouts,
		getMatches,
		scouterScheduleQuery,
		type MatchScheduleMatch,
		type ScoutSchedule,
	} from '#lib/api/endpoints.ts';
	import type { Scout } from '#lib/models/types.ts';
	import { MatchType } from '#lib/models/match.ts';
	import type { FormShift } from '#lib/features/forms/domain.ts';
	import { loadDraft } from '#lib/shared/workspace/storage.ts';
	type Response = {
		id: string;
		team: number;
		match: string;
		scouterId: string;
		scouter: string;
		station: string;
		receivedAt: string | null;
		flagged?: boolean;
	};
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const tab = $derived(
		route === 'scouting.scouters' || route === 'scouting.archived'
			? 'Scouters'
			: route === 'scouting.responses'
				? 'Responses'
				: 'Schedule',
	);
	let addingScouter = $state(false);
	let trainingOpen = $state(false);
	$effect(() => {
		if (route !== 'scouting.home') trainingOpen = false;
	});
	let query = $state(''),
		roster = $state<Scout[]>([]),
		reports = $state<Response[]>([]),
		matches = $state<MatchScheduleMatch[]>([]),
		schedule = $state<ScoutSchedule>({ hash: '', shifts: [] }),
		loading = $state(false),
		error = $state('');
	let request = 0;
	const admin = $derived(session.user?.role === 'admin');
	const canManageAlliance = $derived(
		admin && !!session.user?.team && !!session.event,
	);
	const allianceKey = $derived(
		canManageAlliance
			? JSON.stringify([
					session.user?.email,
					session.user?.team,
					session.event?.id,
				])
			: null,
	);
	let partnerSnapshot = $state<{
		key: string;
		shifts: PartnerShift[];
		coverage: AllianceCoverage[];
		hasPending: boolean;
	}>();
	const hasPending = $derived(
		partnerSnapshot?.key === allianceKey && partnerSnapshot?.hasPending,
	);
	const partnerShifts = $derived(
		partnerSnapshot && partnerSnapshot.key === allianceKey
			? partnerSnapshot.shifts
			: [],
	);
	const reportedStations = $derived(
		new Map(
			(partnerSnapshot && partnerSnapshot.key === allianceKey
				? partnerSnapshot.coverage
				: []
			).map((row) => [row.ordinal, row.stations]),
		),
	);
	const openAlliance = () =>
		onaction({ type: 'navigation.open', route: 'scouting.alliance' });
	$effect(() => {
		const eventId = session.event?.id;
		const team = session.user?.team;
		const key = allianceKey;
		if (
			!key ||
			!eventId ||
			!team ||
			route !== 'scouting.home' ||
			session.data.kind === 'mock'
		) {
			partnerSnapshot = undefined;
			return;
		}
		const scope = { eventId, team, key };
		let active = true;
		let pending = false;
		async function refreshPartnerSchedule() {
			if (pending) return;
			pending = true;
			try {
				const snapshot = await readAlliance(scope.eventId, scope.team);
				if (active)
					partnerSnapshot = {
						key: scope.key,
						shifts: snapshot.partnerShifts,
						coverage: snapshot.coverage ?? [],
						hasPending: snapshot.pending.some(
							(item) => item.direction === 'incoming',
						),
					};
			} catch {
				if (active) partnerSnapshot = undefined;
			} finally {
				pending = false;
			}
		}
		void refreshPartnerSchedule();
		// Refresh on return so an alliance departure does not leave old
		// assignment names on screen. Keep the normal schedule independent.
		const refocus = () => {
			if (!document.hidden) void refreshPartnerSchedule();
		};
		const interval = setInterval(refocus, 30_000);
		window.addEventListener('focus', refocus);
		document.addEventListener('visibilitychange', refocus);
		return () => {
			active = false;
			clearInterval(interval);
			window.removeEventListener('focus', refocus);
			document.removeEventListener('visibilitychange', refocus);
		};
	});

	const rows = $derived(
		reports.filter(
			(r) =>
				(!session.scouting.responseScouter ||
					r.scouterId === session.scouting.responseScouter) &&
				`${r.team} ${r.match} ${r.scouter}`
					.toLowerCase()
					.includes(query.toLowerCase()),
		),
	);

	const stations = ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'];
	const coverageGroups = $derived(scheduleGroups(matches, schedule.shifts));
	const partnershipOrdinals = $derived(
		scoutingOrdinalMap(matches.map((match) => match.identity)),
	);
	let preview = $state<MatchScheduleMatch>();
	function openPreview(match: MatchScheduleMatch) {
		if (!preview) preview = match;
	}
	let holdTimer: ReturnType<typeof setTimeout> | undefined;
	let holdOrigin: { x: number; y: number } | undefined;
	function cancelHold() {
		clearTimeout(holdTimer);
		holdOrigin = undefined;
	}
	function startHold(event: PointerEvent, match: MatchScheduleMatch) {
		if (preview || event.button !== 0) return;
		cancelHold();
		holdOrigin = { x: event.clientX, y: event.clientY };
		holdTimer = setTimeout(() => {
			openPreview(match);
			holdOrigin = undefined;
		}, 450);
	}
	function moveHold(event: PointerEvent) {
		if (
			holdOrigin &&
			Math.hypot(event.clientX - holdOrigin.x, event.clientY - holdOrigin.y) > 8
		)
			cancelHold();
	}
	onDestroy(cancelHold);

	async function load() {
		const event = session.event;
		if (!event) return;
		const id = ++request;
		loading = true;
		error = '';
		try {
			if (session.data.kind === 'mock') {
				const [people, raw] = await Promise.all([
					session.data.listScouters(),
					session.data.listSchedule(event.id),
				]);
				if (id !== request) return;
				roster = people.map((p) => ({ id: p.id, name: p.name }));
				matches = raw.matches.map((m) => ({
					identity: {
						toMediumKey: () => m.key,
						toString: () => m.label,
						number: m.number,
						type:
							m.level === 'qualification'
								? MatchType.qualifier
								: MatchType.elimination,
					} as MatchScheduleMatch['identity'],
					isScouted:
						m.redStations.some((s) => s.submitted) ||
						m.blueStations.some((s) => s.submitted),
					isFinished: m.phase === 'completed',
					red: m.redStations.map((s) => ({
						teamNumber: s.team,
						alliance: 'red',
						scouters: s.scouter
							? [{ name: s.scouter, isScouted: s.submitted }]
							: [],
						externalReportCount: 0,
					})) as MatchScheduleMatch['red'],
					blue: m.blueStations.map((s) => ({
						teamNumber: s.team,
						alliance: 'blue',
						scouters: s.scouter
							? [{ name: s.scouter, isScouted: s.submitted }]
							: [],
						externalReportCount: 0,
					})) as MatchScheduleMatch['blue'],
				}));
				reports = matches.flatMap((m) =>
					[...m.red, ...m.blue].flatMap((slot, index) =>
						slot.scouters
							.filter((s) => s.isScouted)
							.map((scouter, n) => ({
								id: `${m.identity.toMediumKey()}:${index}:${n}`,
								team: slot.teamNumber,
								match:
									m.identity.type === MatchType.qualifier
										? `Q${m.identity.number}`
										: `E${m.identity.number}`,
								scouterId:
									roster.find((p) => p.name === scouter.name)?.id ??
									scouter.name,
								scouter: scouter.name,
								station: stations[index],
								receivedAt: null,
							})),
					),
				);
				const plan = loadDraft<FormShift[] | null>(
					'demo',
					`standard-scouting:${event.id}`,
					null,
				);
				schedule = {
					hash: 'demo',
					shifts: (plan ?? []).map((shift) => ({
						id: shift.id,
						start: shift.start,
						end: shift.end,
						teams: stations.map((station) =>
							(shift.slots[station] ?? [])
								.map((id) => roster.find((person) => person.id === id))
								.filter((person): person is Scout => !!person),
						) as ScoutSchedule['shifts'][number]['teams'],
					})),
				};
				if (plan)
					matches = matches.map((match) => {
						const shift = plan.find(
							(shift) =>
								shift.level ===
									(match.identity.type === MatchType.qualifier
										? 'qualification'
										: 'elimination') &&
								match.identity.number >= shift.start &&
								match.identity.number <= shift.end,
						);
						return {
							...match,
							red: match.red.map((slot, index) => ({
								...slot,
								scouters: (shift?.slots[stations[index]] ?? []).map((id) => {
									const person = roster.find((p) => p.id === id);
									return {
										name: person?.name ?? 'Archived scouter',
										isScouted: slot.scouters.some(
											(s) => s.name === person?.name && s.isScouted,
										),
									};
								}),
							})),
							blue: match.blue.map((slot, index) => ({
								...slot,
								scouters: (shift?.slots[stations[index + 3]] ?? []).map(
									(id) => {
										const person = roster.find((p) => p.id === id);
										return {
											name: person?.name ?? 'Archived scouter',
											isScouted: slot.scouters.some(
												(s) => s.name === person?.name && s.isScouted,
											),
										};
									},
								),
							})),
						} as MatchScheduleMatch;
					});
			} else {
				const [people, raw, shifts, response] = await Promise.all([
					getScouts(),
					getMatches(event.id),
					scouterScheduleQuery(event.id).fn(),
					api.get('/v1/manager/scouterreports', { tournamentKey: event.id }),
				]);
				if (id !== request) return;
				roster = people;
				matches = raw;
				schedule = shifts;
				if (response.status === 403) {
					reports = [];
					error = 'Received reports are not available for this account.';
				} else {
					if (response.status !== 200)
						raise(response, 'Could not load responses.');
					reports = response
						.json<
							Array<{
								uuid: string;
								scouter: { uuid: string; name: string };
								createdAt?: string | null;
								flagged?: boolean;
								reliability?: string | null;
								teamMatchData: {
									teamNumber: number;
									matchNumber: number;
									matchType: string;
								};
							}>
						>()
						.map((r) => ({
							id: r.uuid,
							team: r.teamMatchData.teamNumber,
							match: `${r.teamMatchData.matchType === 'QUALIFICATION' ? 'Q' : 'E'}${r.teamMatchData.matchNumber}`,
							scouterId: r.scouter.uuid,
							scouter: r.scouter.name,
							station: '',
							receivedAt: r.createdAt ?? null,
							flagged:
								r.flagged === true ||
								(r.reliability?.startsWith('FLAGGED') ?? false),
						}));
				}
			}
		} catch (e) {
			if (id === request)
				error = e instanceof Error ? e.message : 'Could not load scouting.';
		} finally {
			if (id === request) loading = false;
		}
	}
	$effect(() => {
		session.dataRevision;
		const id = session.event?.id;
		const hasEventContent = tab !== 'Scouters';
		untrack(() => {
			if (id && hasEventContent) void load();
		});
		return () => {
			request++;
		};
	});
	function selectTab(title: string) {
		query = '';
		onaction({
			type: 'navigation.open',
			route: (
				{
					Schedule: 'scouting.home',
					Scouters: 'scouting.scouters',
					Responses: 'scouting.responses',
				} as Record<string, RouteName>
			)[title],
			replace: true,
		});
	}
	function stateLabel(
		slot: MatchScheduleMatch['red'][number],
		finished: boolean,
	) {
		if (!slot.scouters.length) return 'Unassigned';
		const done = slot.scouters.filter((s) => s.isScouted).length;
		return `${done} of ${slot.scouters.length} assigned scouters submitted${done === slot.scouters.length ? ' · Complete' : finished ? ' · Pending report, timing unknown' : ' · Upcoming or pending'}`;
	}
</script>

{#if desktop && trainingOpen && route === 'scouting.home' && session.data.kind === 'mock'}
	<ScoutingDesktop
		title="Training"
		active="Schedule"
		hideTabs
		breadcrumb="Scouting / Training"
		{onaction}
	>
		{#snippet actions()}
			<IconButton
				label="Back to scouting schedule"
				variant="tertiary"
				onclick={() => (trainingOpen = false)}
			>
				{#snippet icon()}<Icon name="arrow_back" />{/snippet}
			</IconButton>
		{/snippet}
		<TrainingPreview />
	</ScoutingDesktop>
{:else if desktop}
	<ScoutingDesktop
		title={route === 'scouting.archived'
			? 'Archived scouters'
			: tab === 'Schedule'
				? 'Scouting'
				: tab}
		active={tab}
		{onaction}
	>
		{#snippet actions()}
			{#if tab === 'Schedule'}
				{#if session.data.kind === 'mock'}<Button
						variant="secondary"
						onclick={() => (trainingOpen = true)}>Training</Button
					>{/if}
				{#if canManageAlliance}
					<IconButton
						label={hasPending
							? 'Scouting alliances, pending requests or invites'
							: 'Scouting alliances'}
						variant="tertiary"
						onclick={openAlliance}
					>
						{#snippet icon()}
							<span class="alliance-action-icon">
								<Icon name="handshake" />
								{#if hasPending}<span
										class="alliance-pending-dot"
										aria-hidden="true"
									></span>{/if}
							</span>
						{/snippet}
					</IconButton>
				{/if}
				<IconButton
					label="Scan QR code"
					variant="tertiary"
					onclick={() => goto('/scan_qr_codes')}
				>
					{#snippet icon()}<Icon name="qr_code_scanner" />{/snippet}
				</IconButton>
			{:else if route === 'scouting.scouters' && session.user?.team}
				<IconButton
					label="Archived scouters"
					variant="tertiary"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'scouting.archived' })}
				>
					{#snippet icon()}<ScouterActionIcon action="archive" />{/snippet}
				</IconButton>
				{#if admin}<Button onclick={() => (addingScouter = true)}
						>Add scouter</Button
					>{/if}
			{/if}
		{/snippet}
		{#if !session.user?.team}
			<EmptyState title="Join a team to view scouting" />
		{:else}
			{#if error}<p role="alert" class="notice">{error}</p>
				<Button variant="secondary" onclick={load}>Retry</Button>{/if}
			{#if loading && tab !== 'Scouters'}<div
					role="status"
					aria-label="Loading scouting"
					class="skeleton"
					style="height:52px"
				></div>{/if}
			{#if tab === 'Schedule'}
				{#key session.event?.id}
					<CoverageDesk
						groups={coverageGroups}
						{partnerShifts}
						{partnershipOrdinals}
						{reportedStations}
						ownTeamNumber={session.user?.team ?? undefined}
						{loading}
						preview={openPreview}
						manage={admin
							? () =>
									onaction({
										type: 'navigation.open',
										route: 'scouting.shifts',
									})
							: undefined}
					/>
				{/key}
			{:else if tab === 'Scouters'}
				<ScouterDirectory
					{session}
					{desktop}
					bind:adding={addingScouter}
					archived={route === 'scouting.archived'}
					select={(person) =>
						onaction({
							type: 'navigation.open',
							route: 'scouting.scouter',
							params: {
								scouter: person.id,
								...(route === 'scouting.archived' ? { archived: 'true' } : {}),
							},
						})}
				/>
			{:else}
				<ResponsesDesk
					{rows}
					{roster}
					event={session.event?.name}
					{loading}
					bind:query
					bind:scouter={
						() => session.scouting.responseScouter,
						(value) => (session.scouting.responseScouter = value)
					}
					open={(report) =>
						onaction({
							type: 'navigation.open',
							route: 'raw.overview',
							params: { report: report.id, team: String(report.team) },
						})}
				/>
			{/if}
		{/if}
	</ScoutingDesktop>
{:else}
	<Page
		title={route === 'scouting.archived' ? 'Archived scouters' : 'Scouting'}
		large={route !== 'scouting.archived'}
		docked={route !== 'scouting.archived'}
		titleRowActions={route === 'scouting.scouters'}
		back={route === 'scouting.archived'
			? () => onaction({ type: 'navigation.back' })
			: undefined}
	>
		{#snippet actions()}
			{#if route === 'scouting.home'}
				{#if canManageAlliance}
					<IconButton
						label={hasPending
							? 'Scouting alliances, pending requests or invites'
							: 'Scouting alliances'}
						variant="tertiary"
						onclick={openAlliance}
					>
						{#snippet icon()}
							<span class="alliance-action-icon">
								<Icon name="handshake" />
								{#if hasPending}<span
										class="alliance-pending-dot"
										aria-hidden="true"
									></span>{/if}
							</span>
						{/snippet}
					</IconButton>
				{/if}
				<IconButton
					label="Scan QR code"
					variant="tertiary"
					onclick={() => goto('/scan_qr_codes')}
				>
					{#snippet icon()}<Icon name="qr_code_scanner" />{/snippet}
				</IconButton>
			{/if}
			{#if route === 'scouting.scouters' && session.user?.team}
				<IconButton
					label="Archived scouters"
					variant="tertiary"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'scouting.archived' })}
				>
					{#snippet icon()}<ScouterActionIcon action="archive" />{/snippet}
				</IconButton>
			{/if}
		{/snippet}
		{#if route !== 'scouting.archived'}
			<div
				class="tabs"
				use:tabFocus={{ key: 'scouting-native', active: tab, variant: 'tabs' }}
			>
				{#each ['Schedule', 'Scouters', 'Responses'] as title}<button
						data-motion-tab={title}
						aria-pressed={tab === title}
						onclick={() => selectTab(title)}>{title}</button
					>{/each}
			</div>
		{/if}

		{#if !session.user?.team}<EmptyState
				title="Join a team to view scouting"
				body="Scouting schedules and received reports belong to your team."
			/>{:else}
			{#if error}<p role="alert" class="notice">{error}</p>
				<Button variant="secondary" onclick={load}>Retry</Button
				>{/if}{#if loading && tab !== 'Scouters'}<div
					role="status"
					aria-label="Loading scouting"
					class="skeleton"
					style="height:52px"
				></div>{/if}
			{#if tab === 'Schedule'}
				{#each coverageGroups as group}<div class="coverage-card">
						<div class="coverage-heading">
							<h2>{group.label}</h2>
							<CoverageLegend />
						</div>
						{#if matches.length}<div class="coverage-scroll">
								<table>
									<thead class="sr-only"
										><tr
											><th>Match</th>{#each stations as station}<th
													>{station}</th
												>{/each}</tr
										></thead
									><tbody
										>{#each group.matches as match}<tr
												onpointerdown={(e) => startHold(e, match)}
												onpointermove={moveHold}
												onpointerup={cancelHold}
												onpointercancel={cancelHold}
												oncontextmenu={(e) => {
													e.preventDefault();
													cancelHold();
													openPreview(match);
												}}
												><th
													>{match.identity.type === MatchType.qualifier
														? 'Q'
														: 'E'}{match.identity.number}</th
												>{#each [...match.red, ...match.blue] as slot, i}<td
														class:red={i < 3 &&
															slot.scouters.length > 0 &&
															slot.scouters.every((s) => s.isScouted)}
														class:blue={i >= 3 &&
															slot.scouters.length > 0 &&
															slot.scouters.every((s) => s.isScouted)}
														class:submitted={slot.scouters.length > 0 &&
															slot.scouters.every((s) => s.isScouted)}
														><button
															aria-label={`${match.identity.type === MatchType.qualifier ? 'Q' : 'E'}${match.identity.number}, ${stations[i]}, team ${slot.teamNumber}: ${stateLabel(slot, match.isFinished)}`}
															onclick={() => openPreview(match)}
															><CoverageMarkers
																scouters={slot.scouters}
																blue={i >= 3}
															/></button
														>
														<PartnerScouters
															people={partnerScoutersAt(
																partnerShifts,
																partnershipOrdinals.get(
																	match.identity.toMediumKey(),
																),
																i,
															)}
														/></td
													>{/each}</tr
											>{/each}</tbody
									>
								</table>
							</div>{:else if !loading}<EmptyState
								title="Schedule not available"
								body="Match coverage appears once the schedule is published."
							/>{/if}
					</div>{/each}
				{#if !coverageGroups.length && !loading}<EmptyState
						title="Schedule not available"
						body="Match coverage appears once the schedule is published."
					/>{/if}
			{:else if tab === 'Scouters'}
				<ScouterDirectory
					{session}
					bind:adding={addingScouter}
					archived={route === 'scouting.archived'}
					select={(person) =>
						onaction({
							type: 'navigation.open',
							route: 'scouting.scouter',
							params: {
								scouter: person.id,
								...(route === 'scouting.archived' ? { archived: 'true' } : {}),
							},
						})}
				/>
			{:else}
				<SearchField
					label="Search responses"
					placeholder="Search responses"
					bind:value={query}
				/>{#if session.scouting.responseScouter}<Button
						variant="secondary"
						onclick={() => (session.scouting.responseScouter = null)}
						>Clear scouter filter</Button
					>{/if}{#each rows as report}<button
						class="list-row"
						onclick={() =>
							onaction({
								type: 'navigation.open',
								route: 'raw.overview',
								params: { report: report.id, team: String(report.team) },
							})}
						><span class="text"
							><strong
								>{report.team}
								{report.station ? `(${report.station}) ` : ''}in {report.match}</strong
							><small>{report.scouter} · Upload time unavailable</small></span
						><img
							src="/design-assets/111c6.svg"
							width="16"
							height="16"
							alt=""
						/></button
					>{/each}{#if !rows.length && !loading}<EmptyState
						title="No responses"
						body="Received reports matching your filters appear here."
					/>{/if}
			{/if}{/if}
		{#snippet footer()}
			{#if admin && tab === 'Schedule'}
				<Button
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'scouting.shifts' })}
				>
					Manage assignments
				</Button>
			{:else if admin && route === 'scouting.scouters'}
				<Button onclick={() => (addingScouter = true)}>Add scouter</Button>
			{/if}
		{/snippet}
	</Page>
{/if}
<FocusDialog
	open={!!preview}
	onclose={() => (preview = undefined)}
	ariaLabel="Match scouting focus"
	class="match-focus"
>
	{#if preview}
		<MatchPreview match={preview} />
	{/if}
</FocusDialog>

<style>
	.alliance-action-icon {
		position: relative;
		display: inline-flex;
	}
	.alliance-pending-dot {
		position: absolute;
		inset-block-start: -3px;
		inset-inline-end: -3px;
		inline-size: 8px;
		block-size: 8px;
		border-radius: 50%;
		background: var(--mg-danger, #f14f4b);
		pointer-events: none;
	}
	:global(dialog.match-focus) {
		padding: 0;
		border: 0;
		background: transparent;
		box-shadow: none;
		border-radius: 7px;
		width: 341px;
		max-width: calc(100vw - 52px);
		overflow: visible;
	}
	:global(dialog.match-focus::backdrop) {
		background: #0008;
		backdrop-filter: blur(5px);
	}

	.coverage-card {
		padding: 7px 7px 14px;
		display: grid;
		gap: 5px;
		margin-bottom: 10px;
		border: 1px solid #404040;
		border-radius: 7px;
		background: #292929;
	}
	.coverage-heading h2 {
		margin: 0;
		font:
			500 14px/24px Heebo,
			sans-serif;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.tabs {
		position: relative;
		display: flex;
		gap: 4px;
		margin-bottom: 5px;
	}
	.tabs button {
		flex: 1;
		position: relative;
		z-index: 1;
		min-height: 36px;
		background: transparent;
		color: inherit;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.coverage-heading {
		padding-inline: 10px;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.coverage-heading :global(.legend-trigger) {
		position: relative;
		width: 18px;
		height: 18px;
		min-width: 18px;
		min-height: 18px;
		padding: 0;
		background: transparent;
	}
	.coverage-heading :global(.legend-trigger)::before {
		content: '';
		position: absolute;
		inset: -10px;
	}
	.coverage-scroll {
		margin-inline: 10px;
		overflow: auto;
	}
	table {
		border-collapse: separate;
		border-spacing: 0;
		width: 100%;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	th {
		font-weight: 400;
		padding: 0 6px 0 0;
		text-align: center;
	}
	td {
		padding: 0;
		border: 0;
		border-right: 1px solid #d9d9d9;
		border-bottom: 1px solid #d9d9d9;
		text-align: center;
		background: var(--mg-surface, #292929);
	}
	tbody tr {
		user-select: none;
		-webkit-touch-callout: none;
	}
	tbody tr:first-child td {
		border-top: 1px solid #d9d9d9;
	}
	td:first-of-type {
		border-left: 1px solid #d9d9d9;
	}
	tbody tr:first-child td:first-of-type {
		border-top-left-radius: 7px;
	}
	tbody tr:first-child td:last-child {
		border-top-right-radius: 7px;
	}
	tbody tr:last-child td:first-of-type {
		border-bottom-left-radius: 7px;
	}
	tbody tr:last-child td:last-child {
		border-bottom-right-radius: 7px;
	}
	td {
		background-clip: padding-box;
		overflow: hidden;
	}
	td.red {
		background: #793f3e;
	}
	td.blue {
		background: #364077;
	}
	td.submitted {
		color: #e6e6e6;
	}
	td button {
		display: block;
		width: 100%;
		height: 21px;
		min-height: 21px;
		min-width: 24px;
		padding: 0;
		line-height: 16px;
		background: transparent;
		color: inherit;
	}
	.coverage-scroll table {
		margin-bottom: 0;
	}
</style>
