<script lang="ts">
	import Glyph from '#lib/components/Glyph.svelte';
	import { Button, SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { DashboardSession } from '#lib/app/session.svelte.ts';
	import type { MatchSummary, TeamSummary } from '#lib/data/model.ts';
	import type { MatchPrediction } from '#lib/api/endpoints.ts';
	import type { StrategyPlan } from './model.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { formatAnalysisValue } from './analysis.ts';
	import MatchStrip from './DesktopMatchStrip.svelte';
	import PartnerReadiness from './briefing/PartnerReadiness.svelte';
	import AllianceComparison from './sandbox/AllianceComparison.svelte';

	type Forecast = {
		rank: number;
		teamNumber: number;
		team?: TeamSummary;
		rankingPoints: number | null;
		matchesPlayed: number;
		wins: number;
		losses: number;
		ties: number;
	};

	let {
		view,
		session,
		plans,
		matches,
		forecast,
		prediction,
		loading,
		onopenmatch,
		onopenplan,
		ontool,
		onpick,
		onrun,
		onlookup,
		onquick,
	}: {
		view: 'home' | 'plans' | 'rankings' | 'predictor' | 'alliance';
		session: DashboardSession;
		plans: StrategyPlan[];
		matches: MatchSummary[];
		forecast: Forecast[];
		prediction?: MatchPrediction;
		loading: boolean;
		onopenmatch: (match: MatchSummary) => void;
		onopenplan: (plan: StrategyPlan) => void;
		ontool: (
			route:
				| 'strategy.plans'
				| 'strategy.rankings'
				| 'strategy.sandbox'
				| 'strategy.ranksim'
				| 'strategy.predictor'
				| 'strategy.alliance',
		) => void;
		onpick: (index: number) => void;
		onrun: () => void;
		onlookup: (number: number) => void;
		onquick?: () => void;
	} = $props();

	const next = $derived(session.matchStatus?.next);
	const names = $derived(
		new Map((session.roster ?? []).map((team) => [team.number, team.name])),
	);
	const slots = $derived(session.strategy.slots);
	let query = $state('');
	let pickedPlan = $state<string>();
	const entries = $derived(
		[
			...matches.map((match) => ({
				key: match.key,
				label: match.label,
				match,
				plan: plans.find((plan) => plan.matchKey === match.key),
			})),
			...plans
				.filter(
					(plan) =>
						!plan.private &&
						!matches.some((match) => match.key === plan.matchKey),
				)
				.map((plan) => ({
					key: plan.id,
					label: plan.label,
					plan,
					match: undefined,
				})),
		].filter((entry) =>
			entry.label.toLowerCase().includes(query.trim().toLowerCase()),
		),
	);
	const selected = $derived(
		entries.find((entry) => entry.key === pickedPlan) ?? entries[0],
	);
	const visibleForecast = $derived(
		forecast.filter((row) =>
			(row.teamNumber + ' ' + (row.team?.name ?? ''))
				.toLowerCase()
				.includes(query.trim().toLowerCase()),
		),
	);
	const ready = $derived(
		slots
			.slice(0, view === 'alliance' ? 3 : 6)
			.every((number) => number != null),
	);
	const redScore = $derived(prediction?.redAlliance.totalPoints);
	const blueScore = $derived(prediction?.blueAlliance.totalPoints);
	const maxFuel = $derived(
		Math.max(
			1,
			...(prediction?.redAlliance.teams.map((team) => team.fuelScored ?? 0) ??
				[]),
		),
	);
	const maxDefense = $derived(
		Math.max(
			1,
			...(prediction?.redAlliance.teams.map(
				(team) => team.defenseSeconds ?? 0,
			) ?? []),
		),
	);
	const margin = $derived(
		redScore == null || blueScore == null ? undefined : redScore - blueScore,
	);
	const nextTime = $derived(
		next?.startTime == null
			? ''
			: new Date(next.startTime * 1000).toLocaleTimeString([], {
					hour: 'numeric',
					minute: '2-digit',
				}),
	);
	const record = (row: Forecast) => [row.wins, row.losses, row.ties].join('–');
</script>

<div class="desktop-strategy">
	{#if view === 'home'}
		{#if next}
			<div class="match-heading">
				<h2>
					{session.user?.team ? 'Next for ' + session.user.team : 'Next match'}
				</h2>
				<small>{nextTime}</small>
			</div>
			<MatchStrip match={next} {names} onopen={() => onopenmatch(next!)} />
			{#if session.event?.id === session.matchStatus?.eventId}
				<section class="surface">
					<PartnerReadiness {session} match={next} {onlookup} />
					<Button variant="secondary" onclick={() => onopenmatch(next!)}
						>Open match plan</Button
					>
				</section>
			{/if}
		{/if}
		<div class="split">
			<section class="surface">
				<h2>Match strategy</h2>
				{#if next}<button class="menu-entry" onclick={() => onopenmatch(next!)}
						><span>{next.label}</span><span aria-hidden="true"
							><Glyph name="chevron_right" size={18} /></span
						></button
					>
				{:else}<EmptyState title="No upcoming match" />{/if}
				<button class="menu-entry" onclick={() => ontool('strategy.plans')}
					><span>Match plans</span><span aria-hidden="true"
						><Glyph name="chevron_right" size={18} /></span
					></button
				>
			</section>
			<section class="surface">
				<h2>Tools</h2>
				{#each [{ route: 'strategy.predictor', label: 'Match predictor' }, { route: 'strategy.alliance', label: 'Alliance viewer' }, { route: 'strategy.rankings', label: 'Predicted qualification rankings' }, { route: 'strategy.ranksim', label: 'RankSim' }, { route: 'strategy.sandbox', label: 'Strategy sandbox' }] as entry (entry.route)}
					<button
						class="menu-entry"
						onclick={() =>
							ontool(
								entry.route as
									| 'strategy.predictor'
									| 'strategy.alliance'
									| 'strategy.rankings'
									| 'strategy.sandbox'
									| 'strategy.ranksim',
							)}
						><span>{entry.label}</span><span aria-hidden="true"
							><Glyph name="chevron_right" size={18} /></span
						></button
					>
				{/each}
				{#if onquick}<button class="menu-entry" onclick={onquick}
						><span>Quick whiteboard</span><span aria-hidden="true"
							><Glyph name="chevron_right" size={18} /></span
						></button
					>{/if}
			</section>
		</div>
	{:else if view === 'plans'}
		<div class="search">
			<SearchField
				label="Search match plans"
				placeholder="Search match plans"
				bind:value={query}
			/>
		</div>
		{#if next}<MatchStrip
				match={next}
				{names}
				onopen={() => onopenmatch(next!)}
			/>{/if}
		{#if entries.length}
			<div class="split plans">
				<section class="surface">
					<div class="match-heading">
						<h2>Match plans</h2>
						<small>{entries.length}</small>
					</div>
					{#each entries as entry (entry.key)}
						<button
							class="menu-entry"
							aria-pressed={selected === entry}
							onclick={() => (pickedPlan = entry.key)}
						>
							<span>{entry.label}</span><small
								>{entry.plan ? 'Draft' : 'Not started'}</small
							>
						</button>
					{/each}
				</section>
				{#if selected}
					<section class="surface">
						<h2>{selected.label}</h2>
						<dl>
							{#each [{ label: 'Auto', phase: 'auto' }, { label: 'Teleop', phase: 'active' }, { label: 'Endgame', phase: 'endgame' }] as step (step.phase)}
								<div>
									<dt>{step.label}</dt>
									<dd>
										{selected.plan?.boards[
											step.phase as 'auto' | 'active' | 'endgame'
										]?.length
											? 'Has whiteboard'
											: 'Not started'}
									</dd>
								</div>
							{/each}
						</dl>
						<div class="surface-actions">
							<Button
								onclick={() =>
									selected!.plan
										? onopenplan(selected!.plan)
										: selected!.match && onopenmatch(selected!.match)}
								>Open plan</Button
							>
						</div>
					</section>
				{/if}
			</div>
		{:else}<EmptyState
				title={query ? 'No matching plans' : 'No match plans'}
			/>{/if}
	{:else if view === 'rankings'}
		<div class="search">
			<SearchField
				label="Search rankings"
				placeholder="Search teams"
				bind:value={query}
			/>
		</div>
		<div class="split">
			<section class="surface">
				<h2>Predicted event standings</h2>
				{#if visibleForecast.length}
					<div class="table-wrap">
						<table aria-label="Predicted event standings">
							<thead
								><tr
									><th scope="col">Rank</th><th scope="col">Team</th><th
										scope="col">Name</th
									><th scope="col">Projected RP</th><th scope="col"
										>Projected record</th
									></tr
								></thead
							>
							<tbody
								>{#each visibleForecast as row (row.teamNumber)}
									<tr class:own-team={row.teamNumber === session.user?.team}>
										<td>{row.rank}</td><td
											><button
												class="team-link"
												onclick={() => onlookup(row.teamNumber)}
												>{row.teamNumber}</button
											></td
										>
										<td>{row.team?.name ?? '—'}</td><td
											>{row.rankingPoints ?? '—'}</td
										><td>{record(row)}</td>
									</tr>
								{/each}</tbody
							>
						</table>
					</div>
				{:else if !loading}<EmptyState
						title={query ? 'No matching teams' : 'Forecast unavailable'}
					/>{/if}
			</section>
			<aside class="surface">
				<h2>Projection</h2>
				<dl>
					<div>
						<dt>Event</dt>
						<dd>{session.event?.name ?? 'No tournament'}</dd>
					</div>
					{#if session.data.kind === 'mock'}<div>
							<dt>Source</dt>
							<dd>Sample projection</dd>
						</div>{/if}
				</dl>
				<Button
					variant="secondary"
					disabled={loading || !session.event}
					onclick={onrun}>Recalculate</Button
				>
				<Button variant="secondary" onclick={() => ontool('strategy.ranksim')}
					>Open RankSim</Button
				>
			</aside>
		</div>
	{:else if view === 'predictor'}
		<div class="matchup">
			{#each [{ color: 'blue', offset: 3 }, { color: 'red', offset: 0 }] as side (side.color)}
				<div
					class="lineup"
					class:blue={side.color === 'blue'}
					class:red={side.color === 'red'}
					aria-label={side.color + ' alliance'}
				>
					{#each [0, 1, 2] as station (station)}
						{@const index = side.offset + station}
						{@const team = slots[index]}
						<button
							aria-label={(side.color === 'blue' ? 'B' : 'R') +
								(station + 1) +
								': ' +
								(team ?? 'Choose team')}
							onclick={() => onpick(index)}
						>
							<strong>{team ?? 'Choose team'}</strong>{#if team}<small
									>{names.get(team) ?? ''}</small
								>{/if}
						</button>
					{/each}
					<span class="score"
						><strong
							>{formatAnalysisValue(
								side.color === 'blue' ? blueScore : redScore,
							)}</strong
						>{#if prediction}<small>Predicted</small>{/if}</span
					>
				</div>
			{/each}
		</div>
		<div class="split">
			<section class="surface">
				<h2>Prediction</h2>
				{#if prediction}
					<dl class="score-breakdown">
						<div>
							<dt>Projected margin</dt>
							<dd>
								{margin === undefined
									? '—'
									: margin === 0
										? 'Tie'
										: '+' +
											formatAnalysisValue(Math.abs(margin)) +
											(margin > 0 ? ' Red' : ' Blue')}
							</dd>
						</div>
						<div>
							<dt>Red win estimate (uncalibrated)</dt>
							<dd>
								{prediction.redWinning == null
									? '—'
									: Math.round(prediction.redWinning * 100) + '%'}
							</dd>
						</div>
					</dl>
				{:else if !loading}<EmptyState
						title={ready ? 'Prediction unavailable' : 'Choose six teams'}
					/>{/if}
			</section>
			<aside class="surface">
				<h2>Model inputs</h2>
				<dl>
					<div>
						<dt>Source</dt>
						<dd>{session.event?.name ?? 'No tournament'}</dd>
					</div>
				</dl>
				<Button disabled={!ready || loading} onclick={onrun}
					>Run prediction</Button
				>
			</aside>
		</div>
		{#if prediction}<AllianceComparison
				{prediction}
				{names}
				mock={session.data.kind === 'mock'}
				{onlookup}
			/>{/if}
	{:else}
		<div class="alliance-heading">
			<h2>Lineup</h2>
			<section
				class="alliance-totals"
				aria-label="Alliance totals"
				aria-live="polite"
				aria-busy={loading}
			>
				<span
					><small>Avg. fuel output</small><strong
						>{formatAnalysisValue(
							prediction?.redAlliance.totalFuelOutputted,
						)}</strong
					></span
				>
				<span
					><small>Avg. points</small><strong
						>{formatAnalysisValue(prediction?.redAlliance.totalPoints)}</strong
					></span
				>
			</section>
		</div>
		<div class="split">
			<section class="surface">
				<h2>Team contributions</h2>
				{#if prediction?.redAlliance.teams.length}
					<div class="table-wrap">
						<table aria-label="Alliance team contributions">
							<thead
								><tr
									><th scope="col">Team</th><th scope="col">Predicted fuel</th
									><th scope="col">Defense time</th></tr
								></thead
							>
							<tbody
								>{#each prediction.redAlliance.teams as team (team.team)}
									<tr
										><td
											><button
												class="team-link"
												onclick={() => onlookup(team.team)}
												>{team.team}
												<small>{names.get(team.team) ?? ''}</small></button
											></td
										>
										<td class="contribution"
											>{formatAnalysisValue(team.fuelScored)}
											{#if team.fuelScored != null}<span
													class="track"
													aria-hidden="true"
													><i
														style:inline-size={Math.max(
															0,
															(team.fuelScored / maxFuel) * 100,
														) + '%'}
													></i></span
												>{/if}
										</td>
										<td class="contribution"
											>{formatAnalysisValue(team.defenseSeconds, ' s')}
											{#if team.defenseSeconds != null}<span
													class="track neutral"
													aria-hidden="true"
													><i
														style:inline-size={Math.max(
															0,
															(team.defenseSeconds / maxDefense) * 100,
														) + '%'}
													></i></span
												>{/if}
										</td></tr
									>
								{/each}</tbody
							>
						</table>
					</div>
				{:else if !loading}<EmptyState
						title={ready
							? 'Alliance metrics unavailable'
							: 'Choose an alliance'}
					/>{/if}
			</section>
			<aside class="surface">
				<h2>Alliance lineup</h2>
				<dl>
					<div>
						<dt>Event</dt>
						<dd>{session.event?.name ?? 'No tournament'}</dd>
					</div>
				</dl>
				{#each [0, 1, 2] as station (station)}
					<button
						class="menu-entry"
						aria-label={'R' +
							(station + 1) +
							': ' +
							(slots[station] ?? 'Choose team')}
						onclick={() => onpick(station)}
					>
						<span>{slots[station] ?? 'Choose team'}</span><span
							aria-hidden="true"><Glyph name="chevron_right" size={18} /></span
						>
					</button>
				{/each}
			</aside>
		</div>
	{/if}
</div>

<style>
	.desktop-strategy {
		display: grid;
		gap: 18px;
	}
	.split {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(205px, 1fr);
		gap: 20px;
		align-items: start;
	}
	.split.plans {
		grid-template-columns: minmax(185px, 2fr) minmax(0, 5fr);
	}
	.surface {
		padding: 16px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		background: var(--mg-surface, #252525);
	}
	h2 {
		margin: 0 0 12px;
		font:
			500 20px/28px Roboto,
			sans-serif;
	}
	.match-heading {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 16px;
	}
	.desktop-strategy > .match-heading {
		margin-bottom: -11px;
	}
	.desktop-strategy > .match-heading h2 {
		margin: 0;
	}
	.menu-entry {
		width: 100%;
		min-height: 40px;
		display: flex;
		gap: 10px;
		align-items: center;
		justify-content: space-between;
		text-align: start;
		padding: 7px 11px;
		border-radius: 7px;
		background: #2d2c32;
		color: inherit;
	}
	.menu-entry + .menu-entry {
		margin-top: 8px;
	}
	.menu-entry:hover,
	.team-link:hover {
		background: var(--mg-control-selected, #3a3a3a);
	}
	.menu-entry[aria-pressed='true'] {
		background: var(--mg-control-selected, #3a3a3a);
	}
	small,
	dt {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.search {
		max-width: 300px;
	}
	dl {
		margin: 0 0 14px;
	}
	dl > div {
		display: grid;
		gap: 3px;
		padding: 8px 0;
		border-bottom: 1px solid var(--mg-line-subtle, #373737);
	}
	dl > div:last-child {
		border: none;
	}
	dt {
		font-size: 13px;
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.surface-actions {
		display: flex;
		justify-content: end;
	}
	.table-wrap {
		overflow: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: start;
		font-variant-numeric: tabular-nums;
	}
	:is(th, td) {
		padding: 9px 8px;
		text-align: start;
		border-bottom: 1px solid var(--mg-line-subtle, #373737);
	}
	th {
		font-size: 13px;
		font-weight: normal;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	tbody tr:last-child td {
		border: none;
	}
	tr.own-team {
		background: #2d2937;
	}
	.team-link {
		color: inherit;
		background: transparent;
		border-radius: 5px;
		padding: 3px 5px;
	}
	.matchup {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 8px;
		padding: 8px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		background: var(--mg-surface, #252525);
	}
	.lineup {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
		min-width: 0;
		border-radius: 8px;
		padding: 4px 7px;
		align-items: center;
	}
	.lineup.blue {
		background: #364077;
	}
	.lineup.red {
		background: #793f3e;
		grid-template-columns: auto repeat(3, minmax(0, 1fr));
	}
	.lineup.red .score {
		grid-row: 1;
		grid-column: 1;
	}
	.lineup button,
	.score {
		display: grid;
		min-width: 0;
		gap: 1px;
		padding: 6px;
		color: inherit;
		text-align: center;
		background: transparent;
		border-radius: 5px;
	}
	.lineup button:hover {
		background: #0002;
	}
	.lineup button small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: inherit;
	}
	.score {
		min-width: 55px;
		font-variant-numeric: tabular-nums;
	}
	.score strong,
	.score-breakdown dd {
		font-size: 22px;
		font-weight: 600;
	}
	.score-breakdown {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		margin: 0;
		gap: 12px;
	}
	.score-breakdown > div {
		padding: 12px;
		border: 0;
		border-radius: 8px;
		background: #2e2d35;
	}

	.alliance-heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	.alliance-heading h2 {
		margin: 0;
	}
	.alliance-totals {
		display: flex;
		gap: 24px;
		padding: 8px 12px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #252525);
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.alliance-totals span {
		display: grid;
		gap: 4px;
	}
	.alliance-totals strong {
		font-size: 20px;
	}
	.contribution {
		min-width: 98px;
	}
	.track {
		display: block;
		margin-top: 4px;
		border-radius: 4px;
		overflow: hidden;
		background: #37373d;
	}
	.track i {
		display: block;
		height: 4px;
		background: var(--mg-primary, #b59aff);
		border-radius: 4px;
	}
	.track.neutral i {
		background: #a5a3ae;
	}
</style>
