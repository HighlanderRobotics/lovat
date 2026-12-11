<script lang="ts">
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import MatchTeamCard from '#lib/components/MatchTeamCard.svelte';
	import PredictionBar from '#lib/components/PredictionBar.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import { motionDuration } from '#lib/shared/motion/duration.ts';
	const scoreText = (value: number | null | undefined) =>
		value == null ? '—' : String(Math.round(value));
	import { lovatAPI, raise } from '#lib/api/client.ts';
	import { matchAnalysis, type MatchMetric } from './matchAnalysis.ts';
	import {
		getScoutReportsByLongMatchKey,
		notesQuery,
		matchPredictionQuery,
		type MinimalScoutReportInfo,
		type Note,
		type MatchPrediction,
	} from '#lib/api/endpoints.ts';
	import { bonusNames, matchScoreboard } from './matchScoreboard.ts';
	let { session, route, onaction }: FeaturePageProps = $props();
	const key = $derived(
		(page.shallow?.url ?? page.url).searchParams.get('match') ?? '',
	);
	const pre = $derived(route.startsWith('match.pre'));
	const allianceColors = ['red', 'blue'] as const;
	let match = $state<ScheduledMatch>(),
		alliance = $state<'red' | 'blue'>('blue'),
		metrics = $state<Record<number, Record<string, MatchMetric>>>({}),
		reports = $state<Record<number, MinimalScoutReportInfo[]>>({}),
		notes = $state<Record<number, Note[]>>({}),
		prediction = $state<MatchPrediction>(),
		expanded = $state<number>(),
		error = $state(''),
		loading = $state(true),
		outcome = $state<'win' | 'tie' | 'loss'>('win'),
		projected = $state<number[]>([]);
	let generation = 0,
		rankingRequest = 0;
	const slots = $derived(
		match ? (alliance === 'red' ? match.redStations : match.blueStations) : [],
	);
	const team = (number: number) =>
		session.roster?.find((t) => t.number === number) ?? {
			number,
			name: 'Team',
			branding: {},
		};
	const metricNumber = (number: number, id: string) => {
		const value = metrics[number]?.[id]?.value;
		return typeof value === 'number' ? value : null;
	};
	const role = (number: number) => {
		const value = metrics[number]?.robotRole?.value;
		if (!value || typeof value !== 'object') return null;
		const winner = Object.entries(value).sort(
			(a, b) => Number(b[1]) - Number(a[1]),
		)[0]?.[0];
		return ['CYCLING', 'SCORING', 'FEEDING', 'DEFENDING', 'IMMOBILE'].indexOf(
			winner ?? '',
		);
	};
	const fuel = (number: number) => {
		const output = metricNumber(number, 'totalFuelOutputted');
		return output === null
			? null
			: output - (metricNumber(number, 'totalBallsFed') ?? 0);
	};
	const official = $derived(match?.scores ?? null);
	const scoreboard = $derived(
		match && session.event && !pre
			? matchScoreboard(session.event.id, match)
			: null,
	);
	function raw(report: string, number: number) {
		onaction({
			type: 'navigation.open',
			route: 'raw.overview',
			params: { report, team: String(number), match: match!.key },
		});
	}
	async function rankOutcome(value: 'win' | 'tie' | 'loss') {
		const request = ++rankingRequest;
		outcome = value;
		projected = [];
		if (!match || session.data.kind !== 'api') return;
		try {
			const r = await lovatAPI.get('/v1/analysis/qualrankingprediction', {
				tournamentKey: session.event!.id,
				match: match.key,
				outcome:
					value === 'tie'
						? 'tie'
						: value === 'win'
							? alliance
							: alliance === 'red'
								? 'blue'
								: 'red',
			});
			if (!r.ok) raise(r, 'Ranking forecast unavailable.');
			if (request === rankingRequest)
				projected = r.json<{ teamNumber: number }[]>().map((t) => t.teamNumber);
		} catch {
			if (request === rankingRequest) projected = [];
		}
	}
	async function load() {
		const id = ++generation;
		rankingRequest++;
		expanded = undefined;
		loading = true;
		error = '';
		match = undefined;
		metrics = {};
		reports = {};
		notes = {};
		prediction = undefined;
		try {
			if (!session.event) throw Error('Select an event first');
			const event = session.event.id;
			const schedule = await session.data.listSchedule(event);
			if (id !== generation) return;
			match = schedule.matches.find(
				(m) => m.key === key || String(m.number) === key,
			);
			if (!match) throw Error('Match not found');
			const selected = match;
			const teams = [...selected.red, ...selected.blue];
			if (session.data.kind === 'api') {
				if (pre) {
					try {
						const value = await matchPredictionQuery(
							selected.red,
							selected.blue,
						).fn();
						if (id === generation) prediction = value;
					} catch (e) {
						if (id === generation)
							error = e instanceof Error ? e.message : 'Prediction unavailable';
					}
					if (id === generation) void rankOutcome(outcome);
				} else {
					const requests = await Promise.allSettled([
						matchAnalysis(teams, selected.key, event),
						...teams.map(async (number, index) => {
							const [items, teamNotes] = await Promise.allSettled([
								getScoutReportsByLongMatchKey(selected.key + '_' + index),
								notesQuery(number).fn(),
							]);
							return {
								number,
								reports: items.status === 'fulfilled' ? items.value : [],
								notes:
									teamNotes.status === 'fulfilled'
										? teamNotes.value.filter(
												(note) =>
													note.matchIdentity.toMediumKey() === selected.key,
											)
										: [],
							};
						}),
					]);
					if (id !== generation) return;
					if (requests[0].status === 'fulfilled')
						metrics = requests[0].value as typeof metrics;
					for (const row of requests.slice(1))
						if (row.status === 'fulfilled') {
							const value = row.value as {
								number: number;
								reports: MinimalScoutReportInfo[];
								notes: Note[];
							};
							reports[value.number] = value.reports;
							notes[value.number] = value.notes;
						}
				}
			}
		} catch (e) {
			if (id === generation)
				error = e instanceof Error ? e.message : 'Match unavailable';
		} finally {
			if (id === generation) loading = false;
		}
	}
	$effect(() => {
		const context = key + session.event?.id + session.dataRevision + pre;
		untrack(() => {
			alliance = route.endsWith('.red') ? 'red' : 'blue';
			void load();
		});
		return () => {
			generation++;
			rankingRequest++;
		};
	});
	const predictedAlliance = $derived(
		prediction
			? alliance === 'red'
				? prediction.redAlliance
				: prediction.blueAlliance
			: undefined,
	);
	const summary = $derived(official?.[alliance]);
</script>

<Page
	title={`${session.event?.name ?? 'Event'} - ${match?.label ?? 'Match'}`}
	back={() => onaction({ type: 'navigation.back' })}
>
	{#if loading}
		<SkeletonRows label="Loading match" count={1} height={52} />
	{:else if match}
		{#if error}<p role="alert">{error}</p>{/if}
		<div class="match-pinned">
			{#if pre}<PredictionBar
					red={prediction?.redAlliance.totalPoints ?? null}
					blue={prediction?.blueAlliance.totalPoints ?? null}
					probability={prediction?.redWinning ?? null}
				/>
			{:else if scoreboard}
				{@const { red, blue } = scoreboard}
				{#snippet bonuses(color: 'red' | 'blue')}
					{@const flags = scoreboard?.[color].bonuses}
					<span
						class="evidence {color}"
						role="group"
						aria-label={color === 'red'
							? 'Red bonus ranking points'
							: 'Blue bonus ranking points'}
					>
						{#if flags}
							{#each flags as earned, i (i)}
								{@const name = bonusNames[i]}
								{@const label = `${name}: ${earned ? 'earned' : 'not earned'}`}
								<span
									class="rp-marker"
									role="img"
									aria-label={label}
									title={label}
								>
									<span class="rp-circle" class:earned aria-hidden="true">
										{#if earned}
											<svg
												width="8"
												height="8"
												viewBox="0 0 8 8"
												fill="none"
												aria-hidden="true"
											>
												<path
													d="m1.5 4 1.7 1.7L6.5 2.5"
													stroke="currentColor"
													stroke-width="1.25"
													stroke-linecap="round"
													stroke-linejoin="round"
												/>
											</svg>
										{/if}
									</span>
								</span>
							{/each}
						{:else if scoreboard?.showBonuses}
							<span class="rp-unknown" title="Ranking bonuses unavailable">
								<span aria-hidden="true">—</span><span class="visually-hidden"
									>Ranking bonuses unavailable</span
								>
							</span>
						{/if}
					</span>
				{/snippet}
				<div class="official-score" aria-label="Final score" role="group">
					{#each allianceColors as color (color)}
						{@const result = color === 'red' ? red : blue}
						{@const opponent = color === 'red' ? blue : red}
						<div
							class="score-side {color}"
							role="group"
							aria-label={color === 'red'
								? 'Red final score'
								: 'Blue final score'}
						>
							{@render bonuses(color)}
							<strong
								class:winner={result.score != null &&
									opponent.score != null &&
									result.score > opponent.score}
								>{scoreText(result.score)}</strong
							>
						</div>
					{/each}
				</div>
			{/if}
			<div class="tabs alliance-tabs" role="tablist" aria-label="Alliance">
				{#each allianceColors as color (color)}<button
						class={color}
						role="tab"
						aria-selected={alliance === color}
						onclick={() => {
							alliance = color;
							if (pre) void rankOutcome(outcome);
						}}>{color === 'red' ? 'Red' : 'Blue'}</button
					>{/each}
			</div>
		</div>
		{#key alliance}<section
				class="alliance-content {alliance}"
				in:fly={{
					x: alliance === 'blue' ? 16 : -16,
					duration: motionDuration(180),
				}}
			>
				<h2>{pre ? 'Predicted Fuel' : 'Fuel Scored'}</h2>
				<div class="team-cards">
					{#each slots as slot, i}{#snippet reportRows()}{#each reports[slot.team] ?? [] as report}<button
									class="report-row"
									onclick={() => raw(report.uuid, slot.team)}
									><span
										>{report.scout.name}{#if report.sourceTeam}<small
												>Team {report.sourceTeam}</small
											>{/if}</span
									><span class="report-value"
										>{scoreText(report.fuelScored)}</span
									><img
										src="/design-assets/27b7f.svg"
										width="16"
										height="16"
										alt=""
									/></button
								>{:else}{#if session.data.kind === 'mock' && slot.submitted}<button
										class="report-row"
										onclick={() =>
											raw(
												`${match!.key}:${alliance === 'red' ? i : i + 3}:0`,
												slot.team,
											)}>{slot.scouter ?? 'Scouter'}</button
									>{/if}{/each}{/snippet}<MatchTeamCard
							children={pre ? undefined : reportRows}
							team={team(slot.team)}
							role={pre
								? predictedAlliance?.teams.find((t) => t.team === slot.team)
										?.role
								: role(slot.team)}
							wholeNumber
							value={pre
								? (predictedAlliance?.teams.find((t) => t.team === slot.team)
										?.fuelScored ?? null)
								: fuel(slot.team)}
							subtitle={pre
								? team(slot.team).name
								: `${reports[slot.team]?.length ?? (slot.submitted ? 1 : 0)} reports`}
							expanded={expanded === slot.team}
							onclick={() => {
								if (pre) onaction({ type: 'lookup.team', team: slot.team });
								else expanded = expanded === slot.team ? undefined : slot.team;
							}}
						></MatchTeamCard>{/each}
				</div>
				{#if pre}<h2>Predicted Ranking Change</h2>
					<div class="tabs" aria-label="Match outcome">
						{#each ['win', 'tie', 'loss'] as result}<button
								aria-pressed={outcome === result}
								onclick={() => rankOutcome(result as typeof outcome)}
								>{result[0].toUpperCase() + result.slice(1)}</button
							>{/each}
					</div>
					<div class="team-cards">
						{#each slots as slot}{@const before = session.standings.find(
								(t) => t.team.number === slot.team,
							)?.rank}{@const after = projected.indexOf(
								slot.team,
							)}<MatchTeamCard
								team={team(slot.team)}
								value={`${before ? '#' + before : '—'} → ${after >= 0 ? '#' + (after + 1) : '—'}`}
								onclick={() =>
									onaction({ type: 'lookup.team', team: slot.team })}
							/>{/each}
					</div>
				{:else}<div class="summary">
						{#each [{ label: 'Fouls', value: summary?.fouls }, { label: 'Auto Climb', value: summary?.autoClimb }, { label: 'Climb', value: summary?.climb }] as stat}<div
							>
								<strong>{scoreText(stat.value)}</strong><span>{stat.label}</span
								>
							</div>{/each}
					</div>
					<h2>Notes</h2>
					<div class="match-notes">
						{#each slots as slot}<article
								class="note-card"
								use:teamColor={{ number: slot.team, flat: true }}
							>
								{#if team(slot.team).branding.logo}<img
										src={team(slot.team).branding.logo}
										width="38"
										height="38"
										alt=""
									/>{/if}
								<div>
									{#each notes[slot.team] ?? [] as note}<p>{note.body}</p>
										<small>{note.author ?? 'Scouter'}</small>{:else}<p>
											No notes for {slot.team}
										</p>{/each}
								</div>
							</article>{/each}
					</div>{/if}
			</section>{/key}
	{:else if error}
		<p role="alert">{error}</p>
	{:else}
		<EmptyState title="Match not found" />
	{/if}
</Page>

<style>
	.alliance-content h2 {
		font:
			500 20px/32px Heebo,
			sans-serif;
		margin: 10px 0;
	}
	.team-cards,
	.match-notes {
		display: grid;
		gap: 10px;
	}
	.match-pinned {
		position: sticky;
		top: 0;
		z-index: 2;
		padding-block: 2px;
	}
	.match-pinned::before {
		content: '';
		position: absolute;
		inset: 0 -26px;
		z-index: -1;
		background: var(--mg-base, #1f1f1f);
	}
	.red {
		--alliance-fill: #512e32;
		--alliance-line: #91565d;
		--alliance-text: #ffc2c4;
	}
	.blue {
		--alliance-fill: #303951;
		--alliance-line: #626f9b;
		--alliance-text: #d1daff;
	}
	.official-score {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
		margin: 7px -3px 10px;
	}
	.score-side {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 4px;
		min-height: 42px;
		padding: 0 8px;
		background: var(--alliance-fill);
		border: 1px solid var(--alliance-line);
		border-radius: 7px;
		color: var(--alliance-text);
	}
	.score-side.blue {
		flex-direction: row-reverse;
	}
	.score-side strong {
		min-width: 3ch;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	.alliance-tabs button {
		color: var(--alliance-text);
		border: 1px solid var(--alliance-line);
	}
	.tabs.alliance-tabs button[aria-selected='true'] {
		background: var(--alliance-fill);
		color: var(--alliance-text);
		border-color: var(--alliance-text);
	}
	.alliance-tabs button:focus-visible {
		outline: 2px solid var(--alliance-text);
		outline-offset: -3px;
	}
	.alliance-content > h2:first-child {
		border-inline-start: 3px solid var(--alliance-line);
		padding-inline-start: 9px;
	}

	.official-score strong {
		font:
			500 20px/32px Heebo,
			sans-serif;
		white-space: nowrap;
	}
	.evidence {
		display: flex;
		gap: 3px;
		min-width: 54px;
	}
	.winner {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.evidence.blue {
		justify-content: end;
	}
	.rp-unknown {
		color: #b7b7b7;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.rp-marker {
		display: grid;
		width: 16px;
		height: 16px;
		place-items: center;
	}
	.rp-circle {
		box-sizing: border-box;
		display: grid;
		width: 13px;
		height: 13px;
		place-items: center;
		border: 1px solid #999;
		border-radius: 50%;
	}
	.evidence.red {
		--rp-earned: #e59c9b;
	}
	.evidence.blue {
		--rp-earned: #9ba6e5;
	}
	.rp-circle.earned {
		border-color: var(--rp-earned);
		background: var(--rp-earned);
		color: #292929;
	}
	.tabs {
		display: flex;
		gap: 4px;
		margin: 10px 0;
	}
	.tabs button {
		flex: 1;
		min-height: 36px;
		border-radius: 8px;
		background: transparent;
		color: #b7b7b7;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.tabs [aria-selected='true'],
	.tabs [aria-pressed='true'] {
		background: #ffffff29;
		color: #e6e6e6;
		font-weight: 500;
	}
	.summary {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
		margin-top: 10px;
	}
	.summary > div {
		display: grid;
		text-align: center;
		padding: 10px 4px;
		border-radius: 7px;
		background: #292929;
		border: 1px solid #424242;
	}
	.summary strong {
		font:
			500 18px/27px Heebo,
			sans-serif;
	}
	.summary span {
		font:
			400 14px/21px Heebo,
			sans-serif;
		color: #b8b8b8;
	}
	.note-card {
		background: var(--mg-surface, #292929);
		display: flex;
		gap: 10px;
		align-items: center;
		padding: 12px;
		border: 1px solid #424242;
		border-radius: 7px;
	}
	.note-card p {
		margin: 0;
		font:
			400 14px/21px Heebo,
			sans-serif;
	}
	.note-card small {
		font:
			400 12px/18px Heebo,
			sans-serif;
		color: #b7b7b7;
	}
	.note-card img {
		flex-shrink: 0;
		border-radius: 4px;
		object-fit: contain;
	}
	.report-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		min-height: 44px;
		margin-bottom: 3px;
		padding: 4px 16px;
		color: inherit;
		border: 1px solid #424242;
		border-radius: 6px;
		background: #292929;
		text-align: start;
		font:
			400 15px/19px Heebo,
			sans-serif;
	}
	.report-value {
		margin-inline-start: auto;
		padding-inline: 12px;
	}
	.report-row small {
		display: block;
		font:
			400 10px/14px Heebo,
			sans-serif;
	}
</style>
