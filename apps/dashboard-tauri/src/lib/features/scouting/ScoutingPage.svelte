<script lang="ts">
	import {
		Button,
		Dialog,
		SearchField,
		EmptyState,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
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
	};
	let { session, route, onaction }: FeaturePageProps = $props();
	const tab = $derived(
		route === 'scouting.scouters'
			? 'Scouters'
			: route === 'scouting.responses'
				? 'Responses'
				: 'Schedule',
	);
	let query = $state(''),
		roster = $state<Scout[]>([]),
		reports = $state<Response[]>([]),
		matches = $state<MatchScheduleMatch[]>([]),
		schedule = $state<ScoutSchedule>({ hash: '', shifts: [] }),
		loading = $state(false),
		error = $state(''),
		legend = $state(false),
		editing = $state(false),
		inspect = $state<string | null>(null);
	let request = 0;
	const admin = $derived(session.user?.role === 'admin');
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
	const people = $derived(
		roster.filter((person) =>
			person.name.toLowerCase().includes(query.toLowerCase()),
		),
	);
	const stations = ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'];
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
							receivedAt: null,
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
		untrack(() => {
			if (id) void load();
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

<Page title="Scouting" large wash>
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
	<p class="notice">
		Your team’s scouting · {session.event?.name ?? 'No tournament selected'}
	</p>
	{#if !session.user?.team}<EmptyState
			title="Join a team to view scouting"
			body="Scouting schedules and received reports belong to your team."
		/>{:else}
		{#if error}<p role="alert" class="notice">{error}</p>
			<Button variant="secondary" onclick={load}>Retry</Button
			>{/if}{#if loading}<p role="status" class="notice">
				Loading scouting…
			</p>{/if}
		{#if tab === 'Schedule'}
			<div class="coverage-heading">
				<h2>Qualifications & eliminations</h2>
				<button aria-label="Coverage legend" onclick={() => (legend = true)}
					><img
						src="/design-assets/2f645.svg"
						width="20"
						height="20"
						alt=""
					/></button
				>
			</div>
			{#if matches.length}<div class="coverage-scroll">
					<table>
						<thead
							><tr
								><th>Match</th>{#each stations as station}<th>{station}</th
									>{/each}</tr
							></thead
						><tbody
							>{#each matches as match}<tr
									><th
										>{match.identity.type === MatchType.qualifier
											? 'Q'
											: 'E'}{match.identity.number}</th
									>{#each [...match.red, ...match.blue] as slot, i}<td
											class:red={i < 3}
											class:blue={i >= 3}
											class:submitted={slot.scouters.length > 0 &&
												slot.scouters.every((s) => s.isScouted)}
											><button
												aria-label={`${match.identity.type === MatchType.qualifier ? 'Q' : 'E'}${match.identity.number}, ${stations[i]}, team ${slot.teamNumber}: ${stateLabel(slot, match.isFinished)}`}
												onclick={() =>
													(inspect = `${slot.teamNumber} · ${stations[i]} · ${stateLabel(slot, match.isFinished)} · ${slot.scouters.map((s) => s.name).join(', ') || 'No scouters assigned'}`)}
												>{slot.scouters.length
													? slot.scouters.every((s) => s.isScouted)
														? '✓'
														: slot.scouters.some((s) => s.isScouted)
															? '◐'
															: '◌'
													: '—'}</button
											></td
										>{/each}</tr
								>{/each}</tbody
						>
					</table>
				</div>{:else if !loading}<EmptyState
					title="Schedule not available"
					body="Match coverage appears once the schedule is published."
				/>{/if}
			{#if admin}<div class="card">
					<h2>Shift plan</h2>
					{#each schedule.shifts as shift}<p>
							{shift.start}–{shift.end} · {shift.teams.flat().length} assignments
						</p>{/each}<Button onclick={() => (editing = true)}
						>Manage assignments</Button
					>
				</div>{/if}
		{:else if tab === 'Scouters'}
			<SearchField
				label="Search scouters"
				placeholder="Search scouters"
				bind:value={query}
			/>{#each people as person}<button
					class="list-row"
					onclick={() => {
						session.scouting.responseScouter = person.id;
						selectTab('Responses');
					}}
					><span class="text"
						><strong>{person.name}</strong><small
							>{reports.filter((r) => r.scouterId === person.id).length} reports ·
							Missed unavailable</small
						></span
					><img
						src="/design-assets/111c6.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>{/each}{#if !people.length && !loading}<EmptyState
					title="No scouters found"
					body="Your team’s eligible scouters appear here."
				/>{/if}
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
</Page>
<Dialog bind:open={legend} title="Coverage legend"
	><p>✓ All assigned scouters submitted</p>
	<p>◐ Some assigned scouters submitted</p>
	<p>◌ Assigned, waiting for reports</p>
	<p>— Unassigned</p>
	<p>
		Missed work stays unknown without authoritative finalization times and
		assignment history. External reports do not complete your team’s
		assignments.
	</p>
	{#snippet actions()}<Button onclick={() => (legend = false)}>Done</Button
		>{/snippet}</Dialog
>
<Dialog open={!!inspect} onclose={() => (inspect = null)} title="Scouting slot"
	><p>{inspect}</p>
	{#snippet actions()}<Button onclick={() => (inspect = null)}>Done</Button
		>{/snippet}</Dialog
>
<Dialog bind:open={editing} title="Manage assignments"
	><p>
		{session.data.kind === 'api'
			? 'Your current shift plan is readable. Atomic schedule editing is not available for this connection yet.'
			: 'Use the shared shift editor to stage a plan for this event.'}
	</p>
	{#if session.data.kind === 'mock'}<Button
			onclick={() => {
				onaction({ type: 'navigation.open', route: 'scouting.shifts' });
				editing = false;
			}}>Open shift editor</Button
		>{/if}{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (editing = false)}>Close</Button
		>{/snippet}</Dialog
>

<style>
	.tabs {
		position: relative;
		display: flex;
		margin-bottom: 8px;
	}
	.tabs button {
		flex: 1;
		position: relative;
		z-index: 1;
		min-height: 44px;
		background: transparent;
		color: inherit;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.coverage-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.coverage-heading button {
		min-width: 44px;
		min-height: 44px;
		background: transparent;
	}
	.coverage-scroll {
		overflow: auto;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	th {
		font-weight: 400;
		padding: 4px;
		text-align: center;
	}
	td {
		border: 1px solid #666;
		text-align: center;
		background: var(--mg-surface, #292929);
	}
	td.red {
		background: #512d31;
	}
	td.blue {
		background: #283754;
	}
	td.submitted {
		background: var(--mg-surface, #292929);
	}
	td button {
		display: block;
		width: 100%;
		min-height: 36px;
		min-width: 30px;
		background: transparent;
		color: inherit;
	}
	.coverage-scroll table {
		margin-bottom: 15px;
	}
</style>
