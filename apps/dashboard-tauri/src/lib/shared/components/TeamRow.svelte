<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TeamStanding, TeamSummary } from '#lib/data/model.ts';
	import TeamIdentity from '#lib/shared/components/TeamIdentity.svelte';
	let {
		team,
		standing,
		value,
		summary,
	}: {
		team: TeamSummary;
		standing?: TeamStanding;
		value?: Snippet;
		summary?: string;
	} = $props();
	const shown = (number: number | null) =>
		number === null ? '—' : String(number);
</script>

<span class="team-row-content">
	<span class="identity"
		><TeamIdentity {team} />{#if standing}<small
				>{summary ??
					`${shown(standing.rankingPoints)} RP / ${shown(standing.played)} QM`}</small
			>{/if}</span
	>
	{#if value}<span class="value">{@render value()}</span
		>{:else if standing}<span class="value">{shown(standing.rank)}</span>{/if}
</span>

<style>
	.team-row-content {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		min-height: 40px;
	}
	.identity {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template-columns: 38px 1fr;
		gap: 0 12px;
		align-items: center;
	}
	.identity :global(.logo) {
		grid-row: span 2;
	}
	small {
		display: block;
		grid-column: 2;
		font:
			400 12px/18px Roboto,
			sans-serif;
		color: var(--mg-on-surface-variant, #aaa);
	}
	.value {
		flex-shrink: 0;
		text-align: end;
		font:
			500 18px/24px Roboto,
			sans-serif;
	}
</style>
