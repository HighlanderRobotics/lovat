<script lang="ts">
	import type { Report } from '../model';
	import { SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import SegmentedChoice from '#lib/shared/components/SegmentedChoice.svelte';
	import Glyph from '#lib/components/Icon.svelte';
	let { reports, event }: { reports: readonly Report[]; event: string } =
		$props();
	let search = $state('');
	let filter = $state('All');
	function result(report: Report) {
		const a = report.metrics?.scoreFor,
			b = report.metrics?.scoreAgainst;
		return a == null || b == null
			? 'Unknown'
			: a > b
				? 'Win'
				: a < b
					? 'Loss'
					: 'Tie';
	}
	const visible = $derived(
		reports.filter((row) => {
			const q = search.trim().toLowerCase();
			return (
				(filter === 'All' || result(row) === filter) &&
				(!q ||
					[
						row.match ?? '',
						row.match?.replace('Qualification ', 'Q') ?? '',
						...(row.officialMatch?.teams ?? []).map(String),
						...(row.officialMatch?.opponents ?? []).map(String),
					].some((value) => value.toLowerCase().includes(q)))
			);
		}),
	);
</script>

<section aria-label="Historical team match results" class="historical">
	<div class="heading">
		<div>
			<h3>{event}</h3>
			<p>{visible.length} of {reports.length} qualification matches</p>
		</div>
		<div class="filters">
			<SearchField
				label="Search historical matches"
				placeholder="Search match or team"
				bind:value={search}
			/><SegmentedChoice
				label="Historical match result"
				items={['All', 'Win', 'Loss', 'Tie'].map((value) => ({
					value,
					label: value,
				}))}
				bind:value={filter}
			/>
		</div>
	</div>
	<div class="match-grid">
		{#each visible as report (report.id)}
			<a
				class="match-card"
				data-match-result
				href={report.officialMatch?.url}
				target="_blank"
				rel="noreferrer"
			>
				<header>
					<strong>{report.match}</strong><span
						class:win={result(report) === 'Win'}
						class:loss={result(report) === 'Loss'}>{result(report)}</span
					><Glyph name="chevron_right" size={18} />
				</header>
				{#each ['Blue', 'Red'] as color}
					{@const own =
						report.officialMatch?.color.toLowerCase() === color.toLowerCase()}
					<div
						class="alliance"
						class:red={color === 'Red'}
						aria-label={color + ' alliance'}
					>
						<div class="teams">
							{#each (own ? report.officialMatch?.teams : report.officialMatch?.opponents) ?? [] as team}<span
									class:own={team === report.team}>{team}</span
								>{/each}
						</div>
						<strong
							>{(own
								? report.metrics?.scoreFor
								: report.metrics?.scoreAgainst) ?? '—'}</strong
						>
					</div>
				{/each}
			</a>
		{:else}<p class="empty">No matching matches.</p>{/each}
	</div>
</section>

<style>
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		margin: 0 0 12px;
	}
	h3 {
		font:
			500 18px/24px Roboto,
			sans-serif;
		margin: 0;
	}
	p {
		margin: 3px 0;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		font-size: 12px;
	}
	.filters {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.match-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(310px, 100%), 1fr));
		gap: 12px;
		align-items: start;
	}
	.match-card {
		display: grid;
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #262626);
		border-radius: 8px;
		overflow: hidden;
		color: inherit;
		text-decoration: none;
		font-variant-numeric: tabular-nums;
	}
	.match-card:hover {
		border-color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
	header {
		display: flex;
		gap: 8px;
		align-items: center;
		padding: 10px 12px;
		font-size: 13px;
	}
	header strong {
		flex: 1;
		font-weight: 500;
	}
	header span {
		font-size: 12px;
	}
	.alliance {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 56px;
		align-items: center;
		background: #364077;
		padding: 0 10px;
		gap: 6px;
		min-height: 42px;
	}
	.alliance.red {
		background: #793f3e;
	}
	.teams {
		display: flex;
		gap: 4px;
		align-items: center;
	}
	.teams span {
		display: grid;
		place-items: center;
		min-width: 45px;
		padding: 5px 7px;
		border-radius: 4px;
		font-size: 14px;
	}
	.teams .own {
		outline: 1px solid currentColor;
		outline-offset: -1px;
		font-weight: 500;
	}
	.alliance strong {
		font:
			500 19px/25px Roboto,
			sans-serif;
		text-align: right;
	}
	.win {
		color: #9acfaa;
	}
	.loss {
		color: #efa9a9;
	}
	.empty {
		padding: 14px 0;
	}
</style>
