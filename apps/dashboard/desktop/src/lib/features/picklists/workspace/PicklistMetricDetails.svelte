<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import type { ComparisonRow } from '#lib/features/strategy/comparison/model.ts';
	import { formatCell } from '#lib/features/strategy/comparison/model.ts';
	import {
		metricObservations,
		describeObservations,
		isCoverage,
	} from './metric-detail.ts';
	import { type MetricColumn } from './metrics.ts';
	let {
		row,
		column,
		formSamples,
		recent,
		sample,
		onclose,
	}: {
		row: ComparisonRow;
		column: MetricColumn;
		formSamples?: {
			match: string;
			value: number | null;
			recentEligible: boolean;
		}[];
		recent: number;
		sample: boolean;
		onclose: () => void;
	} = $props();
	const observations = $derived(
		column.kind === 'form'
			? (formSamples ?? [])
			: metricObservations(row, column),
	);
	const stats = $derived(describeObservations(observations, recent));
	const coverage = $derived(isCoverage(column));
	const loaded = $derived(
		column.kind === 'official' ||
			row.cells[column.id]?.samples !== undefined ||
			(!!column.metric &&
				row.cells['scout:' + column.metric]?.samples !== undefined),
	);
	const chartMax = $derived(
		Math.max(1, ...observations.map((o) => Math.abs(o.value ?? 0))),
	);
	const score = (value: number | null | undefined) =>
		value == null ? '—' : value.toFixed(1);
	const summaries = $derived([
		{ label: 'Average', value: stats.mean },
		{ label: 'Median', value: stats.median },
		{ label: 'Std. deviation', value: stats.deviation },
		{ label: 'Minimum', value: stats.minimum },
		{ label: 'Maximum', value: stats.maximum },
		{
			label: 'Last ' + recent + ' avg',
			value:
				column.kind === 'form'
					? describeObservations(
							formSamples?.filter((s) => s.recentEligible) ?? [],
							recent,
						).recent
					: stats.recent,
		},
	]);
</script>

<section
	class="metric-details"
	aria-label={'Metric details for ' + row.team.number + ' · ' + column.label}
>
	<header>
		<div>
			<h3>{column.label}</h3>
			<small
				>{row.team.displayNumber || row.team.number} · {row.team.name} · {sample
					? 'Sample data'
					: column.kind === 'scouting'
						? 'Lovat reports'
						: column.kind === 'form'
							? 'Lovat form responses'
							: 'Official event data'}</small
			>
		</div>
		<button class="close" aria-label="Close metric details" onclick={onclose}
			><Icon name="close" size={20} /></button
		>
	</header>
	{#if loaded && observations.length}
		<div class="metric-grid">
			{#if !coverage}
				{#each summaries as item}<div class="summary">
						<small>{item.label}</small><strong>{score(item.value)}</strong>
					</div>{/each}
			{/if}
			<div class="summary">
				<small>Known observations</small><strong
					>{stats.known}/{stats.eligible}</strong
				>
			</div>
			<div class="summary">
				<small>{column.kind === 'form' ? 'Samples' : 'Coverage'}</small><strong
					>{column.kind === 'form'
						? (row.cells[column.id]?.samples ?? '—')
						: score(stats.coverage) + '%'}</strong
				>
			</div>
		</div>
		{#if column.metric === 'totalPoints' && (row.cells['scout:autoPoints']?.value != null || row.cells['scout:teleopPoints']?.value != null)}
			<div class="phase">
				<span
					>Auto avg <strong
						>{score(row.cells['scout:autoPoints']?.value)}</strong
					></span
				><span
					>Teleop avg <strong
						>{score(row.cells['scout:teleopPoints']?.value)}</strong
					></span
				>
			</div>
		{/if}
		<div
			class="observations"
			aria-label={column.kind === 'form'
				? 'Form rating samples'
				: 'Per-match breakdown'}
		>
			{#each observations as observation}
				<div class="observation">
					<span>{observation.match}</span>
					<span class="track" class:missing={observation.value === null}
						><span
							style:width={(coverage && observation.value !== null
								? 100
								: (Math.abs(observation.value ?? 0) / chartMax) * 100) + '%'}
							class:negative={(observation.value ?? 0) < 0}
						></span></span
					>
					<strong
						>{coverage
							? observation.value === null
								? 'No report'
								: 'Reported'
							: score(observation.value)}</strong
					>
				</div>
			{/each}
		</div>
		<small class="footnote"
			>{coverage
				? 'Based on completed qualifications with a scored report.'
				: column.kind === 'form'
					? 'Missing ratings are not zero. Multiple ratings of a robot in a match are averaged before calculating statistics.'
					: 'Standard deviation uses the observed values only. Missing matches are not counted as zero.'}{column.kind ===
				'official' && !coverage
				? ' Alliance scores are not individual robot scores.'
				: ''}</small
		>
	{:else}
		<div class="metric-grid">
			<div class="summary">
				<small>Recorded value</small><strong
					>{formatCell(column.id, row.cells[column.id]?.value)}</strong
				>
			</div>
		</div>
		<p>
			{!loaded
				? column.kind === 'form'
					? 'No authorized event-scoped form ratings are loaded for this metric.'
					: 'No authorized scouting observations are loaded for this metric.'
				: column.kind === 'form'
					? 'No event-scoped form rating samples are available.'
					: 'This is an official event standing; no per-match metric history is available.'}
		</p>
	{/if}
</section>

<style>
	.metric-details {
		padding: 16px 20px;
		background: var(--mg-surface, #292929);
		min-width: 0;
		white-space: normal;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 12px;
	}
	h3 {
		font-size: 16px;
		margin: 0 0 3px;
		font-weight: 500;
	}
	small,
	p {
		font-size: 12px;
		color: var(--mg-fg-secondary, #aaa);
		margin: 0;
	}
	button {
		font: inherit;
		color: inherit;
		background: none;
		border: 0;
		cursor: pointer;
	}
	.close {
		width: 34px;
		height: 34px;
		display: grid;
		place-items: center;
		border-radius: 6px;
	}
	.close:hover {
		background: var(--mg-control-selected, #353535);
	}
	.metric-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
		gap: 8px;
		margin-bottom: 14px;
	}
	.summary {
		padding: 8px 10px;
		border-radius: 6px;
		background: var(--mg-base, #1f1f1f);
		display: grid;
		gap: 3px;
	}
	.summary strong {
		font-size: 17px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.phase {
		display: flex;
		gap: 24px;
		font-size: 13px;
		margin-bottom: 12px;
		color: var(--mg-fg-secondary, #aaa);
	}
	.phase strong {
		color: var(--mg-fg-primary, #e6e6e6);
		margin-left: 6px;
	}
	.observations {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(166px, 1fr));
		gap: 7px 18px;
	}
	.observation {
		display: grid;
		grid-template-columns: 34px minmax(20px, 1fr) auto;
		gap: 8px;
		align-items: center;
		min-width: 0;
		font-size: 12px;
	}
	.observation strong {
		font-weight: 500;
		text-align: right;
	}
	.track {
		height: 6px;
		border-radius: 3px;
		background: var(--mg-base, #1f1f1f);
		overflow: hidden;
	}
	.track > span {
		display: block;
		background: #b59aff;
		height: 100%;
		border-radius: 3px;
	}
	.track > span.negative {
		background: #dba3a3;
	}
	.footnote {
		display: block;
		margin-top: 12px;
		line-height: 17px;
	}
</style>
