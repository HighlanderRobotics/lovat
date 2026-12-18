<script lang="ts">
	import type { Report } from '../model.ts';
	let { reports }: { reports: readonly Report[] } = $props();

	const matches = $derived(
		reports
			.flatMap((report) => {
				const score = report.metrics?.scoreFor;
				return report.officialMatch &&
					typeof score === 'number' &&
					Number.isFinite(score) &&
					score >= 0
					? [{ label: report.match ?? 'Match', score, id: report.id }]
					: [];
			})
			.slice(-8),
	);
	const max = $derived(Math.max(1, ...matches.map((match) => match.score)));
</script>

<section class="match-scores" aria-label="Match scores">
	<h3>Match Scores</h3>
	{#each matches as match (match.id)}
		<div class="result">
			<span>{match.label.replace('Qualification ', 'Q')}</span>
			<div class="track" aria-hidden="true">
				<div style:width={`${(100 * match.score) / max}%`}></div>
			</div>
			<strong>{Math.round(match.score)}</strong>
		</div>
	{:else}
		<p>No official match scores for this source.</p>
	{/each}
</section>

<style>
	.match-scores {
		align-self: start;
		padding: 14px 16px;
		background: var(--mg-surface, #262626);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		display: grid;
		gap: 8px;
	}
	h3 {
		font:
			500 20px/26px Heebo,
			sans-serif;
		margin: 0 0 4px;
	}
	.result {
		display: grid;
		grid-template-columns: 70px minmax(0, 1fr) 36px;
		gap: 14px;
		align-items: center;
		font:
			400 13px/20px Roboto,
			sans-serif;
	}
	.result span {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.result strong {
		text-align: end;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.track {
		background: #ffffff1f;
		height: 7px;
		border-radius: 8px;
	}
	.track > div {
		background: var(--mg-primary, #b59aff);
		height: 100%;
		border-radius: inherit;
		opacity: 0.78;
	}
	p {
		margin: 2px 0;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
</style>
