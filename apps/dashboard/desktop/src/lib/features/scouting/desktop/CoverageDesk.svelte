<script lang="ts">
	import {
		Button,
		SearchField,
		Select,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { MatchScheduleMatch } from '#lib/api/endpoints.ts';
	import { MatchType } from '#lib/models/match.ts';
	import PartnerScouters from '../alliance/PartnerScouters.svelte';
	import {
		allianceStations,
		partnerScoutersAt,
		type PartnerShift,
		type AllianceCoverage,
	} from '../alliance/model.ts';
	import CoverageLegend from '../CoverageLegend.svelte';
	import CoverageMarkers from '../CoverageMarkers.svelte';
	import type { scheduleGroups } from '../scheduleGroups.ts';

	let {
		groups,
		partnerShifts = [],
		partnershipOrdinals,
		reportedStations,
		ownTeamNumber,
		loading,
		manage,
		preview,
	}: {
		groups: ReturnType<typeof scheduleGroups>;
		partnerShifts?: PartnerShift[];
		partnershipOrdinals: ReadonlyMap<string, number>;
		reportedStations: ReadonlyMap<number, AllianceCoverage['stations']>;
		ownTeamNumber?: number;
		loading: boolean;
		manage?: () => void;
		preview: (match: MatchScheduleMatch) => void;
	} = $props();
	const labels = ['Red 1', 'Red 2', 'Red 3', 'Blue 1', 'Blue 2', 'Blue 3'];
	let query = $state('');
	let range = $state('all');
	const items = $derived([
		{ value: 'all', label: 'All matches' },
		...groups.map((group) => ({ value: group.label, label: group.label })),
	]);
	const matches = $derived(
		groups
			.filter((group) => range === 'all' || group.label === range)
			.flatMap((group) =>
				group.matches.map((match) => ({
					match,
					reports: allianceStations.map((station) => {
						const ordinal = partnershipOrdinals.get(
							match.identity.toMediumKey(),
						);
						return (
							ordinal === undefined
								? []
								: (reportedStations.get(ordinal)?.[station] ?? [])
						).filter((team) => team !== ownTeamNumber);
					}),
					partners: allianceStations.map((_, station) =>
						partnerScoutersAt(
							partnerShifts,
							partnershipOrdinals.get(match.identity.toMediumKey()),
							station,
						),
					),
				})),
			),
	);
	const visible = $derived(
		matches.filter(({ match, partners }) => {
			const search = query.trim().toLowerCase();
			return (
				!search ||
				[
					shortName(match),
					...partners.flatMap((scouters) =>
						scouters.flatMap(({ name, teamNumber }) => [name, teamNumber]),
					),
					...[...match.red, ...match.blue].flatMap((station) => [
						station.teamNumber,
						...station.scouters.map((s) => s.name),
					]),
				].some((field) => String(field).toLowerCase().includes(search))
			);
		}),
	);
	const uncovered = $derived(
		visible.reduce(
			(total, { match, partners }) =>
				total +
				[...match.red, ...match.blue].filter(
					(slot, index) => !slot.scouters.length && !partners[index]?.length,
				).length,
			0,
		),
	);
	function shortName(match: MatchScheduleMatch) {
		return (
			(match.identity.type === MatchType.qualifier ? 'Q' : 'E') +
			match.identity.number
		);
	}
</script>

<div class="scout-tools">
	<div class="scout-search">
		<SearchField
			label="Search qualification coverage"
			placeholder="All shifts"
			bind:value={query}
		/>
	</div>
	<Select
		label="Match range"
		{items}
		bind:value={() => range, (value) => (range = value ?? 'all')}
	/>
</div>
<div class="scout-columns">
	<section class="scout-panel">
		<div class="coverage-title">
			<h2><Icon name="group" size={16} />Qualification coverage</h2>
			<CoverageLegend />
		</div>
		{#if visible.length}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users can scroll this named region.) -->
			<div
				class="scout-table-scroll"
				tabindex="0"
				role="region"
				aria-label="Match coverage"
			>
				<table class="scout-table">
					<thead
						><tr
							><th scope="col">Match</th>{#each labels as label (label)}<th
									scope="col">{label}</th
								>{/each}</tr
						></thead
					>
					<tbody>
						{#each visible as { match, partners, reports } (match.identity.toMediumKey())}
							<tr>
								<td
									><button class="scout-link" onclick={() => preview(match)}
										>{shortName(match)}</button
									></td
								>
								{#each [...match.red, ...match.blue] as slot, i}
									<td>
										{#if slot.scouters.length}
											<button
												class="coverage-chip"
												class:blue={i >= 3}
												type="button"
												aria-label={shortName(match) +
													', ' +
													labels[i] +
													', team ' +
													slot.teamNumber +
													': ' +
													slot.scouters.filter((s) => s.isScouted).length +
													' of ' +
													slot.scouters.length +
													' reported'}
												onclick={() => preview(match)}
											>
												<span
													title={slot.scouters.map((s) => s.name).join(', ')}
													>{slot.scouters[0].name}</span
												>
												<CoverageMarkers
													scouters={slot.scouters}
													blue={i >= 3}
												/>
											</button>
										{:else}<button
												class="coverage-chip empty"
												class:blue={i >= 3}
												type="button"
												aria-label={shortName(match) +
													', ' +
													labels[i] +
													' unassigned'}
												onclick={() => preview(match)}>–</button
											>{/if}
										<PartnerScouters
											people={partners[i] ?? []}
											reportingTeams={reports[i] ?? []}
										/>
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else if !loading}
			{#if groups.length}
				<EmptyState title="No matching matches">
					{#snippet action()}
						<Button
							variant="secondary"
							onclick={() => {
								query = '';
								range = 'all';
							}}>Reset filters</Button
						>
					{/snippet}
				</EmptyState>
			{:else}<EmptyState title="Schedule not available" />{/if}
		{/if}
	</section>
	<aside class="scout-panel">
		<h2>Shift details</h2>
		{#if partnerShifts.length}<p class="scout-meta">
				Dashed chips are partner assignments.
			</p>{/if}
		<dl>
			{#each groups.filter((group) => range === 'all' || range === group.label) as group (group.label)}
				<div>
					<dt>{group.label}</dt>
					<dd>
						{shortName(group.matches[0])}–{shortName(
							group.matches[group.matches.length - 1],
						)}
					</dd>
				</div>
			{/each}
			{#if visible.length}<div>
					<dt>Unassigned</dt>
					<dd>{uncovered} {uncovered === 1 ? 'position' : 'positions'}</dd>
				</div>{/if}
		</dl>
		{#if manage}<Button variant="secondary" onclick={manage}
				>Manage assignments</Button
			>{/if}
	</aside>
</div>

<style>
	.coverage-title {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 8px;
	}
	.coverage-chip {
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		min-height: 24px;
		padding: 2px 6px;
		gap: 4px;
		border-radius: 5px;
		color: inherit;
		background: #5f3b3c;
	}
	.coverage-chip.blue {
		background: #343c68;
	}
	.coverage-chip > span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
	}
	.coverage-chip.empty {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.coverage-chip:hover {
		filter: brightness(1.18);
	}
	table {
		table-layout: fixed;
		min-width: 510px;
	}
	dl {
		margin: 0 0 12px;
		max-height: 34dvh;
		overflow: auto;
	}
	dl div {
		display: grid;
		gap: 4px;
		padding-block: 8px;
		border-bottom: 1px solid var(--mg-line-subtle, #414141);
	}
	dt {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
	}
	dd {
		margin: 0;
	}
</style>
