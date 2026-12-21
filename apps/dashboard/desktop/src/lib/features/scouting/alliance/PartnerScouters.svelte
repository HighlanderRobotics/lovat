<script lang="ts">
	import type { PartnerScouter } from './model.ts';
	let {
		people,
		reportingTeams = [],
	}: { people: PartnerScouter[]; reportingTeams?: number[] } = $props();
</script>

{#if people.length || reportingTeams.length}
	<ul aria-label="Partner team assignments" class="partners">
		{#each people as person (JSON.stringify([person.teamNumber, person.name]))}
			<li><span>{person.name}</span><small>#{person.teamNumber}</small></li>
		{/each}
	</ul>
	{#if reportingTeams.length}
		<span class="reports"
			>Report received: {reportingTeams
				.map((team) => '#' + team)
				.join(', ')}</span
		>
	{/if}
{/if}

<style>
	.partners {
		display: grid;
		padding: 0;
		margin: 3px 0;
		list-style: none;
		gap: 4px;
	}
	li {
		display: inline-flex;
		justify-self: start;
		align-items: baseline;
		gap: 4px;
		max-width: 100%;
		padding: 1px 5px;
		border: 1px dashed var(--mg-line-accent, #b59aff);
		border-radius: 5px;
		font-size: 12px;
		line-height: 16px;
		text-align: left;
	}
	span {
		overflow-wrap: anywhere;
		min-width: 0;
	}
	.reports {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	small {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
</style>
