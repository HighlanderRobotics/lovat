<script lang="ts">
	import Glyph from '#lib/components/Glyph.svelte';
	import {
		columns,
		formatCell,
		MAX_COMPARE,
		type ComparisonRow,
	} from './model.ts';

	let {
		rows,
		visible,
		sort,
		ascending,
		selected,
		onsort,
		ontoggle,
		onteam,
	}: {
		rows: ComparisonRow[];
		visible: string[];
		sort: string;
		ascending: boolean;
		selected: number[];
		onsort: (id: string) => void;
		ontoggle: (team: number) => void;
		onteam: (team: number) => void;
	} = $props();
	const shown = $derived(
		columns.filter((column) => visible.includes(column.id)),
	);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Focusable scroll region for keyboard users.) -->
<div
	class="table-wrap"
	role="region"
	aria-label="Event metric table"
	tabindex="0"
>
	<table aria-label="Team metric comparison">
		<thead>
			<tr>
				<th scope="col">Compare</th>
				<th
					scope="col"
					aria-sort={sort === 'team'
						? ascending
							? 'ascending'
							: 'descending'
						: 'none'}
				>
					<button onclick={() => onsort('team')}
						>Team{#if sort === 'team'}
							<Glyph
								name={ascending ? 'arrow_up' : 'arrow_down'}
								size={14}
							/>{/if}</button
					>
				</th>
				{#each shown as column (column.id)}
					<th
						scope="col"
						title={column.kind === 'scouting'
							? 'Scout metric · completed qualifications · selected sources'
							: 'Official qualification results'}
						aria-sort={sort === column.id
							? ascending
								? 'ascending'
								: 'descending'
							: 'none'}
					>
						<button onclick={() => onsort(column.id)}
							>{column.label}{#if sort === column.id}
								<Glyph
									name={ascending ? 'arrow_up' : 'arrow_down'}
									size={14}
								/>{/if}</button
						>
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.team.number)}
				<tr
					class:chosen={selected.includes(row.team.number)}
					data-team={row.team.number}
				>
					<td>
						<button
							class="compare-toggle"
							type="button"
							aria-label={'Compare team ' + row.team.number}
							aria-pressed={selected.includes(row.team.number)}
							disabled={!selected.includes(row.team.number) &&
								selected.length >= MAX_COMPARE}
							onclick={() => ontoggle(row.team.number)}
							>{selected.includes(row.team.number) ? '✓' : '+'}</button
						>
					</td>
					<td class="team">
						<button
							class="team-link"
							onclick={() => onteam(row.team.number)}
							title={row.team.name}
						>
							<b>{row.team.number}</b>
							<span>{row.team.name}</span>
						</button>
					</td>
					{#each shown as column (column.id)}
						{@const cell = row.cells[column.id]}
						<td
							class:positive={(column.id === 'scoreChange' ||
								column.id.startsWith('change:')) &&
								(cell?.value ?? 0) > 0}
							class:negative={(column.id === 'scoreChange' ||
								column.id.startsWith('change:')) &&
								(cell?.value ?? 0) < 0}
							title={cell?.samples !== undefined
								? `${cell.samples} of ${cell.eligible} completed qualifications with a known value`
								: column.kind === 'scouting'
									? 'Load the selected scout metrics to view observations and sample counts'
									: column.label}
						>
							{formatCell(column.id, cell?.value)}
							{#if cell?.samples !== undefined}
								<small>{cell.samples}/{cell.eligible}</small>
							{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>
{#if !rows.length}<p role="status">No teams match the filter.</p>{/if}

<style>
	.table-wrap {
		overflow: auto;
		max-height: 52vh;
		border: 1px solid var(--mg-line-edge, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #292929);
	}
	table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		white-space: nowrap;
		padding: 7px 10px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		text-align: right;
	}
	th {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--mg-base, #1f1f1f);
	}
	td:nth-child(1),
	th:nth-child(1) {
		text-align: center;
	}
	td:nth-child(2),
	th:nth-child(2) {
		text-align: left;
	}
	button {
		color: inherit;
		background: none;
		cursor: pointer;
		border: 0;
		padding: 2px;
		font: inherit;
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		border-radius: 4px;
	}
	button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.team-link {
		display: flex;
		flex-direction: column;
		text-align: left;
		max-width: 180px;
	}
	.team-link span {
		overflow: hidden;
		max-width: 100%;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.compare-toggle {
		border: 1px solid var(--mg-line-edge, #555);
		border-radius: 5px;
		width: 28px;
		height: 28px;
	}
	.chosen {
		background: color-mix(
			in srgb,
			var(--mg-primary, #b59aff) 9%,
			var(--mg-surface, #292929)
		);
	}
	.chosen .compare-toggle {
		color: var(--mg-primary, #b59aff);
	}
	small {
		display: block;
		font-size: 10px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.positive {
		color: #9bdbb3;
	}
	.negative {
		color: #ed9b9b;
	}
</style>
