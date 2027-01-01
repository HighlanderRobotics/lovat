<script lang="ts">
	import type { MatchPrediction } from '#lib/api/endpoints.ts';
	import { formatAnalysisValue } from '../analysis.ts';

	let {
		prediction,
		names,
		mock,
		onlookup,
	}: {
		prediction: MatchPrediction;
		names: ReadonlyMap<number, string>;
		mock: boolean;
		onlookup: (team: number) => void;
	} = $props();
	const lines = $derived([
		{
			label: 'Total points',
			red: prediction.redAlliance.totalPoints,
			blue: prediction.blueAlliance.totalPoints,
		},
		{
			label: 'Fuel output',
			red: prediction.redAlliance.totalFuelOutputted,
			blue: prediction.blueAlliance.totalFuelOutputted,
		},
		{
			label: 'Ball throughput',
			red: prediction.redAlliance.totalBallThroughput,
			blue: prediction.blueAlliance.totalBallThroughput,
		},
	]);
</script>

<section class="comparison" aria-label="Hypothetical alliance comparison">
	<header>
		<h2>Alliance comparison</h2>
		<small
			>{mock
				? 'Sample model'
				: 'Current Lovat model · selected scouting sources'}</small
		>
	</header>
	<table aria-label="Alliance estimates">
		<thead
			><tr
				><th class="red" scope="col">Red</th><th scope="col">Metric</th><th
					class="blue"
					scope="col">Blue</th
				></tr
			></thead
		>
		<tbody
			>{#each lines as line (line.label)}
				<tr
					><td>{formatAnalysisValue(line.red)}</td><th scope="row"
						>{line.label}</th
					><td>{formatAnalysisValue(line.blue)}</td></tr
				>
			{/each}</tbody
		>
	</table>
	<div class="side-by-side">
		{#each [{ color: 'red', teams: prediction.redAlliance.teams }, { color: 'blue', teams: prediction.blueAlliance.teams }] as side}
			<section aria-label={side.color + ' team estimates'}>
				<h3 class:red={side.color === 'red'} class:blue={side.color === 'blue'}>
					{side.color === 'red' ? 'Red' : 'Blue'} contributions
				</h3>
				<div class="scroll">
					<table aria-label={side.color + ' contribution metrics'}>
						<thead
							><tr
								><th scope="col">Team</th><th scope="col">Avg. points</th><th
									scope="col">Fuel</th
								><th scope="col">Defense (s)</th></tr
							></thead
						>
						<tbody
							>{#each side.teams as team (team.team)}
								<tr
									><td
										><button onclick={() => onlookup(team.team)}
											><strong>{team.team}</strong><small
												>{names.get(team.team) ?? ''}</small
											></button
										></td
									><td>{formatAnalysisValue(team.averagePoints)}</td><td
										>{formatAnalysisValue(team.fuelScored)}</td
									><td>{formatAnalysisValue(team.defenseSeconds)}</td></tr
								>
							{:else}<tr
									><td colspan="4">No individual metrics returned.</td></tr
								>{/each}</tbody
						>
					</table>
				</div>
			</section>
		{/each}
	</div>
	<p>
		Estimates reflect the model and available reports, not confirmed scores.
		Missing metrics are shown as unavailable.
	</p>
</section>

<style>
	.comparison {
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #252525);
		padding: 14px;
		border-radius: 12px;
		display: grid;
		gap: 12px;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 5px;
	}
	h2 {
		margin: 0;
		font-size: 16px;
	}
	h3 {
		margin: 0 0 8px;
		font-size: 14px;
	}
	small,
	p {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
	}
	p {
		margin: 0;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 8px;
		text-align: center;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	th {
		font-weight: 500;
		color: var(--mg-fg-secondary, #aaa);
	}
	td {
		font-weight: 600;
	}
	.red {
		color: #f49c91;
	}
	.blue {
		color: #9fb6ff;
	}
	.side-by-side {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}
	.side-by-side section {
		min-width: 0;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		padding: 10px;
	}
	.scroll {
		overflow: auto;
	}
	.side-by-side td:first-child,
	.side-by-side th:first-child {
		text-align: left;
	}
	button {
		border: 0;
		background: none;
		color: inherit;
		cursor: pointer;
		text-align: left;
		font: inherit;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	button:hover strong {
		text-decoration: underline;
	}
	button small {
		max-width: 140px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (max-width: 1000px) {
		.side-by-side {
			grid-template-columns: 1fr;
		}
	}
</style>
