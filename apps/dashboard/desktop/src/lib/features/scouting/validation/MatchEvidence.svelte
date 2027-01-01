<script lang="ts">
	import { Button, SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import ReportReviewDialog from '#lib/features/reports/review/ReportReviewDialog.svelte';
	import {
		compareAlliance,
		filterObservations,
		reliabilityLabel,
		type MatchQuality,
		type Estimate,
		type Observation,
	} from './model.ts';
	let {
		quality,
		names,
		estimates,
		observations,
		partialObservations,
		detailsLoaded,
		detailLoading,
		scoreError,
		mock,
		eventId,
		partialIndex,
		reviewContext,
		openMatch,
		openReport,
	}: {
		quality: MatchQuality;
		names: ReadonlyMap<number, string>;
		estimates: ReadonlyMap<string, Estimate>;
		observations: Observation[];
		partialObservations: boolean;
		detailsLoaded: boolean;
		detailLoading: boolean;
		scoreError: string;
		mock: boolean;
		eventId: string | undefined;
		partialIndex: boolean;
		reviewContext: string;
		openMatch: () => void;
		openReport: (id: string, team: number) => void;
	} = $props();
	let reviewReport = $state('');
	$effect(() => {
		reviewContext;
		reviewReport = '';
	});
	let noteQuery = $state('');
	let issuesOnly = $state(false);
	const sides = ['red', 'blue'] as const;
	const visibleNotes = $derived(
		filterObservations(observations, noteQuery, issuesOnly),
	);
	const format = (value: number | null) =>
		value === null
			? '—'
			: value.toLocaleString(undefined, { maximumFractionDigits: 1 });
	const signed = (value: number | null) =>
		value === null ? '—' : (value > 0 ? '+' : '') + format(value);
</script>

<div class="heading">
	<h2>{quality.match.label} evidence</h2>
	<Button variant="secondary" onclick={openMatch}>Match details</Button>
</div>
{#each sides as side}
	<div class="alliance" class:blue={side === 'blue'}>
		<div class="alliance-title">{side === 'red' ? 'Red' : 'Blue'} alliance</div>
		{#each quality.match[side] as slot (slot.key)}
			<div class="station">
				<div class="station-heading">
					<span class="team-number">{slot.team}</span><span class="team-name"
						>{names.get(slot.team) ?? ''}</span
					>
					<strong class:missing={slot.ownReports === 0}
						>{slot.ownReports
							? slot.ownReports + ' own'
							: 'Missing own'}</strong
					>
					<small
						>{slot.externalReports === null
							? 'Other: unavailable'
							: slot.externalReports + ' other'}</small
					>
				</div>
				<div class="report-links">
					{#each quality.indexed.filter((row) => row.matchKey === slot.key) as item (item.id)}
						<button
							type="button"
							onclick={() => openReport(item.id, slot.team)}
							aria-label={'Open report ' + item.id + ' for team ' + slot.team}
						>
							{item.scouter}
							<span
								class:missing={item.flagged ||
									item.reliability === 'BAD_REPORT'}
								>{reliabilityLabel(item.reliability, item.flagged)}</span
							>
						</button>
						{#if !mock}<button
								type="button"
								aria-label={'Review report ' +
									item.id +
									' from ' +
									item.scouter}
								onclick={() => (reviewReport = item.id)}>Review</button
							>{/if}
					{/each}
					{#if slot.ownReports > quality.indexed.filter((row) => row.matchKey === slot.key).length}
						<small
							>{partialIndex
								? 'Remaining links outside report index'
								: 'Report index does not include every submitted report'}</small
						>
					{/if}
				</div>
			</div>
		{/each}
	</div>
{/each}

<div class="section">
	<h3>Scouted vs official points</h3>
	<p class="muted">
		REBUILT raw Lovat score (selected sources, excluding flagged/bad reports)
		compared with official score less awarded foul points. A difference is a
		review clue, not proof of an incorrect robot report; matching totals can
		conceal errors.
	</p>
	{#if detailLoading}<p role="status">Loading scoring evidence…</p>
	{:else if mock}<p class="muted">
			Demo reports have no captured scoring measurements.
		</p>
	{:else if !eventId?.startsWith('2026')}<p class="muted">
			Scoring comparison is not defined for this season.
		</p>
	{:else if scoreError}<p role="alert" class="muted">{scoreError}</p>
	{:else if detailsLoaded}
		<table class="score-table">
			<thead
				><tr
					><th scope="col">Alliance</th><th scope="col">Official less fouls</th
					><th scope="col">Raw Lovat</th><th scope="col">Difference</th></tr
				></thead
			>
			<tbody>
				{#each sides as side}
					{@const score = compareAlliance(
						quality.match.scores?.[side],
						quality.match[side],
						estimates,
					)}
					<tr>
						<th scope="row">{side === 'red' ? 'Red' : 'Blue'}</th><td
							>{format(score.official)}</td
						><td
							>{format(score.estimated)}<small>{score.robots}/3 robots</small
							></td
						><td>{signed(score.delta)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p class="muted">
			All three robot estimates and official foul points are required. Dashes
			mean unavailable, not zero.
		</p>
	{/if}
</div>
<div class="section">
	<h3>Qualitative observations</h3>
	<p class="muted">
		Notes and reported robot issues on this match, filtered to your selected
		sources. Report status describes data reliability, not robot reliability.
	</p>
	{#if detailLoading}<p role="status">Loading observations…</p>
	{:else if mock}<p class="muted">
			The demo dataset has no captured observation text.
		</p>
	{:else if detailsLoaded}
		{#if partialObservations}<p role="status" class="muted">
				Some sources or positions could not be loaded completely.
			</p>{/if}
		<SearchField
			label="Search observations"
			placeholder="Search notes, issues, robot or scouter"
			bind:value={noteQuery}
		/>
		<Button variant="secondary" onclick={() => (issuesOnly = !issuesOnly)}
			>{issuesOnly ? 'Show all observations' : 'Robot issues only'}</Button
		>
		{#each visibleNotes as note (note.team + ':' + note.id)}
			<div class="observation">
				<button type="button" onclick={() => openReport(note.id, note.team)}
					>{note.team} · {note.scouter}</button
				>
				{#if note.sourceTeam}<small>Source team {note.sourceTeam}</small>{/if}
				{#if note.note.trim()}<p>{note.note}</p>{/if}
				{#if note.issue.trim()}<p class="issue">
						<strong>Robot issue:</strong>
						{note.issue}
					</p>{/if}
			</div>
		{:else}<p class="muted">
				{partialObservations
					? 'No matching observations in the loaded subset.'
					: 'No matching observations in selected sources.'}
			</p>{/each}
	{/if}
</div>

{#if reviewReport && !mock}<ReportReviewDialog
		reportId={reviewReport}
		contextKey={reviewContext}
		close={() => (reviewReport = '')}
	/>{/if}

<style>
	.heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}
	h2,
	h3 {
		margin: 0;
		font:
			500 17px/24px Heebo,
			sans-serif;
	}
	h3 {
		font-size: 16px;
	}
	.alliance {
		border: 1px solid var(--mg-line-subtle, #414141);
		border-radius: 8px;
		overflow: hidden;
	}
	.alliance-title {
		padding: 7px 10px;
		background: #633c3e;
		color: #fff;
		font-weight: 500;
		font-size: 13px;
	}
	.blue .alliance-title {
		background: #36446d;
	}
	.station {
		padding: 8px 10px;
		border-top: 1px solid var(--mg-line-subtle, #414141);
	}
	.station-heading {
		display: flex;
		gap: 8px;
		align-items: baseline;
		flex-wrap: wrap;
	}
	.team-number {
		font-weight: 600;
		min-width: 35px;
		font-variant-numeric: tabular-nums;
	}
	.team-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.station-heading strong {
		font-size: 13px;
		font-weight: 500;
	}
	.station-heading small,
	.report-links small,
	.muted,
	.observation small,
	.score-table small {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
		line-height: 1.5;
	}
	.missing {
		color: var(--mg-danger, #f39794);
	}
	.report-links {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		margin-top: 5px;
	}
	.report-links button,
	.observation button {
		color: inherit;
		background: var(--mg-control-selected, #383838);
		padding: 4px 7px;
		min-height: 26px;
		border-radius: 5px;
		text-align: left;
		font-size: 12px;
	}
	.report-links button span {
		font-size: 11px;
		opacity: 0.9;
		margin-left: 3px;
	}
	button:focus-visible {
		outline: 2px solid var(--mg-line-accent, #b59aff);
		outline-offset: 2px;
	}
	.section {
		display: grid;
		gap: 8px;
		padding-top: 8px;
		border-top: 1px solid var(--mg-line-subtle, #414141);
	}
	p {
		margin: 0;
	}
	.score-table {
		border-collapse: collapse;
		width: 100%;
		font-size: 13px;
		text-align: left;
		font-variant-numeric: tabular-nums;
	}
	.score-table th,
	.score-table td {
		border-bottom: 1px solid var(--mg-line-subtle, #414141);
		padding: 5px;
		vertical-align: top;
	}
	.score-table th {
		font-weight: 500;
	}
	.score-table small {
		display: block;
	}
	.observation {
		display: grid;
		gap: 4px;
		padding: 8px 0;
		border-bottom: 1px solid var(--mg-line-subtle, #414141);
		overflow-wrap: anywhere;
		white-space: pre-wrap;
		font-size: 13px;
	}
	.observation button {
		justify-self: start;
	}
	.issue {
		color: #f4be89;
	}
</style>
