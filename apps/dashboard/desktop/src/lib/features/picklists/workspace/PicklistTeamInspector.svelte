<script lang="ts">
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { ComparisonRow } from '#lib/features/strategy/comparison/model.ts';
	import { formatCell } from '#lib/features/strategy/comparison/model.ts';
	import {
		normalizePicklistColumns,
		picklistMetricColumns,
	} from './metrics.ts';
	let {
		row,
		columnIds,
		onteam,
		onreports,
		onpit,
		onclose,
	}: {
		row: ComparisonRow | undefined;
		columnIds: readonly string[];
		onteam: (team: number) => void;
		onreports?: (team: number) => void;
		onpit?: (team: number) => void;
		onclose?: () => void;
	} = $props();
	const fields = $derived(
		normalizePicklistColumns(columnIds).map((id) =>
			picklistMetricColumns.find((c) => c.id === id)!,
		),
	);
</script>

<aside aria-label="Selected team details" class="inspector">
	{#if row}
		<header>
			<div>
				<strong>{row.team.number}</strong>
				<h3>{row.team.name}</h3>
			</div>
			{#if onclose}<Button variant="tertiary" onclick={onclose}>Close</Button
				>{/if}
		</header>
		<div class="links">
			<Button onclick={() => onteam(row!.team.number)}>Team lookup</Button>
			{#if onreports}<Button
					variant="secondary"
					onclick={() => onreports?.(row!.team.number)}>Reports</Button
				>{/if}
			{#if onpit}<Button
					variant="secondary"
					onclick={() => onpit?.(row!.team.number)}>Pit data</Button
				>{/if}
		</div>
		<dl>
			{#each fields as field (field.id)}
				{@const cell = row.cells[field.id]}
				<div>
					<dt>{field.label}</dt>
					<dd>
						{formatCell(field.id, cell?.value)}
						{#if cell?.samples !== undefined && cell.eligible !== undefined}<small
								>{cell.samples}/{cell.eligible} matches</small
							>{/if}
					</dd>
				</div>
			{/each}
		</dl>
		<h4>Recent qualifications</h4>
		{#each row.observations
			.slice(-5)
			.reverse() as observation (observation.stationKey)}
			<div class="match">
				<span>{observation.match}</span><span
					>{formatCell('score', observation.score)} – {formatCell(
						'score',
						observation.opponent,
					)}</span
				>
			</div>
		{:else}<p>No completed qualification matches available.</p>{/each}
		<small
			>Match scores are alliance totals. Scout statistics reflect authorized
			observations only. Missing values are unavailable, not zero.</small
		>
	{:else}
		<p>Select a team to inspect its metrics and recent matches.</p>
	{/if}
</aside>

<style>
	.inspector {
		min-width: 0;
		padding: 16px;
		border: 1px solid var(--border, #7774);
		border-radius: 12px;
		align-self: start;
	}
	header,
	.match {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	header strong {
		font-size: 1.6rem;
	}
	h3 {
		font-size: 1rem;
		margin: 2px 0 12px;
	}
	h4 {
		margin: 16px 0 4px;
	}
	.links {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}
	dl {
		margin: 12px 0;
	}
	dl > div,
	.match {
		border-bottom: 1px solid var(--border, #7774);
		padding: 8px 0;
	}
	dl > div {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 8px;
	}
	dt {
		overflow-wrap: anywhere;
	}
	dd {
		margin: 0;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	small {
		display: block;
		opacity: 0.75;
		font-size: 0.75rem;
		margin-top: 3px;
	}
</style>
