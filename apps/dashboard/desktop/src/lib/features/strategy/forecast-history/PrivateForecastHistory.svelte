<script lang="ts">
	import { Button, Select } from '@highlanderrobotics/magnolia-svelte/v2';
	import {
		parsePrivateForecastHistory,
		type PrivateForecastHistory,
	} from '@lovat/contracts';
	import { untrack } from 'svelte';
	import { lovatAPI as api, raise } from '#lib/api/client.ts';
	import type { DashboardSession } from '#lib/app/session.svelte.ts';
	let { session }: { session: DashboardSession } = $props();
	let history = $state<PrivateForecastHistory | null>(null);
	let chosen = $state(''),
		loading = $state(false),
		saving = $state(false),
		error = $state(''),
		notice = $state('');
	let refresh = $state(0);
	let generation = 0;
	const available = $derived(
		session.data.kind === 'api' &&
			Boolean(session.event?.id && session.user?.team),
	);
	const lead = $derived(session.user?.role === 'admin');
	const endpoint = (event: string) =>
		'/v1/manager/forecast-history/' + encodeURIComponent(event);
	const labels = {
		pending: 'Awaiting result',
		scored: 'Scored',
		lineup_changed: 'Lineup changed',
		capture_not_before_start: 'Started before capture',
		official_timing_missing: 'Timing unavailable',
		not_available: 'Unavailable',
	};
	$effect(() => {
		const event = session.event?.id,
			team = session.user?.team,
			email = session.user?.email,
			ready = available;
		session.dataRevision;
		refresh;
		const current = ++generation;
		untrack(() => {
			history = null;
			chosen = error = '';
			loading = false;
			saving = false;
			if (!ready || !event || !team) return;
			const base = api.baseUrl;
			loading = true;
			// Never cache private estimates on device; read current server authorization each time.
			void api
				.resource('GET', endpoint(event))
				.then((r) => {
					if (
						current !== generation ||
						api.baseUrl !== base ||
						session.user?.email !== email
					)
						return;
					if (!r.ok) raise(r, 'Shared forecast history unavailable.');
					const parsed = parsePrivateForecastHistory(r.json());
					if (parsed.event !== event || parsed.teamNumber !== team)
						throw new Error('The active team or event changed.');
					history = parsed;
				})
				.catch((e) => {
					if (current === generation)
						error =
							e instanceof Error
								? e.message
								: 'Shared forecast history unavailable.';
				})
				.finally(() => {
					if (current === generation) loading = false;
				});
		});
		return () => {
			generation++;
		};
	});
	async function capture() {
		if (!history || !chosen || !lead || saving) return;
		const event = history.event,
			current = generation,
			matchKey = chosen;
		saving = true;
		error = notice = '';
		try {
			const response = await api.post(endpoint(event), { matchKey });
			if (current !== generation) return;
			if (!response.ok) raise(response, 'Could not capture this estimate.');
			notice = 'Saved the immutable first scouting forecast for this match.';
			refresh++;
		} catch (e) {
			if (current === generation)
				error =
					e instanceof Error ? e.message : 'Could not capture this estimate.';
		} finally {
			if (current === generation) saving = false;
		}
	}
	const scored = $derived(
		history?.rows.filter(
			(r) =>
				r.status === 'scored' && r.actualRed !== null && r.actualBlue !== null,
		) ?? [],
	);
	const mae = $derived(
		scored.length
			? scored.reduce(
					(sum, r) =>
						sum +
						Math.abs(r.snapshot.redEstimate - r.actualRed!) +
						Math.abs(r.snapshot.blueEstimate - r.actualBlue!),
					0,
				) /
					(2 * scored.length)
			: null,
	);
	const margin = $derived(
		scored.length
			? scored.reduce(
					(sum, r) =>
						sum +
						Math.abs(
							r.snapshot.redEstimate -
								r.snapshot.blueEstimate -
								(r.actualRed! - r.actualBlue!),
						),
					0,
				) / scored.length
			: null,
	);
	const format = (n: number | null) => (n === null ? '—' : n.toFixed(1));
</script>

{#if available}
	<section class="panel" aria-label="Shared Lovat forecasting history">
		<div class="heading">
			<div>
				<h2>Lovat scouting forecast history</h2>
				<small>Team-shared · 2026 qualification score baseline</small>
			</div>
			<Button
				variant="secondary"
				disabled={loading || saving}
				onclick={() => {
					notice = '';
					refresh++;
				}}>Refresh</Button
			>
		</div>
		<p>
			Capture scores using only your team's eligible scouting observations from
			this event before a match begins. The server retains the first estimate
			per match, so teammates see the same historical forecast. Data from other
			teams never enters this baseline. At least two observed qualification
			matches per robot are required; zero counts as a valid observation.
		</p>
		<p>
			Matches with altered lineups or unverified capture timing never contribute
			to error metrics. Estimated individual scouting points are additive and
			are not official FMS points or calibrated win probabilities.
		</p>
		{#if loading}<p role="status">Loading shared forecasts…</p>{/if}
		{#if error}<p role="alert">{error}</p>{/if}
		{#if notice}<p role="status">{notice}</p>{/if}
		{#if history}
			{#if lead && history.season === 2026}
				<div class="controls">
					<Select
						label="Scheduled qualification"
						items={[
							{ label: 'Choose a match', value: '' },
							...history.candidates.map((m) => ({
								label:
									m.label + ' · ' + new Date(m.scheduledAt).toLocaleString(),
								value: m.matchKey,
							})),
						]}
						bind:value={() => chosen, (v) => (chosen = v ?? '')}
					/><Button disabled={!chosen || saving || loading} onclick={capture}
						>{saving ? 'Capturing…' : 'Capture team forecast'}</Button
					>
				</div>
				{#if !history.candidates.length}<p>
						No eligible uncaptured future qualifications.
					</p>{/if}
			{:else if history.season !== 2026}<p>
					Scouting forecast capture is unavailable for this season.
				</p>{:else}<p>Only scouting leads can capture new estimates.</p>{/if}
			<div class="metrics">
				<div>
					<small>Scored captures</small><strong
						>{scored.length}/{history.rows.length}</strong
					>
				</div>
				<div><small>Alliance MAE</small><strong>{format(mae)}</strong></div>
				<div><small>Margin MAE</small><strong>{format(margin)}</strong></div>
			</div>
			{#if history.rows.length}<div class="scroll">
					<table aria-label="Team forecasts and actual results">
						<thead
							><tr
								><th>Match</th><th>Captured</th><th>Red estimate</th><th
									>Actual</th
								><th>Blue estimate</th><th>Actual</th><th
									>Min. matches / robot</th
								><th>Status</th></tr
							></thead
						><tbody
							>{#each history.rows as row (row.snapshot.matchKey)}<tr
									><td>{row.snapshot.label}</td><td
										>{new Date(row.snapshot.capturedAt).toLocaleString()}</td
									><td>{format(row.snapshot.redEstimate)}</td><td
										>{format(row.actualRed)}</td
									><td>{format(row.snapshot.blueEstimate)}</td><td
										>{format(row.actualBlue)}</td
									><td
										>{Math.min(
											...row.snapshot.lineup.map((t) => t.matches),
										)}</td
									><td>{labels[row.status]}</td></tr
								>{/each}</tbody
						>
					</table>
				</div>{:else}<p>No team forecasts saved for this event.</p>{/if}
		{/if}
	</section>
{/if}

<style>
	.panel {
		background: var(--mg-surface, #252525);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 14px;
		padding: 16px;
		display: grid;
		gap: 12px;
		margin-block: 16px;
		min-width: 0;
	}
	.heading,
	.controls {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	h2 {
		margin: 0;
		font-size: 17px;
	}
	p,
	small,
	th {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
	}
	p {
		margin: 0;
		line-height: 1.5;
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
		gap: 8px;
	}
	.metrics > div {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 10px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
	}
	.metrics strong {
		font-size: 20px;
		font-variant-numeric: tabular-nums;
	}
	.scroll {
		overflow: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: left;
		white-space: nowrap;
		font-size: 13px;
	}
	th,
	td {
		padding: 8px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		font-variant-numeric: tabular-nums;
	}
	[role='alert'] {
		color: var(--mg-danger, #f08080);
	}
</style>
