<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { robotRoleNames } from '#lib/models/types.ts';
	import {
		autoClimbNames,
		describeEvent,
		endgameClimbNames,
		type SingleScoutReportAnalysis,
		type ScoutReportEvent,
	} from '#lib/models/scoutReport.ts';

	let {
		timeline,
		analysis,
		events,
		eventName,
		matchLabel,
		scouter,
		sourceTeam,
		flagged,
	}: {
		timeline: boolean;
		analysis?: SingleScoutReportAnalysis;
		events: readonly ScoutReportEvent[];
		eventName?: string;
		matchLabel?: string;
		scouter?: string;
		sourceTeam?: number;
		flagged?: boolean;
	} = $props();
	const reportFlag = $derived(
		analysis?.reliability?.startsWith('FLAGGED') || flagged === true,
	);
	const roles = $derived(
		analysis?.robotRoles
			.map((role) => robotRoleNames[role])
			.filter(Boolean)
			.join(', ') || '—',
	);
	const number = (value: unknown, suffix = '') =>
		typeof value === 'number' && Number.isFinite(value)
			? new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(
					value,
				) + suffix
			: '—';
	const seconds = (timestamp: number) =>
		Math.floor(timestamp / 60000) +
		':' +
		String(Math.floor(timestamp / 1000) % 60).padStart(2, '0');
	const data = $derived(
		analysis
			? [
					{
						title: 'Scoring & feeding',
						rows: [
							['Fuel points', number(analysis.fuelScore)],
							['Fuel fed', number(analysis.ballsFed)],
							['Scoring rate', number(analysis.scoringRate)],
							['Volleys', number(analysis.volleys)],
							['Auto climb', autoClimbNames[analysis.autoClimb] ?? '—'],
							['Endgame climb', endgameClimbNames[analysis.climbResult] ?? '—'],
						],
					},
					{
						title: 'Defense & ratings',
						rows: [
							['Camping time', number(analysis.campingDefenseTime, ' s')],
							['Contact time', number(analysis.contactDefenseTime, ' s')],
							['Driver ability', number(analysis.driverAbility, ' / 5')],
							[
								'Defense effectiveness',
								number(analysis.defenseEffectiveness, ' / 5'),
							],
						],
					},
				]
			: [],
	);
	const timelineRows = $derived(
		events.slice().sort((a, b) => a.timestamp - b.timestamp),
	);
</script>

<div class="report-columns">
	<div class="main">
		{#if timeline}
			{#if timelineRows.length}
				<section class="panel" aria-label="Captured events">
					<h2>Captured events</h2>
					<table>
						<thead
							><tr
								><th scope="col" class="time">Time</th><th scope="col">Phase</th
								><th scope="col">Event</th><th scope="col" class="value"
									>Value</th
								></tr
							></thead
						>
						<tbody>
							{#each timelineRows as event, index (`${event.timestamp}:${index}`)}
								<tr
									><td class="time">{seconds(event.timestamp)}</td><td>—</td><td
										>{describeEvent({ ...event, quantity: 0 })}</td
									><td class="value"
										>{event.quantity > 0 ? number(event.quantity) : '—'}</td
									></tr
								>
							{/each}
						</tbody>
					</table>
				</section>
			{:else}<EmptyState title="No timeline available" />{/if}
		{:else if analysis?.noShow}
			<section class="panel">
				<h2>No show</h2>
				<p>Robot did not appear for this match.</p>
				{#if analysis.notes}<p>{analysis.notes}</p>{/if}
			</section>
		{:else if analysis}
			<section class="panel" aria-label="Report summary">
				<h2>
					<img src="/design-assets/desktop-event/report.svg" alt="" />Report
					summary
				</h2>
				<dl class="summary">
					<div>
						<dt>Score</dt>
						<dd class="key-value">{number(analysis.totalPoints)}</dd>
					</div>
					<div>
						<dt>Roles</dt>
						<dd>{roles}</dd>
					</div>
					<div>
						<dt>Accuracy</dt>
						<dd class="key-value">{number(analysis.accuracy, '%')}</dd>
					</div>
				</dl>
			</section>
			{#each data as section (section.title)}
				<section class="panel" aria-label={section.title}>
					<h2>{section.title}</h2>
					<table>
						<thead
							><tr
								><th scope="col">Metric</th><th class="value" scope="col"
									>Value</th
								></tr
							></thead
						>
						<tbody
							>{#each section.rows as [label, value] (label)}<tr
									><th scope="row">{label}</th><td class="value">{value}</td
									></tr
								>{/each}</tbody
						>
					</table>
				</section>
			{/each}
			{#if analysis.notes}<section class="panel">
					<h2>Notes</h2>
					<p data-copyable>{analysis.notes}</p>
				</section>{/if}
			{#if analysis.robotBrokeDescription}<section class="panel">
					<h2>Robot reliability</h2>
					<p>{analysis.robotBrokeDescription}</p>
				</section>{/if}
		{:else}<EmptyState title="Report metrics unavailable" />{/if}
	</div>
	<aside class="panel details" aria-label="Report details">
		<h2>
			{#if timeline}<img
					src="/design-assets/desktop-event/report.svg"
					alt=""
				/>{/if}Report details
		</h2>
		<dl>
			<div>
				<dt>Scouter</dt>
				<dd>{scouter || '—'}</dd>
			</div>
			{#if timeline}
				<div>
					<dt>Match</dt>
					<dd>{matchLabel || '—'}</dd>
				</div>
				<div>
					<dt>Source</dt>
					<dd>{sourceTeam != null ? `Team ${sourceTeam}` : '—'}</dd>
				</div>
			{:else}
				<div>
					<dt>Event</dt>
					<dd>{eventName || '—'}</dd>
				</div>
				{#if analysis}<div>
						<dt>Defense</dt>
						<dd>
							{number(
								analysis.campingDefenseTime + analysis.contactDefenseTime,
								' s',
							)}
						</dd>
					</div>{/if}
			{/if}
			<div>
				<dt>Flag</dt>
				<dd class:flagged={reportFlag}>
					{reportFlag ? 'Flagged' : flagged === false ? 'Not flagged' : '—'}
				</dd>
			</div>
		</dl>
	</aside>
</div>

<style>
	.report-columns {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		align-items: start;
		gap: 20px;
	}
	.main {
		display: grid;
		gap: 14px;
		min-width: 0;
	}
	.panel {
		min-width: 0;
		border: 1px solid var(--mg-line-edge, #3d3d3d);
		border-radius: var(--mg-radius-md, 12px);
		background: var(--mg-surface, #262626);
		padding: 14px 16px;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 10px;
		font:
			500 19px/26px Roboto,
			sans-serif;
	}
	.summary {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
		padding: 8px 12px;
	}
	dl,
	dd {
		margin: 0;
	}
	dt {
		color: var(--mg-fg-secondary, #aaa);
		font:
			400 13px/18px Roboto,
			sans-serif;
		margin: 0 0 3px;
	}
	dd {
		font:
			400 15px/21px Roboto,
			sans-serif;
		overflow-wrap: anywhere;
	}
	.key-value {
		font:
			500 28px/36px Roboto,
			sans-serif;
	}
	.summary dd:not(.key-value) {
		font-weight: 500;
		font-size: 18px;
		line-height: 26px;
	}
	.details dl > div {
		border-block-end: 1px solid var(--mg-line-edge, #3b3b3b);
		padding: 10px 0;
	}
	.details dl > div:first-child {
		padding-block-start: 0;
	}
	.details dl > div:last-child {
		border-block-end: none;
		padding-block-end: 0;
	}
	dd.flagged {
		color: #fba59f;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font:
			400 14px/20px Roboto,
			sans-serif;
	}
	th,
	td {
		text-align: start;
		border-block-end: 1px solid var(--mg-line-edge, #3b3b3b);
		padding: 11px 0;
	}
	thead th {
		color: var(--mg-fg-secondary, #aaa);
		font-weight: 400;
	}
	tbody th {
		font-weight: 400;
	}
	tbody tr:last-child > * {
		border-block-end: none;
	}
	.value {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.time {
		text-align: end;
		font-variant-numeric: tabular-nums;
		padding-inline-end: 8px;
	}
	p {
		margin: 0;
		white-space: pre-wrap;
	}
</style>
