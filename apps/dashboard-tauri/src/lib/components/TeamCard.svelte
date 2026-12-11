<script lang="ts">
	import type { TeamRanking } from '#lib/api/endpoints.ts';
	import { teamGradientColor, teamPrimaryColor } from '#lib/teamColors.ts';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';

	let { ranking }: { ranking: TeamRanking } = $props();

	const teamNumber = $derived(String(ranking.number));
	const rank = $derived((ranking.rank ?? 0) > 0 ? String(ranking.rank) : '—');
	const score = $derived(
		ranking.rankingPoints == null
			? 'RP unavailable'
			: `${ranking.rankingPoints} RP${ranking.matchesPlayed == null ? '' : ` / ${ranking.matchesPlayed} QM`}`,
	);

	let primary = $state<string | null>(null);

	$effect(() => {
		primary = null;
		let cancelled = false;
		void teamPrimaryColor(teamNumber).then((c) => {
			if (!cancelled) primary = c;
		});
		return () => (cancelled = true);
	});
</script>

<a
	class="team-card"
	href="/team_lookup?team={teamNumber}"
	style:background={primary
		? `linear-gradient(90deg, color-mix(in srgb, ${teamGradientColor(primary)} 45%, #292929), #292929)`
		: undefined}
>
	<TeamLogo
		number={ranking.number}
		src={`https://avatars.frc.sh/teams/${encodeURIComponent(teamNumber)}.png`}
		color={primary ?? undefined}
		imageSize={24}
	/>
	<div class="info">
		<div class="number">{teamNumber}</div>
		<div class="score">{score}</div>
	</div>
	<div class="rank">{rank}</div>
</a>

<style>
	.team-card {
		display: flex;
		align-items: center;
		gap: 7px;
		height: 53px;
		padding: 6px;
		border-radius: 7px;
		border: 1px solid #404040;
		background: #292929;
		color: #e0e0e0;
		text-decoration: none;
		overflow: hidden;
	}
	.info {
		flex: 1;
		min-width: 0;
	}
	.number {
		font-size: 16px;
		font-weight: 500;
		line-height: 18px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.score {
		font-size: 10px;
		line-height: 1.5;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.rank {
		width: 39px;
		text-align: center;
		font-size: 24px;
		font-weight: 500;
		line-height: 32px;
		flex-shrink: 0;
	}
</style>
