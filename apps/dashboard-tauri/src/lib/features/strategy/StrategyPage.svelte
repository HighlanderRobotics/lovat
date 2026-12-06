<script lang="ts">
	import AllianceNotes from './AllianceNotes.svelte';
	import PredictionBar from '#lib/components/PredictionBar.svelte';
	import { allianceWash } from '#lib/shared/workspace/allianceWash.ts';
	import { numToStringRounded as fixed } from '#lib/metrics.ts';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import {
		Button,
		Dialog,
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
		competitionRanks,
		type Phase,
	} from '#lib/features/strategy/model.ts';
	import {
		matchPredictionQuery,
		type MatchPrediction,
	} from '#lib/api/endpoints.ts';
	import { lovatAPI as api, raise } from '#lib/api/client.ts';
	let { session, route, onaction }: FeaturePageProps = $props();
	const store = $derived(session.strategy),
		admin = $derived(session.user?.role === 'admin'),
		plan = $derived(store.plan),
		home = $derived(route === 'strategy.home'),
		tool = $derived(
			['strategy.predictor', 'strategy.alliance'].includes(route),
		),
		allianceOnly = $derived(route === 'strategy.alliance');
	const event = $derived(session.event);
	let query = $state(''),
		picker = $state<number | null>(null),
		error = $state(''),
		notice = $state(''),
		loading = $state(false),
		prediction = $state<MatchPrediction>(),
		forecast = $state<
			{
				teamNumber: number;
				rankingPoints: number;
				wins: number;
				losses: number;
				ties: number;
			}[]
		>([]),
		request = 0;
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
		if (id)
			untrack(() => {
				if (store.plans.some((plan) => plan.id === id)) store.planId = id;
			});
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
	const title = $derived(
		home
			? 'Strategy'
			: route === 'strategy.plans'
				? 'Match Plans'
				: route === 'strategy.predictor'
					? 'Match Predictor'
					: route === 'strategy.alliance'
						? 'Alliance Viewer'
						: route === 'strategy.rankings'
							? 'Predicted Qual Rankings'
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
	const boardParticipants = $derived(
		ownAlliance.length
			? ownAlliance
			: (plan?.participants.slice(
					store.selectedAlliance === 'red' ? 0 : 3,
					store.selectedAlliance === 'red' ? 3 : 6,
				) ?? []),
	);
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
	function nextMatch() {
		if (!event || !session.matchStatus?.next) return;
		run(() => {
			const match = session.matchStatus!.next!;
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
						role: null,
						averagePoints: score(team),
						paths: [],
					})),
					totalPoints: total,
					l1StartTime: [],
					l2StartTime: [],
					l3StartTime: [],
					totalFuelOutputted: 0,
					totalBallThroughput: 0,
				});
				prediction = {
					redWinning: allianceOnly ? null : rs / (rs + bs),
					blueWinning: allianceOnly ? null : bs / (rs + bs),
					redAlliance: alliance(red, rs),
					blueAlliance: alliance(blue, bs),
				};
			} else if (allianceOnly) {
				const response = await api.get('/v1/analysis/alliance', {
					team1: slots[0],
					team2: slots[1],
					team3: slots[2],
				});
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
			store.slots.join(',') + '|' + allianceOnly + '|' + session.dataRevision;
		untrack(() => {
			if (tool || route === 'strategy.match') void predict();
		});
		return () => {
			request++;
		};
	});
	$effect(() => {
		if (route !== 'strategy.rankings' || !event) return;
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
							rankingPoints: row.rankingPoints ?? 0,
							wins: Number(row.record?.split('-')[0] ?? 0),
							losses: Number(row.record?.split('-')[1] ?? 0),
							ties: Number(row.record?.split('-')[2] ?? 0),
						}));
					} else {
						const response = await api.get(
							'/v1/analysis/qualrankingprediction',
							{ tournamentKey: eventId },
						);
						if (!response.ok)
							raise(response, 'Qualification forecast unavailable.');
						const rows = response.json<typeof forecast>();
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

<div
	aria-hidden="true"
	use:allianceWash={tool ? store.selectedAlliance : undefined}
></div>
<Page
	{title}
	large={home}
	back={home ? undefined : back}
	wash={true}
	docked={home}
	fullscreen={route === 'strategy.board'}
>
	{#if store.storageNotice}<p role="status" class="notice">
			{store.storageNotice}
		</p>
		{#if admin && store.storageNotice !== 'Saving…'}<Button
				variant="secondary"
				onclick={() => store.retrySync()}>Retry saving</Button
			>{/if}{/if}
	{#if error}<p class="notice danger" role="alert">
			{error}
		</p>{/if}{#if notice}<p class="notice" role="status">
			{notice}
		</p>{/if}{#if loading}<p class="notice" role="status">
			Loading forecast…
		</p>{/if}
	{#if home}
		<div class="strategy-menu">
			<p class="section-label">Match Strategy</p>
			<button
				class="list-row card"
				disabled={!session.matchStatus?.next}
				onclick={nextMatch}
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
						>{plans
							.filter((p) => !p.private)
							.map((p) => p.label)
							.slice(0, 6)
							.join(', ') || 'No saved plans'}</small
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
			{#if admin}<button
					class="list-row card"
					onclick={() =>
						run(() => {
							store.quick(event?.id ?? 'none');
							store.tab = 'Whiteboards';
							onaction({
								type: 'navigation.open',
								route: 'strategy.match',
								params: { plan: store.planId },
							});
						})}
					><span class="text"
						><strong>Quick Whiteboard</strong><small
							>Annotatable field map</small
						></span
					><img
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
		/>{#each plans.filter((item) => !item.private && item.label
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
			>{/each}{#if !plans.some((item) => !item.private)}<EmptyState
				title="No match plans"
			/>{/if}
	{:else if route === 'strategy.board'}
		{#if plan && (!plan.private || admin)}<Whiteboard
				teams={session.roster ?? []}
				redTeams={plan.participants.slice(0, 3)}
				blueTeams={plan.participants.slice(3, 6)}
				markers={plan.markers?.[store.phase] ??
					boardParticipants.map((team, index) => ({
						team,
						x: 0.25 + index * 0.25,
						y: plan.participants.indexOf(team) < 3 ? 0.8 : 0.2,
					}))}
				onmarkers={(markers) => store.saveMarkers(markers)}
				strokes={phaseStrokes(store.phase)}
				editable={admin}
				onsave={(strokes) => store.saveBoard(strokes)}
				onclose={back}
			/>{:else}<EmptyState
				title="Board unavailable"
				body="This board is not shared with your current role."
			/>{/if}
	{:else if route === 'strategy.rankings'}
		<p class="notice">
			Forecast, not official rankings. {session.data.kind === 'mock'
				? 'Demo snapshot; no live model was run.'
				: ''}
		</p>
		{#each competitionRanks( forecast
				.slice()
				.sort((a, b) => b.rankingPoints - a.rankingPoints || a.teamNumber - b.teamNumber), (row) => row.rankingPoints ) as { row, rank }}<button
				class="list-row card"
				onclick={() => onaction({ type: 'lookup.team', team: row.teamNumber })}
				><strong>#{rank}</strong><span class="text"
					><strong>{row.teamNumber}</strong><small
						>{row.wins}–{row.losses}–{row.ties} · {session.data.kind === 'mock'
							? 'Demo record'
							: 'Expected record'}</small
					></span
				><strong>{fixed(row.rankingPoints)} RP</strong></button
			>{/each}{#if !forecast.length && !loading}<EmptyState
				title="Forecast unavailable"
				body="The event needs a schedule and enough scoped observations for a prediction."
			/>{/if}
	{:else if tool || route === 'strategy.match'}
		{#if route === 'strategy.match'}
			{#if !plan || (plan.private && !admin)}<EmptyState
					title="No strategy plan yet"
					body="An Admin can create a plan from the next-match entry."
				/>{:else}
                <div class="alliance-chips" aria-label="Your alliance">{#each boardParticipants as number}{@const team=session.roster?.find(t=>t.number===number)}<button use:teamColor={number} onclick={()=>onaction({type:'lookup.team',team:number})}>{#if team?.branding.logo}<img src={team.branding.logo} width="24" height="24" alt=""/>{/if}<strong>{number}</strong></button>{/each}</div>
				<div
					class="tabs"
					use:tabFocus={{ key: 'strategy', active: tab, variant: 'tabs' }}
				>
					{#each ['Overview', 'Whiteboards', 'Notes'] as value}<button
							data-motion-tab={value}
							aria-pressed={tab === value}
							onclick={() => (store.tab = value)}>{value}</button
						>{/each}
				</div>
				{#if tab === 'Whiteboards'}<div class="board-grid">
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
				{:else if tab === 'Notes'}<AllianceNotes
						{session}
						match={plan.matchKey}
						teams={ownAlliance}
						local={plan.notes}
						onsave={(team, value) => store.saveNote(team, value)}
					/>{/if}
			{/if}
		{/if}
		{#if tool || (route === 'strategy.match' && tab === 'Overview' && plan)}
			{#if tool}<div class="alliances" class:single={allianceOnly}>
					{#each [0, ...(allianceOnly ? [] : [1])] as alliance}<div>
							{#each [0, 1, 2] as station}{@const index =
									alliance * 3 + station}{@const team = session.roster?.find(
									(team) => team.number === store.slots[index],
								)}<button
									class="slot"
									use:teamColor={team?.number ?? 0}
									aria-label={`${alliance === 0 ? 'R' : 'B'}${station + 1}: ${team?.number ?? 'Choose team'}`}
									onclick={() => {
										picker = index;
										query = '';
									}}
									>{#if team}{#if team.branding.logo}<img
												src={team.branding.logo}
												width="38"
												height="38"
												alt=""
											/>{/if}<span class="slot-label"
											><strong>{team.number}</strong><small>{team.name}</small
											></span
										>{:else}Choose team{/if}</button
								>{/each}
						</div>{/each}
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
			<h2>Predicted Fuel</h2>
			{#each allianceOnly ? store.slots
						.slice(0, 3)
						.filter((n): n is number => n !== null) : shownTeams as number}<button
					class="list-row card predicted-team"
					use:teamColor={number}
					onclick={() => onaction({ type: 'lookup.team', team: number })}
					>{#if session.roster?.find((t) => t.number === number)?.branding.logo}<img
							src={session.roster?.find((t) => t.number === number)?.branding
								.logo}
							width="38"
							height="38"
							alt=""
						/>{/if}<span class="text"
						><strong>{number}</strong><small
							>{session.roster?.find((t) => t.number === number)?.name ??
								'Team'}</small
						></span
					><strong
						>{(allianceOnly
							? prediction?.redAlliance
							: store.selectedAlliance === 'red'
								? prediction?.redAlliance
								: prediction?.blueAlliance
						)?.teams.find((t) => t.team === number)?.averagePoints != null
							? fixed(
									(allianceOnly
										? prediction?.redAlliance
										: store.selectedAlliance === 'red'
											? prediction?.redAlliance
											: prediction?.blueAlliance)!.teams.find(
										(t) => t.team === number,
									)!.averagePoints,
								)
							: '—'}</strong
					></button
				>{/each}
		{/if}
	{/if}
</Page>
<Dialog
	open={picker !== null}
	onclose={() => (picker = null)}
	title="Select team"
	><SearchField label="Search event teams" bind:value={query} />
	<div class="team-options">
		{#each roster as team}<button
				class="list-row"
				onclick={() => select(team.number)}
				><span>{team.number} - {team.name}</span></button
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
 .alliance-chips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 10px;}.alliance-chips button{display:flex;align-items:center;justify-content:center;gap:6px;min-height:48px;border:1px solid #424242;border-radius:7px;color:inherit;background:#292929;}.alliance-chips strong{font:500 18px/24px Heebo,sans-serif;}.alliance-chips img{object-fit:contain;}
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
	.single > div {
		display: flex;
		gap: 5px;
	}
	.single .slot {
		width: calc((100% - 10px) / 3);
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
		gap: 20px;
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
		border: 1px solid var(--mg-primary, #b59aff);
		border-radius: 8px;
		text-align: start;
		overflow: hidden;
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
</style>
