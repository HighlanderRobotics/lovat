<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import type { ComparisonRow } from '#lib/features/strategy/comparison/model.ts';
	import type { MetricCriterion } from './metrics.ts';
	import { scoreBreakdown } from './metric-detail.ts';
	let {
		row,
		cohort,
		criteria,
		score,
		onclose,
	}: {
		row: ComparisonRow;
		cohort: readonly ComparisonRow[];
		criteria: readonly MetricCriterion[];
		score?: number | null;
		onclose: () => void;
	} = $props();
	const breakdown = $derived(scoreBreakdown(cohort, criteria, row.team.number));
</script>

<section
	class="score-details"
	aria-label={'Pick score details for ' + row.team.number}
>
	<header>
		<div>
			<h3>Pick score breakdown</h3>
			<small>{row.team.number} · {row.team.name}</small>
		</div>
		<strong>{score == null ? '—' : score.toFixed(1)}</strong><button
			aria-label="Close metric details"
			onclick={onclose}><Icon name="close" size={20} /></button
		>
	</header>
	{#if breakdown.length}
		<div class="criteria">
			{#each breakdown as criterion}
				<div>
					<span>{criterion.label}</span><small
						>Observed {criterion.value.toFixed(1)} · {criterion.direction ===
						'higher'
							? 'Higher'
							: 'Lower'} preferred · weight {criterion.weight}</small
					><strong>{criterion.contribution.toFixed(1)} pts</strong>
				</div>
			{/each}
		</div>
		<small
			>Contributions are normalized over teams with all active criteria
			observed. They add to the weighted pick score, not an alliance
			recommendation.</small
		>
	{:else}<p>
			There is no complete weighted-criteria breakdown available for this score.
		</p>{/if}
</section>

<style>
	.score-details {
		padding: 16px 20px;
		background: var(--mg-surface, #292929);
		white-space: normal;
	}
	header {
		display: flex;
		align-items: center;
		gap: 14px;
		margin-bottom: 14px;
	}
	header div {
		flex: 1;
	}
	h3 {
		font-size: 16px;
		font-weight: 500;
		margin: 0 0 3px;
	}
	header strong {
		font-size: 22px;
		font-weight: 500;
	}
	small,
	p {
		font-size: 12px;
		color: var(--mg-fg-secondary, #aaa);
	}
	button {
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		cursor: pointer;
		background: none;
		color: inherit;
		border: 0;
		border-radius: 6px;
	}
	button:hover {
		background: var(--mg-control-selected, #353535);
	}
	.criteria {
		display: grid;
		gap: 5px;
		margin-bottom: 10px;
	}
	.criteria > div {
		display: grid;
		grid-template-columns: minmax(110px, 1fr) minmax(140px, 2fr) auto;
		align-items: center;
		gap: 12px;
		padding: 9px 12px;
		border-radius: 6px;
		background: var(--mg-base, #1f1f1f);
		font-size: 13px;
	}
	.criteria strong {
		font-weight: 500;
		text-align: right;
	}
</style>
