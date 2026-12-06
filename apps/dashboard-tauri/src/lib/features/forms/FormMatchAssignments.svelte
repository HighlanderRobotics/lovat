<script lang="ts">
	import CoverageLegend from '#lib/features/scouting/CoverageLegend.svelte';
	import CoverageMarkers from '#lib/features/scouting/CoverageMarkers.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	import type { FormDefinition } from './domain.ts';
	let {
		form,
		matches,
		loading,
	}: { form: FormDefinition; matches: ScheduledMatch[]; loading: boolean } =
		$props();
	const stations = $derived(
		form.target === 'alliance'
			? ['red', 'blue']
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
					(response.match === match.key || response.match === match.label) &&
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
	<h2>Schedule</h2>
	{#each shifts as group (group.shift.id)}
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
					>{#each group.matches as match (match.key)}
						<tr
							><th>{match.label}</th>{#each stations as station (station)}
								<td
									><CoverageMarkers
										scouters={scouters(
											match,
											station,
											group.shift.slots[station] ?? [],
										)}
										blue={station === 'blue' || station.startsWith('B')}
									/></td
								>
							{/each}</tr
						>
					{/each}</tbody
				>
			</table>
		</div>
	{/each}
{:else}
	<EmptyState
		title="No assignments yet"
		body="Assigned shifts appear here once matches are available."
	/>
{/if}

<style>
	.matrix {
		margin-block: 10px;
		padding: 8px 12px 12px;
		border: 1px solid #424242;
		border-radius: 8px;
		background: #272727;
	}
	.heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.heading h3 {
		margin: 0;
		font:
			400 14px/22px Roboto,
			sans-serif;
	}
	table {
		width: 100%;
		table-layout: fixed;
		border-collapse: collapse;
		text-align: center;
	}
	th {
		font-weight: 400;
		padding: 1px 2px;
	}
	td {
		border: 1px solid #6b6b6b;
	}
</style>
