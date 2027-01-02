<script lang="ts">
	import SegmentedChoice from '#lib/shared/components/SegmentedChoice.svelte';
	import { formResponseInEvent } from '@lovat/forms';
	import CoverageLegend from '#lib/features/scouting/CoverageLegend.svelte';
	import CoverageMarkers from '#lib/features/scouting/CoverageMarkers.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	import type { FormDefinition } from './domain.ts';
	let {
		form,
		matches,
		loading,
		desktop = false,
	}: {
		form: FormDefinition;
		matches: ScheduledMatch[];
		loading: boolean;
		desktop?: boolean;
	} = $props();
	type Filter = 'All' | 'Missing Submission' | 'Unassigned';
	let filter = $state<Filter>('All');
	const filters: Filter[] = ['All', 'Missing Submission', 'Unassigned'];
	const stations = $derived(
		form.target === 'alliance'
			? desktop
				? ['blue', 'red']
				: ['red', 'blue']
			: desktop
				? ['B1', 'B2', 'B3', 'R1', 'R2', 'R3']
				: ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'],
	);
	const shifts = $derived(
		form.shifts
			.map((shift) => ({
				shift,
				matches: matches.filter(
					(match) =>
						match.level === shift.level &&
						match.number >= shift.start &&
						match.number <= shift.end,
				),
			}))
			.filter((group) => group.matches.length),
	);
	const coverage = $derived.by(() => {
		const assigned = new Set<string>();
		const submitted = new Set<string>();
		const assignedTeams = new Set<number>();
		const submittedTeams = new Set<number>();
		let totalSlots = 0;
		let assignedSlots = 0;
		let submittedSlots = 0;
		for (const match of matches) {
			const shift = shifts.find((group) =>
				group.matches.includes(match),
			)?.shift;
			for (const station of stations) {
				const teams =
					form.target === 'alliance'
						? station === 'red'
							? match.red
							: match.blue
						: [
								(station.startsWith('R') ? match.red : match.blue)[
									Number(station[1]) - 1
								],
							].filter((team) => team !== undefined);
				if (!teams.length) continue;
				totalSlots++;
				const entries = scouters(match, station, shift?.slots[station] ?? []);
				if (entries.length) {
					assigned.add(match.key);
					teams.forEach((team) => assignedTeams.add(team));
					assignedSlots++;
				}
				if (entries.some((entry) => entry.isScouted)) {
					submitted.add(match.key);
					teams.forEach((team) => submittedTeams.add(team));
					submittedSlots++;
				}
			}
		}
		return [
			{
				label: 'matches',
				assigned: assigned.size,
				submitted: submitted.size,
				total: matches.length,
			},
			{
				label: 'teams',
				assigned: assignedTeams.size,
				submitted: submittedTeams.size,
				total: new Set(
					matches.flatMap((match) => [...match.red, ...match.blue]),
				).size,
			},
			{
				label: 'coverage',
				assigned: assignedSlots,
				submitted: submittedSlots,
				total: totalSlots,
			},
		];
	});
	function visible(
		match: ScheduledMatch,
		shift: FormDefinition['shifts'][number],
	) {
		if (filter === 'All') return true;
		return stations.some((station) => {
			const people = scouters(match, station, shift.slots[station] ?? []);
			return filter === 'Unassigned'
				? people.length === 0
				: people.some((person) => !person.isScouted);
		});
	}
	const percentage = (count: number, total: number) =>
		total ? (count / total) * 100 : 0;

	function scouters(
		match: ScheduledMatch,
		station: string,
		assigned: string[],
	) {
		const team =
			form.target === 'alliance'
				? null
				: (station.startsWith('R') ? match.red : match.blue)[
						Number(station[1]) - 1
					];
		return assigned.map((name) => ({
			name,
			isScouted: form.responses.some(
				(response) =>
					!response.voided &&
					response.match === match.key &&
					formResponseInEvent(
						response,
						match.key.replace(/_(?:qm|em)\d+$/, ''),
					) &&
					response.scouter === name &&
					(form.target === 'alliance'
						? response.alliance === station
						: response.team === team),
			),
		}));
	}
</script>

{#if loading}
	<div
		class="skeleton"
		role="status"
		aria-label="Loading form assignments"
		style="height: 90px"
	></div>
{:else if shifts.length}
	<details open class:desktop-coverage={desktop}>
		<summary>Coverage</summary>
		{#each coverage as row (row.label)}
			<div class="coverage-summary">
				<div class="tracks">
					<span
						><i style:width={percentage(row.submitted, row.total) + '%'}
						></i></span
					>
					<span
						><i style:width={percentage(row.assigned, row.total) + '%'}
						></i></span
					>
				</div>
				<div>
					<small
						>{row.label === 'coverage'
							? Math.round(percentage(row.submitted, row.total)) + '%'
							: row.submitted + '/' + row.total}
						{row.label} scouted</small
					>
					<small
						>{row.label === 'coverage'
							? Math.round(percentage(row.assigned, row.total)) + '%'
							: row.assigned + '/' + row.total}
						{row.label} assigned</small
					>
				</div>
			</div>
		{/each}
	</details>
	<details open class:desktop-coverage={desktop}>
		<summary>Schedule</summary>
		{#if desktop}
			<div class="schedule-filters">
				<SegmentedChoice
					label="Schedule filter"
					items={filters.map((value) => ({ value, label: value }))}
					bind:value={
						() => filter,
						(value) =>
							(filter = filters.find((choice) => choice === value) ?? 'All')
					}
				/>
			</div>
		{:else}
			<div class="schedule-filters" aria-label="Schedule filter">
				{#each filters as option (option)}
					<button
						aria-pressed={filter === option}
						onclick={() => (filter = option)}>{option}</button
					>
				{/each}
			</div>
		{/if}
		{#each shifts.filter( (group) => group.matches.some( (match) => visible(match, group.shift) ) ) as group (group.shift.id)}
			<div class="matrix">
				<div class="heading">
					<h3>{group.shift.name || 'Shift'}</h3>
					<CoverageLegend />
				</div>
				<table aria-label={group.shift.name || 'Shift'}>
					<thead
						><tr
							><th>Match</th>{#each stations as station (station)}<th
									>{station === 'red'
										? 'Red'
										: station === 'blue'
											? 'Blue'
											: station}</th
								>{/each}</tr
						></thead
					>
					<tbody
						>{#each group.matches.filter( (match) => visible(match, group.shift) ) as match (match.key)}
							<tr
								><th>{match.label}</th>{#each stations as station (station)}
									{@const people = scouters(
										match,
										station,
										group.shift.slots[station] ?? [],
									)}
									{@const blue = station === 'blue' || station.startsWith('B')}
									<td
										class:red={!blue &&
											people.length &&
											people.every((person) => person.isScouted)}
										class:blue={blue &&
											people.length &&
											people.every((person) => person.isScouted)}
									>
										<CoverageMarkers scouters={people} {blue} />
									</td>
								{/each}</tr
							>
						{/each}</tbody
					>
				</table>
			</div>
		{:else}<EmptyState title="No matching assignments" />{/each}
	</details>
{:else}
	<EmptyState title="No assignments yet" />
{/if}

<style>
	.desktop-coverage {
		margin-bottom: 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: var(--mg-radius-card, 12px);
		background: var(--mg-surface, #262626);
		padding: 0 14px 8px;
	}
	.desktop-coverage > summary {
		padding-inline: 0;
	}
	.desktop-coverage .coverage-summary {
		display: inline-flex;
		vertical-align: top;
		width: calc(100% / 3 - 8px);
		margin-inline-end: 8px;
	}
	.desktop-coverage .matrix {
		width: 100%;
	}
	.desktop-coverage table {
		width: 100%;
	}
	summary {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 12px;
		font:
			500 15px/22px Roboto,
			sans-serif;
		cursor: pointer;
	}
	summary::after {
		content: '';
		width: 8px;
		height: 8px;
		border: solid #b8b8b8;
		border-width: 0 1px 1px 0;
		transform: rotate(-45deg);
	}
	details[open] summary::after {
		transform: translateY(-2px) rotate(45deg);
	}
	.coverage-summary {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 10px;
		padding: 12px 15px;
		border: 1px solid #424242;
		border-radius: 12px;
		background: #292929;
	}
	.coverage-summary small {
		display: block;
		white-space: nowrap;
	}
	.tracks {
		display: grid;
		gap: 14px;
		flex: 1;
	}
	.tracks span {
		height: 4px;
		background: #424242;
		border-radius: 2px;
		overflow: hidden;
	}
	.tracks i {
		height: 100%;
		display: block;
		border-radius: 2px;
		background: #b59aff;
	}
	.tracks span + span i {
		background: #b8b8b8;
	}
	.schedule-filters {
		display: flex;
		gap: 8px;
		padding: 4px 0 8px;
	}
	.schedule-filters button {
		color: #e0e0e0;
		background: #333;
		border: 1px solid #424242;
		padding: 8px;
		min-height: 36px;
		border-radius: 8px;
		font-size: 13px;
	}
	.schedule-filters [aria-pressed='true'] {
		background: #4b3d6d;
		border-color: #64528c;
	}
	.matrix {
		margin-block: 10px;
		padding: 7px 7px 14px;
		border: 1px solid #404040;
		border-radius: 7px;
		background: #292929;
	}
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 4px;
		padding-inline: 9px;
	}
	.heading h3 {
		margin: 0;
		font:
			500 14px/24px Heebo,
			sans-serif;
	}
	.heading :global(.legend-trigger) {
		width: 18px;
		height: 18px;
		min-width: 18px;
		min-height: 18px;
		padding: 0;
		background: transparent;
	}
	table {
		width: calc(100% - 20px);
		margin-inline: 10px;
		table-layout: fixed;
		border-collapse: separate;
		border-spacing: 0;
		text-align: center;
	}
	thead {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	th {
		width: 41px;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	td {
		height: 21px;
		padding: 0;
		border-right: 1px solid #d9d9d9;
		border-bottom: 1px solid #d9d9d9;
		overflow: hidden;
	}
	td:first-of-type {
		border-left: 1px solid #d9d9d9;
	}
	tbody tr:first-child td {
		border-top: 1px solid #d9d9d9;
	}
	tbody tr:first-child td:first-of-type {
		border-top-left-radius: 7px;
	}
	tbody tr:first-child td:last-child {
		border-top-right-radius: 7px;
	}
	tbody tr:last-child td:first-of-type {
		border-bottom-left-radius: 7px;
	}
	tbody tr:last-child td:last-child {
		border-bottom-right-radius: 7px;
	}
	td.red {
		background: #793f3e;
	}
	td.blue {
		background: #364077;
	}
</style>
