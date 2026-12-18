<script lang="ts">
	import { SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { demoAlliancePicks, demoRankings } from './live-draft.ts';

	let query = $state('');
	const shown = $derived(
		demoRankings.filter((row) =>
			[row.team, row.name].some((field) =>
				String(field).toLowerCase().includes(query.trim().toLowerCase()),
			),
		),
	);
</script>

<section class="draft" aria-label="Sample live draft">
	<div class="toolbar">
		<p><span class="badge">SAMPLE</span> Round 1 · Pick 3 of 8</p>
		<div class="search">
			<SearchField
				label="Search draft teams"
				placeholder="Search teams"
				bind:value={query}
			/>
		</div>
	</div>
	<div class="split">
		<section class="surface ranking" aria-label="Sample draft rankings">
			{#if shown.length}
				<table>
					<thead
						><tr
							><th scope="col">Rank</th><th scope="col">Team</th><th scope="col"
								>Score</th
							><th scope="col">Auto</th><th scope="col">Teleop</th><th
								scope="col">Climb</th
							><th scope="col">Reports</th><th scope="col">Draft status</th></tr
						></thead
					>
					<tbody
						>{#each shown as row (row.team)}
							<tr>
								<td>{row.rank}</td>
								<td
									class:unavailable={row.status.startsWith('Picked') ||
										row.status === 'Crossed off'}
									><strong>{row.team}</strong> {row.name}</td
								>
								<td class="score">{row.score}</td><td>{row.auto}</td><td
									>{row.teleop}</td
								><td>{row.climb}%</td><td>{row.reports}</td>
								<td
									><span
										class:picked={row.status.startsWith('Picked')}
										class:crossed={row.status === 'Crossed off'}
										>{row.status}</span
									></td
								>
							</tr>
						{/each}</tbody
					>
				</table>
			{:else}<EmptyState title="No matching teams" />{/if}
		</section>
		<aside>
			<section class="surface status" aria-label="On the clock">
				<h2><span class="badge">ON THE CLOCK</span> Alliance 3</h2>
				<p>Captain · 5940 BREAD</p>
			</section>
			<section class="surface alliance-picks" aria-label="Alliance picks">
				<h2>Alliance picks</h2>
				<table>
					<thead
						><tr
							><th scope="col">Alliance</th><th scope="col">Captain</th><th
								scope="col">Pick 1</th
							><th scope="col">Pick 2</th></tr
						></thead
					>
					<tbody
						>{#each demoAlliancePicks as row (row.alliance)}
							<tr class:active={row.alliance === 3}
								><td>A{row.alliance}</td><td>{row.captain}</td><td
									>{row.pick ?? (row.alliance === 3 ? 'On clock' : '—')}</td
								><td>—</td></tr
							>
						{/each}</tbody
					>
				</table>
			</section>
		</aside>
	</div>
</section>

<style>
	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin: 0 0 18px;
	}
	.toolbar p,
	.status p {
		margin: 0;
	}
	.search {
		width: min(300px, 50%);
	}
	.badge {
		padding: 3px 6px;
		border-radius: 4px;
		background: #453250;
		color: #e7d9ef;
		font-size: 11px;
		letter-spacing: 0.025em;
		white-space: nowrap;
	}
	.split {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(195px, 1fr);
		align-items: start;
		gap: 20px;
	}
	.surface {
		overflow: auto;
		border-radius: 11px;
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #252525);
	}
	.ranking {
		max-height: calc(100dvh - 215px);
	}
	.ranking table {
		min-width: 580px;
	}
	aside {
		min-width: 0;
		display: grid;
		gap: 12px;
	}
	.status {
		padding: 14px;
	}
	.status h2,
	.alliance-picks h2 {
		margin: 0 0 8px;
		font:
			500 16px/24px Roboto,
			sans-serif;
	}
	.alliance-picks h2 {
		margin: 0;
		padding: 8px 14px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: start;
		font:
			400 12px/18px Roboto,
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	th {
		position: sticky;
		top: 0;
		z-index: 1;
		text-align: start;
		background: #2d2b33;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-weight: 400;
	}
	th,
	td {
		padding: 8px;
		border-bottom: 1px solid var(--mg-line-subtle, #373737);
		white-space: nowrap;
	}
	tbody tr:nth-child(even) {
		background: #27262b;
	}
	tbody tr:last-child td {
		border: 0;
	}
	tbody tr.active {
		background: #382c46;
	}
	.score {
		font-weight: 600;
		color: #ded4ee;
	}
	.unavailable {
		text-decoration: line-through;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.picked,
	.crossed {
		padding: 3px 6px;
		border-radius: 4px;
	}
	.picked {
		background: #33453d;
		color: #d1eee0;
	}
	.crossed {
		background: #493541;
		color: #f0c7d8;
	}
</style>
