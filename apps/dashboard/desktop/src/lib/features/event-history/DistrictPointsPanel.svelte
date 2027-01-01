<script lang="ts">
	import { Button, SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import { lovatAPI, raise } from '#lib/api/client.ts';
	import {
		cutoffLabel,
		districtRankingRows,
		qualification,
		type DistrictPointsSnapshot,
	} from './district-points.ts';
	import type { HistoryEvent } from './model.ts';

	let {
		selected,
		context,
		mock,
		team,
	}: { selected: HistoryEvent; context: string; mock: boolean; team: string } =
		$props();
	let snapshot = $state<DistrictPointsSnapshot | null>(null);
	let loading = $state(false);
	let error = $state('');
	let retry = $state(0);
	let districtTeam = $state('');
	let expanded = $state<string | null>(null);
	const rows = $derived(
		snapshot ? districtRankingRows(snapshot, districtTeam) : [],
	);
	const eventRows = $derived(
		Object.entries(snapshot?.event.points?.points ?? {})
			.filter(([key]) => !team.trim() || key === 'frc' + team.trim())
			.sort(([, a], [, b]) => b.total - a.total),
	);
	const cutoffs = $derived(snapshot?.district?.advancement?.cutoffs);
	function date(value: string | null | undefined) {
		return value && Number.isFinite(Date.parse(value))
			? new Date(value).toLocaleString()
			: 'Never imported';
	}
	$effect(() => {
		const id = selected.key;
		const district = selected.districtKey;
		const account = context;
		const version = retry;
		const isMock = mock;
		let active = true;
		untrack(() => {
			snapshot = null;
			error = '';
			districtTeam = '';
			expanded = null;
			loading = !isMock && !!district;
			if (!loading) return;
			const current = () =>
				active &&
				selected.key === id &&
				selected.districtKey === district &&
				context === account &&
				retry === version;
			void (async () => {
				try {
					const response = await lovatAPI.get(
						'/v1/manager/tournament/' +
							encodeURIComponent(id) +
							'/districtpoints',
					);
					if (!response.ok)
						raise(
							response,
							'District snapshots are unavailable on this server.',
						);
					const data = response.json<DistrictPointsSnapshot>();
					if (
						data.eventKey !== id ||
						data.district?.key !== district ||
						data.district?.seasonYear !== selected.year
					)
						throw new Error('The district snapshot does not match this event.');
					if (current()) snapshot = data;
				} catch (e) {
					if (current())
						error =
							e instanceof Error
								? e.message
								: 'District snapshots are unavailable.';
				} finally {
					if (current()) loading = false;
				}
			})();
		});
		return () => {
			active = false;
		};
	});
</script>

<h3>District points and qualification</h3>
{#if mock}
	<p>
		Demo catalog only. No authoritative district points or qualification
		snapshots are available.
	</p>
{:else if !selected.districtKey}
	<p>No district affiliation is recorded for this event.</p>
{:else if loading}
	<p role="status">Loading district snapshots…</p>
{:else if error}
	<p role="alert">{error}</p>
	<Button variant="secondary" onclick={() => retry++}
		>Retry district snapshots</Button
	>
{:else if snapshot?.district}
	<p>
		Published by The Blue Alliance from event data. District rankings and
		cutoffs are provider calculations, not an independent FIRST certification or
		a projection.
	</p>
	<h4>Event points</h4>
	<small
		>Snapshot: {date(snapshot.event.updatedAt)}. Event points do not necessarily
		count toward a team's district total.</small
	>
	{#if snapshot.event.points === null}<p>
			No event points snapshot is available.
		</p>
	{:else if !eventRows.length}<p>
			No stored event point rows match this filter.
		</p>
	{:else}
		<div class="table-wrap">
			<table>
				<thead
					><tr
						><th>Team</th><th>Qual</th><th>Alliance</th><th>Playoffs</th><th
							>Awards</th
						><th>Total</th></tr
					></thead
				>
				<tbody
					>{#each eventRows as [key, points] (key)}
						<tr
							><td>{key.slice(3)}</td><td>{points.qual_points}</td><td
								>{points.alliance_points}</td
							><td>{points.elim_points}</td><td>{points.award_points}</td><td
								><b>{points.total}</b></td
							></tr
						>
					{/each}</tbody
				>
			</table>
		</div>
	{/if}
	<h4>{snapshot.district.name} · {snapshot.district.seasonYear}</h4>
	<small>Rankings snapshot: {date(snapshot.district.rankingsUpdatedAt)}</small>
	<small
		>Advancement snapshot: {date(snapshot.district.advancementUpdatedAt)}</small
	>
	{#if cutoffs}
		<div class="table-wrap">
			<table>
				<thead
					><tr
						><th>Cutoff ranks</th><th>Original</th><th>Effective</th><th
							>Declines</th
						></tr
					></thead
				>
				<tbody
					><tr
						><td>District Championship</td><td
							>{cutoffLabel(cutoffs.dcmp_original)}</td
						><td>{cutoffLabel(cutoffs.dcmp_effective)}</td><td
							>{cutoffs.dcmp_declines.length}</td
						></tr
					>
					<tr
						><td>FIRST Championship</td><td
							>{cutoffLabel(cutoffs.cmp_original)}</td
						><td>{cutoffLabel(cutoffs.cmp_effective)}</td><td
							>{cutoffs.cmp_declines.length}</td
						></tr
					></tbody
				>
			</table>
		</div>
		<small
			>Effective ranks include provider-reported declines. A missing or
			nonpositive cutoff is not assumed to be a rank or points threshold.</small
		>
	{:else}<p>
			Provider has not published an advancement cutoff snapshot. No cutoff or
			qualification status is inferred from rank.
		</p>{/if}
	<SearchField
		label="Search district standings"
		placeholder="Exact team number"
		bind:value={districtTeam}
	/>
	{#if snapshot.district.rankings === null}<p>
			No district standings snapshot is available for this season.
		</p>
	{:else if !rows.length}<p>No district ranking rows match this filter.</p>
	{:else}
		<div class="table-wrap">
			<table>
				<thead
					><tr
						><th>Rank</th><th>Team</th><th>Points</th><th>DCMP</th><th
							>FIRST Champs</th
						></tr
					></thead
				><tbody>
					{#each rows as row (row.team_key)}
						<tr
							><td>{row.rank}</td><td
								><button
									class="details"
									aria-expanded={expanded === row.team_key}
									onclick={() =>
										(expanded =
											expanded === row.team_key ? null : row.team_key)}
									>{row.team_key.slice(3)}
									{expanded === row.team_key ? '▾' : '▸'}</button
								></td
							><td><b>{row.point_total}</b></td><td
								>{qualification(
									snapshot.district.advancement,
									row.team_key,
									'dcmp',
								)}</td
							><td
								>{qualification(
									snapshot.district.advancement,
									row.team_key,
									'cmp',
								)}</td
							></tr
						>
						{#if expanded === row.team_key}
							<tr
								><td colspan="5"
									><div class="breakdown">
										<p>
											Rookie bonus: {row.rookie_bonus}{row.other_bonus !==
											undefined
												? ' · Other bonus: ' + row.other_bonus
												: ''}{row.adjustments !== undefined
												? ' · Adjustments: ' + row.adjustments
												: ''}
										</p>
										{#if row.event_points.length}
											<table>
												<thead
													><tr
														><th>Event</th><th>Qual</th><th>Alliance</th><th
															>Playoffs</th
														><th>Awards</th><th>Total</th></tr
													></thead
												><tbody
													>{#each row.event_points as event (event.event_key)}
														<tr
															><td
																>{event.event_key}{event.district_cmp
																	? ' (DCMP)'
																	: ''}</td
															><td>{event.qual_points}</td><td
																>{event.alliance_points}</td
															><td>{event.elim_points}</td><td
																>{event.award_points}</td
															><td>{event.total}</td></tr
														>
													{/each}</tbody
												>
											</table>
										{:else}<p>No contributing events recorded.</p>{/if}
										<small
											>Totals are as published, not recalculated from components
											or current-season rules.</small
										>
									</div></td
								></tr
							>
						{/if}
					{/each}</tbody
				>
			</table>
		</div>
	{/if}
	<small
		>“Not marked qualified” reflects a provider flag, not a final determination
		that a team cannot qualify.</small
	>
{/if}

<style>
	h3,
	h4,
	p {
		margin: 0;
	}
	h3 {
		font-size: 16px;
	}
	small,
	p {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.table-wrap {
		overflow: auto;
		max-height: 420px;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 8px 5px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		text-align: start;
	}
	th {
		background: var(--mg-surface, #252525);
		color: var(--mg-fg-secondary, #b7b7b7);
		position: sticky;
		top: 0;
	}
	.details {
		color: inherit;
		background: transparent;
		border: none;
		cursor: pointer;
		padding: 4px;
		font-weight: 600;
	}
	.breakdown {
		display: grid;
		gap: 8px;
		padding: 8px;
	}
</style>
