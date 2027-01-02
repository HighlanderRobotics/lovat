<script lang="ts">
	import type { Report } from '../model';
	import Glyph from '#lib/components/Icon.svelte';
	let {
		reports,
		onview,
		compact = false,
	}: {
		reports: readonly Report[];
		onview: () => void;
		compact?: boolean;
	} = $props();
	const recent = $derived(
		reports
			.filter((r) => r.officialMatch)
			.slice(-4)
			.reverse(),
	);
</script>

{#if recent.length}
	<section
		class="results"
		class:compact
		aria-label="Recent qualification results"
	>
		<header>
			<h3>Recent results</h3>
			<button type="button" onclick={onview}
				>All matches <Glyph name="chevron_right" size={16} /></button
			>
		</header>
		<table>
			<thead
				><tr
					><th scope="col">Match</th>{#if compact}<th scope="col">Score</th
						>{:else}<th scope="col">Alliance</th><th scope="col">Opponent</th
						><th scope="col">Margin</th>{/if}<th scope="col">Result</th></tr
				></thead
			>
			<tbody
				>{#each recent as report (report.id)}
					{@const a = report.metrics?.scoreFor}
					{@const b = report.metrics?.scoreAgainst}
					{@const margin =
						typeof a === 'number' &&
						typeof b === 'number' &&
						Number.isFinite(a) &&
						Number.isFinite(b)
							? a - b
							: null}
					<tr
						><th scope="row"
							><a
								href={report.officialMatch?.url}
								target="_blank"
								rel="noreferrer"
								>{report.match?.replace('Qualification ', 'Q') ?? 'Match'}</a
							></th
						>{#if compact}<td>{a ?? '—'} – {b ?? '—'}</td>{:else}<td
								>{a ?? '—'}</td
							><td>{b ?? '—'}</td><td
								>{margin == null ? '—' : margin > 0 ? '+' + margin : margin}</td
							>{/if}<td
							class:win={margin != null && margin > 0}
							class:loss={margin != null && margin < 0}
							>{margin == null
								? '—'
								: margin > 0
									? 'Win'
									: margin < 0
										? 'Loss'
										: 'Tie'}</td
						></tr
					>
				{/each}</tbody
			>
		</table>
	</section>
{/if}

<style>
	.compact th,
	.compact td {
		padding-block: 10px;
	}
	.compact td:last-child {
		font-weight: 500;
	}
	.results {
		background: var(--mg-surface, #262626);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		padding: 12px 14px;
		overflow-x: auto;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	h3 {
		font-size: 16px;
		line-height: 22px;
		font-weight: 500;
		margin: 0;
	}
	button {
		display: flex;
		align-items: center;
		gap: 4px;
		background: none;
		border: 0;
		color: var(--mg-primary, #b59aff);
		font: inherit;
		font-size: 12px;
		cursor: pointer;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		margin-top: 6px;
	}
	th,
	td {
		white-space: nowrap;
		text-align: right;
		padding: 7px 6px;
	}
	th:first-child {
		text-align: left;
		padding-left: 0;
	}
	thead th {
		font-weight: 400;
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	tbody th {
		font-weight: 500;
	}
	tbody tr {
		border-top: 1px solid var(--mg-line-subtle, #424242);
	}
	a {
		color: inherit;
	}
	.win {
		color: #9acfaa;
	}
	.loss {
		color: #efa9a9;
	}
</style>
