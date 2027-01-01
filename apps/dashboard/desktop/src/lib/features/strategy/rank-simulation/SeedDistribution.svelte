<script lang="ts">
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { RankSimulationData } from '@lovat/contracts';
	import type { UserSummary } from '#lib/data/model.ts';
	import { loadForecastContext } from '../forecast-history/api.ts';
	import { seedDistribution } from './distribution.ts';
	import type { Overrides } from './model.ts';

	let {
		data,
		user,
		overrides,
		focus,
		names,
		mock,
	}: {
		data: RankSimulationData;
		user: UserSummary | undefined;
		overrides: Overrides;
		focus: number | undefined;
		names: ReadonlyMap<number, string>;
		mock: boolean;
	} = $props();

	let result = $state<ReturnType<typeof seedDistribution> | null>(null);
	let error = $state('');
	let loading = $state(false);
	let generation = 0;
	const selected = $derived(result?.rows.find((row) => row.team === focus));
	const percentage = (p: number) => (p * 100).toFixed(1) + '%';
	const bounds = (p: [number, number], percent = true) => {
		const format = percent ? percentage : (x: number) => x.toFixed(1);
		return Math.abs(p[0] - p[1]) < 1e-8
			? format(p[0])
			: format(p[0]) + '–' + format(p[1]);
	};

	$effect(() => {
		data;
		user;
		overrides;
		focus;
		generation++;
		result = null;
		error = '';
		loading = false;
	});
	async function run() {
		if (!user || mock || loading || data.season !== 2026) return;
		const runId = ++generation;
		const event = data.eventId;
		const input = data;
		const scenario = { ...overrides };
		const target = focus;
		loading = true;
		error = '';
		result = null;
		try {
			const verified = await loadForecastContext(user, event);
			if (generation !== runId) return;
			const forecast = seedDistribution(
				input.matches,
				verified.matches,
				scenario,
				target,
			);
			if (generation === runId) result = forecast;
		} catch (cause) {
			if (generation === runId)
				error =
					cause instanceof Error
						? cause.message
						: 'Unable to calculate rank probabilities.';
		} finally {
			if (generation === runId) loading = false;
		}
	}
</script>

<section class="probabilities" aria-label="Projected seed probabilities">
	<div class="heading">
		<div>
			<h2>Seed distribution</h2>
			<p>2026 official-results model · same-event evidence only</p>
		</div>
		<Button
			variant="secondary"
			disabled={loading || mock || !user}
			onclick={run}
		>
			{loading ? 'Checking historical results…' : 'Run simulation'}
		</Button>
	</div>
	<p>
		Results-only OPR, paired score and bonus RP residuals, and chronological
		match-level holdout validation. Future results are sampled independently;
		uncertain FMS tiebreakers are shown as bounds. Captain opportunity means #1
		qualification seed, not eventual alliance captain after selections. Model
		frequencies are conditional estimates, not calibrated final-seed guarantees.
	</p>
	{#if mock}<p>
			Requires real official match timestamps and results. Sample data is not
			used.
		</p>{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#if result}
		<div class="validation" role="status">
			<strong>Historical match validation</strong>
			<span
				>{result.validation.calibration} calibration matches · {result
					.validation.holdout} untouched chronological holdout residuals</span
			>
			<span
				>Win Brier (3 outcomes, lower is better): {result.validation.brier.toFixed(
					3,
				)} vs {result.validation.baselineBrier.toFixed(3)} baseline</span
			>
			<span
				>Score MAE: {result.validation.scoreMae.toFixed(1)} vs {result.validation.baselineScoreMae.toFixed(
					1,
				)} event-mean baseline · Bonus RP MAE: {result.validation.bonusMae.toFixed(
					2,
				)}</span
			>
			<span
				>{result.trials
					? result.trials.toLocaleString() + ' simulations · '
					: 'No forecast simulations · '} excludes unforecast future disqualifications
				and schedule revisions. No cross-event rank calibration.</span
			>
		</div>
		{#if result.reason}<p role="status">{result.reason}</p>{/if}
		{#if selected}
			<h3>#{selected.team} {names.get(selected.team) ?? ''}</h3>
			<div class="histogram">
				{#each selected.atRank as range, i}
					{#if range[1] > 0}
						<div class="bar">
							<span>#{i + 1}</span>
							<div class="track">
								<div class="possible" style:width={percentage(range[1])}></div>
								<div class="certain" style:width={percentage(range[0])}></div>
							</div>
							<span>{bounds(range)}</span>
						</div>
					{/if}
				{/each}
			</div>
			<p>
				Solid = definitely this seed; shaded = this seed is possible within an
				RP tie. Upper bounds across ranks need not sum to 100%.
			</p>
		{/if}
		{#if result.rows.length}<div class="table-container">
				<table>
					<thead
						><tr
							><th scope="col">Team</th><th scope="col">Mean seed range</th><th
								scope="col">#1 seed</th
							><th scope="col">Top eight</th></tr
						></thead
					>
					<tbody>
						{#each result.rows as row (row.team)}
							<tr class:focused={row.team === focus}
								><th scope="row">#{row.team} {names.get(row.team) ?? ''}</th><td
									>{bounds(row.mean, false)}</td
								><td>{bounds(row.firstSeed)}</td><td>{bounds(row.topEight)}</td
								></tr
							>
						{/each}
					</tbody>
				</table>
			</div>{/if}
	{/if}
</section>

<style>
	.probabilities {
		padding: 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #252525);
		border-radius: 10px;
		margin: 0 0 12px;
	}
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	h2,
	h3 {
		margin: 0;
		font-size: 17px;
	}
	p,
	.validation {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
		line-height: 1.5;
		margin: 4px 0 10px;
	}
	.validation {
		display: grid;
		gap: 3px;
		padding: 10px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 6px;
	}
	.validation strong {
		color: var(--mg-fg-primary, #eee);
	}
	.table-container {
		overflow: auto;
		max-height: 360px;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		text-align: right;
		padding: 7px 10px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		white-space: nowrap;
	}
	th:first-child {
		text-align: left;
	}
	thead th {
		position: sticky;
		top: 0;
		background: var(--mg-surface, #252525);
	}
	.focused {
		background: var(--mg-control-selected, #414141);
	}
	.histogram {
		display: grid;
		gap: 5px;
		padding: 8px 0;
		max-height: 280px;
		overflow: auto;
	}
	.bar {
		display: grid;
		grid-template-columns: 40px 1fr 110px;
		align-items: center;
		gap: 8px;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.track {
		position: relative;
		height: 9px;
		background: var(--mg-line-subtle, #424242);
		border-radius: 3px;
		overflow: hidden;
	}
	.possible,
	.certain {
		position: absolute;
		height: 100%;
		top: 0;
		left: 0;
		background: #a98bdf;
	}
	.possible {
		opacity: 0.4;
	}
</style>
