<script lang="ts">
	import type { TeamSummary } from '#lib/data/model.ts';
	import TeamLogo from './TeamLogo.svelte';
	let { team, stacked = false }: { team: TeamSummary; stacked?: boolean } =
		$props();
</script>

<TeamLogo
	number={team.number}
	src={team.branding.logo}
	color={team.branding.color}
/>
{#if stacked}
	<span class="stacked"
		><strong>{team.displayNumber ?? team.number}</strong><small
			>{team.displayNumber ? 'Event alias · ' + team.number : team.name}</small
		></span
	>
{:else}
	<span class="name"
		>{team.displayNumber ?? team.number} - {team.displayNumber
			? 'Event alias · ' + team.number
			: team.name}</span
	>
{/if}

<style>
	.name {
		min-width: 0;
		font:
			500 15px/20px Roboto,
			sans-serif;
		overflow-wrap: anywhere;
	}
	.stacked {
		min-width: 0;
		display: grid;
	}
	.stacked strong {
		font:
			500 16px/22px Heebo,
			sans-serif;
	}
	.stacked small {
		font:
			400 10px/14px Heebo,
			sans-serif;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
