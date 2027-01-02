<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import type { Snippet } from 'svelte';
	import { IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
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
		actions,
		notes,
	}: {
		row: ComparisonRow | undefined;
		columnIds: readonly string[];
		onteam: (team: number) => void;
		onreports?: (team: number) => void;
		onpit?: (team: number) => void;
		onclose?: () => void;
		actions?: Snippet;
		notes?: Snippet;
	} = $props();
	const fields = $derived(
		normalizePicklistColumns(columnIds).map((id) =>
			picklistMetricColumns.find((c) => c.id === id)!,
		),
	);
</script>

<aside aria-label="Selected team details" class="inspector">
	{#if row}
		{@const available = fields.filter(
			(field) => row?.cells[field.id]?.value != null,
		)}
		{@const unavailable = fields.filter(
			(field) => row?.cells[field.id]?.value == null,
		)}
		<header>
			<TeamLogo
				number={row.team.number}
				src={row.team.branding.logo}
				color={row.team.branding.color ?? 'transparent'}
				size={52}
				imageSize={46}
			/>
			<div class="identity">
				<strong>{row.team.displayNumber || row.team.number}</strong>
				<h3>{row.team.name}</h3>
			</div>
			{#if onclose}<IconButton
					variant="tertiary"
					label="Close team details"
					onclick={onclose}
					>{#snippet icon()}<Icon
							name="close"
							size={24}
						/>{/snippet}</IconButton
				>{/if}
		</header>
		{#if actions}{@render actions()}{/if}
		<div class="links">
			<button onclick={() => onteam(row!.team.number)}>Team lookup</button>
			{#if onreports}<button onclick={() => onreports?.(row!.team.number)}
					>Reports</button
				>{/if}
			{#if onpit}<button onclick={() => onpit?.(row!.team.number)}
					>Pit data</button
				>{/if}
		</div>
		{#if notes}{@render notes()}{/if}
		<h4>Event metrics</h4>
		{#if available.length}
			<dl>
				{#each available as field (field.id)}
					{@const cell = row.cells[field.id]}
					<div>
						<dt>
							{field.id === 'rank'
								? 'Event rank'
								: field.id === 'scout:reportCoverage'
									? 'Coverage'
									: field.label}
						</dt>
						<dd>
							{formatCell(field.id, cell?.value)}
							{#if cell?.samples !== undefined && cell.eligible !== undefined}<small
									>{cell.samples}/{cell.eligible} matches</small
								>{/if}
						</dd>
					</div>
				{/each}
			</dl>
		{/if}
		{#if unavailable.length}<p class="unavailable">
				Unavailable: {unavailable
					.map((field) =>
						field.id === 'scout:reportCoverage' ? 'Coverage' : field.label,
					)
					.join(', ')}.
			</p>{/if}
		<h4>Recent qualifications</h4>
		{#if row.observations.some((observation) => observation.score != null || observation.opponent != null)}
			{#each row.observations
				.slice(-5)
				.reverse() as observation (observation.stationKey)}
				<div class="match">
					<span>{observation.match}</span>
					<span
						>{#if observation.score == null && observation.opponent == null}Score
							unavailable{:else}{formatCell('score', observation.score)} – {formatCell(
								'score',
								observation.opponent,
							)}{/if}</span
					>
				</div>
			{/each}
			<small>Alliance totals, not individual robot scores.</small>
		{:else if row.observations.length}
			<div class="match-summary">
				<span
					>{row.observations
						.slice(-5)
						.reverse()
						.map((observation) => observation.match)
						.join(' · ')}</span
				>
				<small>Scores unavailable.</small>
			</div>
		{:else}<p class="unavailable">
				No completed qualification matches available.
			</p>{/if}
	{:else}
		<p>Select a team to inspect its metrics and recent matches.</p>
	{/if}
</aside>

<style>
	.inspector {
		min-width: 0;
		padding: 4px 0 14px;
		border: 0;
	}
	header,
	.match {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	header {
		align-items: center;
		justify-content: flex-start;
		gap: 12px;
	}
	.identity {
		flex: 1;
		min-width: 0;
	}
	header strong {
		font-size: 28px;
		font-weight: 600;
		line-height: 34px;
	}
	h3 {
		font-size: 14px;
		font-weight: 400;
		color: var(--mg-fg-secondary, #b1b1b1);
		margin: 3px 0 8px;
	}
	h4 {
		font-size: 15px;
		font-weight: 500;
		margin: 18px 0 10px;
	}
	.links {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		padding: 10px 0 16px;
	}
	.links button {
		font: inherit;
		font-size: 13px;
		color: var(--mg-fg-primary, #e6e6e6);
		background: var(--mg-control, #343434);
		border: 0;
		border-radius: 7px;
		cursor: pointer;
		flex: 1;
		white-space: nowrap;
		min-height: 36px;
		padding: 6px 8px;
	}
	.links button:hover {
		background: var(--mg-control-selected, #414141);
	}
	dl {
		margin: 0 0 14px;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(86px, 1fr));
		gap: 8px;
	}
	dl > div {
		border-radius: 8px;
		min-height: 66px;
		padding: 10px 12px;
		background: var(--mg-surface, #292929);
	}
	dt {
		font-size: 12px;
		color: var(--mg-fg-secondary, #aaa);
		overflow-wrap: anywhere;
		line-height: 16px;
	}
	dd {
		margin: 4px 0 0;
		font-size: 19px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		line-height: 24px;
	}
	.match {
		border-bottom: 1px solid
			color-mix(in srgb, var(--mg-line-subtle, #424242) 65%, transparent);
		padding: 10px 0;
		font-size: 13px;
	}
	.match span:last-child {
		color: var(--mg-fg-secondary, #aaa);
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.unavailable,
	.match-summary {
		font-size: 12px;
		color: var(--mg-fg-secondary, #aaa);
		margin: 6px 0;
		line-height: 18px;
	}
	small {
		display: block;
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
		margin-top: 6px;
	}
</style>
