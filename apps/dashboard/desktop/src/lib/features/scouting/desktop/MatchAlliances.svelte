<script lang="ts">
	import type { MatchCardForecast } from './matchForecast.ts';
	import type {
		ScheduledMatch,
		StationScouting,
		TeamSummary,
	} from '#lib/data/model.ts';
	import CoverageMarkers from '#lib/features/scouting/CoverageMarkers.svelte';
	import {
		bonusNames,
		matchScoreboard,
	} from '#lib/features/reports/matchScoreboard.ts';

	let {
		match,
		eventId,
		teams = [],
		selectedTeam,
		prediction,
		emphasizeWinner = true,
		onteam,
	}: {
		match: ScheduledMatch;
		eventId: string;
		teams?: readonly TeamSummary[];
		selectedTeam?: number;
		prediction?: MatchCardForecast;
		emphasizeWinner?: boolean;
		onteam: (team: number) => void;
	} = $props();

	const names = $derived(
		new Map(teams.map((team) => [team.number, team.name])),
	);
	const final = $derived(match.phase === 'completed');
	const official = $derived(
		final ? matchScoreboard(eventId, match) : undefined,
	);
	const score = $derived({
		blue: final ? (official?.blue.score ?? null) : (prediction?.blue ?? null),
		red: final ? (official?.red.score ?? null) : (prediction?.red ?? null),
	});
	const winner = $derived(
		!final ||
			score.blue == null ||
			score.red == null ||
			score.blue === score.red
			? null
			: score.blue > score.red
				? 'blue'
				: 'red',
	);
	const colors = ['blue', 'red'] as const;
	function coverage(station: StationScouting | undefined) {
		return station?.scouter
			? [{ name: station.scouter, isScouted: station.submitted }]
			: [];
	}
</script>

<div class="match-alliances" data-desktop-alliance-strip>
	{#each colors as color}
		{@const stations =
			color === 'blue' ? match.blueStations : match.redStations}
		{@const bonuses = final
			? official?.[color].bonuses
			: prediction?.bonuses?.[color]}
		<div
			class="alliance {color}"
			class:losing={emphasizeWinner && winner !== null && winner !== color}
			class:winning={emphasizeWinner && winner === color}
			aria-label={color === 'blue' ? 'Blue alliance' : 'Red alliance'}
		>
			<div class="desktop-team-roster">
				{#each match[color] as number, index (`${number}:${index}`)}
					{@const station = stations.find((item) => item.team === number)}
					{@const name = names.get(number)}
					<div class="team-slot">
						<span
							class="coverage"
							title={station?.submitted
								? 'Report submitted'
								: station?.scouter
									? 'Report pending'
									: 'No assigned scouter'}
						>
							<CoverageMarkers
								scouters={coverage(station)}
								blue={color === 'blue'}
							/>
							{#if station && station.externalReports > 0}<small
									aria-label={`${station.externalReports} external reports`}
									>+{station.externalReports}</small
								>{/if}
						</span>
						<button
							type="button"
							class:selected={number === selectedTeam}
							title={name}
							onclick={() => onteam(number)}
						>
							<strong>{number}</strong>
							{#if name}<span>{name}</span>{/if}
						</button>
					</div>
				{/each}
			</div>
			<div class="score-block">
				{#if bonuses?.length}
					<div
						class="bonuses"
						aria-label={`${color === 'blue' ? 'Blue' : 'Red'} ${final ? '' : 'projected '}ranking bonuses`}
					>
						{#each bonuses as earned, index (index)}
							{@const stateLabel = final
								? earned
									? 'earned'
									: 'not earned'
								: earned === null
									? 'not modeled'
									: earned
										? 'projected to earn'
										: 'not projected to earn'}
							<span
								class="bonus"
								class:earned
								class:unknown={earned === null}
								role="img"
								aria-label={`${bonusNames[index]}: ${stateLabel}`}
								title={`${bonusNames[index]}: ${stateLabel}`}
							>
								<img
									src={`/design-assets/match-schedule/rp-${color}-${earned ? 'earned' : 'empty'}.svg`}
									alt=""
									width="9"
									height="9"
								/>
							</span>
						{/each}
					</div>
				{/if}
				<div class="score" class:winning-score={winner === color}>
					<strong
						>{score[color] == null ? '—' : Math.round(score[color])}</strong
					>
					{#if !final && score[color] != null}
						<small class="prediction-label">Predicted</small>
					{/if}
				</div>
			</div>
		</div>
	{/each}
</div>

<style>
	.match-alliances {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
		min-width: 0;
	}
	.alliance {
		display: flex;
		align-items: center;
		min-width: 0;
		min-height: 50px;
		padding: 5px 10px;
		border-radius: 7px;
		gap: 8px;
		color: #f1f1f1;
		background: var(--alliance);
	}
	.alliance.blue {
		--alliance: #364077;
	}
	.alliance.red {
		--alliance: #793f3e;
		flex-direction: row-reverse;
		text-align: end;
	}
	.losing {
		background: color-mix(in srgb, var(--alliance) 84%, #131313);
	}
	.winning {
		background: color-mix(in srgb, var(--alliance) 96%, white);
	}
	.desktop-team-roster {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		flex: 1;
		gap: 6px;
		min-width: 0;
		align-items: center;
	}
	.team-slot {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 3px;
	}
	.red .team-slot {
		flex-direction: row-reverse;
	}
	.coverage {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		gap: 1px;
		flex-shrink: 0;
	}
	.coverage :global(.markers) {
		flex-direction: column;
	}
	.coverage small {
		font-size: 9px;
		line-height: 10px;
	}
	.team-slot button {
		display: grid;
		min-width: 0;
		padding: 0;
		background: none;
		color: inherit;
		text-align: inherit;
	}
	.team-slot strong {
		font:
			500 var(--match-team-number-size, 18px)/20px Heebo,
			sans-serif;
	}
	.team-slot button span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font:
			400 var(--match-team-name-size, 12px)/14px Roboto,
			sans-serif;
	}
	.team-slot button.selected strong {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.team-slot button:hover {
		color: white;
	}
	.score-block {
		align-self: center;
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 6px;
		padding-inline-start: 7px;
		border-inline-start: 1px solid #ffffff36;
	}
	.red .score-block {
		flex-direction: row-reverse;
		padding-inline: 0 7px;
		border-inline: 0 solid #ffffff36;
		border-inline-end-width: 1px;
	}
	.score {
		display: grid;
		min-width: 40px;
		text-align: end;
	}
	.red .score {
		text-align: start;
	}
	.score strong {
		font:
			500 var(--match-score-size, 24px)/25px Heebo,
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	.score small {
		color: inherit;
		font:
			400 10px/12px Roboto,
			sans-serif;
	}
	.prediction-label {
		white-space: nowrap;
	}
	.winning-score strong {
		font-weight: 700;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.bonuses {
		display: grid;
		gap: 2px;
		flex: none;
	}
	.bonus,
	.bonus img {
		display: block;
	}
	.bonus.unknown {
		position: relative;
	}
	.bonus.unknown::after {
		content: '';
		position: absolute;
		inset: 4px 3px;
		background: currentColor;
	}
</style>
