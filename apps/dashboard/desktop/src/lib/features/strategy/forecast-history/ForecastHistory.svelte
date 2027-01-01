<script lang="ts">
	import PrivateForecastHistory from './PrivateForecastHistory.svelte';
	import { Button, Select } from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { DashboardSession } from '#lib/app/session.svelte.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import { loadForecastContext } from './api.ts';
	import {
		canCapture,
		captureForecast,
		evaluate,
		maxSnapshots,
		parseSnapshots,
		summarize,
		type OfficialMatch,
		type ForecastSnapshot,
	} from './model.ts';
	let { session }: { session: DashboardSession } = $props();
	const event = $derived(session.event?.id);
	const user = $derived(session.user);
	const source = $derived(session.data.kind);
	const feature = 'official-forecast-history-v1';
	let partition = $state('');
	let matches = $state<OfficialMatch[]>([]);
	let snapshots = $state<ForecastSnapshot[]>([]);
	let chosen = $state('');
	let loading = $state(false),
		saving = $state(false);
	let error = $state('');
	let message = $state('');
	let refresh = $state(0);
	let generation = 0;
	$effect(() => {
		const id = event,
			actor = user,
			kind = source;
		session.dataRevision;
		refresh;
		const revision = ++generation;
		untrack(() => {
			partition = '';
			matches = [];
			snapshots = [];
			chosen = '';
			error = message = '';
			loading = false;
			saving = false;
			if (!id || !actor?.team || kind !== 'api') return;
			loading = true;
			void loadForecastContext(actor, id)
				.then((context) => {
					if (revision !== generation || event !== id) return;
					partition = context.partition;
					matches = context.matches;
					snapshots = parseSnapshots(
						loadDraft<unknown>(partition, feature, []),
						id,
					);
				})
				.catch((cause) => {
					if (revision === generation)
						error =
							cause instanceof Error
								? cause.message
								: 'Official forecast history unavailable.';
				})
				.finally(() => {
					if (revision === generation) loading = false;
				});
		});
		return () => {
			generation++;
		};
	});
	const candidates = $derived(
		matches.filter(
			(match) =>
				canCapture(match) &&
				!snapshots.some((row) => row.matchKey === match.key),
		),
	);
	const rows = $derived(
		snapshots.map((snapshot) => {
			const match = matches.find((row) => row.key === snapshot.matchKey);
			return { snapshot, match, evaluation: evaluate(snapshot, match) };
		}),
	);
	const metrics = $derived(summarize(rows.map((row) => row.evaluation)));
	async function save() {
		const id = event,
			actor = user,
			key = chosen,
			activePartition = partition,
			revision = generation;
		if (!id || !actor || !key || !activePartition || saving || source !== 'api')
			return;
		saving = true;
		let verified = false;
		error = message = '';
		try {
			// No cached forecast is saved. Re-read official timing and prior
			// results at the moment of the explicit capture request.
			const fresh = await loadForecastContext(actor, id);
			if (revision !== generation || event !== id) return;
			if (fresh.partition !== activePartition) {
				partition = '';
				matches = [];
				snapshots = [];
				throw new Error(
					'The active team or account changed. Refresh to continue.',
				);
			}
			verified = true;
			matches = fresh.matches;
			const saved = parseSnapshots(
				loadDraft<unknown>(activePartition, feature, []),
				id,
			);
			snapshots = saved;
			if (saved.some((row) => row.matchKey === key))
				throw new Error(
					'A forecast for this match was already captured on this device.',
				);
			if (saved.length >= maxSnapshots)
				throw new Error('The device history limit was reached.');
			const snapshot = captureForecast(id, fresh.matches, key);
			const next = [...saved, snapshot];
			if (typeof localStorage === 'undefined')
				throw new Error('Device storage is unavailable.');
			const warning = saveDraft(activePartition, feature, next);
			if (warning)
				throw new Error('The forecast could not be saved on this device.');
			snapshots = next;
			chosen = '';
			message =
				'Saved the first pre-match estimate for this qualification match.';
		} catch (cause) {
			if (revision === generation) {
				// If a fresh authorization read fails, do not keep previously
				// loaded local history visible.
				if (!verified) {
					partition = '';
					matches = [];
					snapshots = [];
				}
				error =
					cause instanceof Error
						? cause.message
						: 'Could not capture forecast.';
			}
		} finally {
			if (revision === generation) saving = false;
		}
	}
	const format = (number: number | null) =>
		number == null ? '—' : number.toFixed(1);
</script>

<section class="forecast-panel" aria-label="Official forecast history">
	<div class="heading">
		<div>
			<h2>Forecast history</h2>
			<small>Official qualification OPR baseline · device only</small>
		</div>
		<Button
			variant="secondary"
			disabled={loading || saving || source !== 'api' || !event}
			onclick={() => refresh++}>Refresh results</Button
		>
	</div>
	<p>
		Capture one immutable local estimate per scheduled qualification match. Only
		confirmed official scores posted before capture train the baseline; private
		scouting observations and source grants are never included. History is
		isolated to the signed-in account, active team, event and API, and cleared
		on sign out.
	</p>
	<p>
		These are simple score estimates, not calibrated probabilities or Lovat's
		scouting predictor. Rows count towards error metrics only if the official
		actual start verifies capture happened beforehand and both lineups remain
		unchanged.
	</p>
	{#if source !== 'api' || !event || !user?.team}
		<p role="status">
			Forecast history requires a live authenticated event; sample and
			hypothetical data cannot be recorded.
		</p>
	{:else}
		{#if loading}<p role="status">Loading official match timing…</p>{/if}
		{#if error}<p role="alert">{error}</p>{/if}
		{#if message}<p role="status">{message}</p>{/if}
		{#if partition}
			<div class="controls">
				<Select
					label="Capture a scheduled match"
					items={[
						{ label: 'Choose a match', value: '' },
						...candidates.map((match) => ({
							label:
								match.label +
								' · ' +
								new Date(match.scheduledAt!).toLocaleString(),
							value: match.key,
						})),
					]}
					bind:value={() => chosen, (value) => (chosen = value ?? '')}
				/>
				<Button disabled={saving || !chosen} onclick={save}
					>{saving ? 'Capturing…' : 'Save pre-match forecast'}</Button
				>
			</div>
			{#if !candidates.length}<p>
					No eligible uncaptured qualifications with a known future start. The
					feature will never backfill completed matches.
				</p>{/if}
			<div class="metrics">
				<div>
					<span>Scored captures</span><strong
						>{metrics.count}/{snapshots.length}</strong
					>
				</div>
				<div>
					<span>Alliance MAE</span><strong>{format(metrics.mae)}</strong>
				</div>
				<div>
					<span>Margin MAE</span><strong>{format(metrics.marginMae)}</strong>
				</div>
				<div><span>Mean bias</span><strong>{format(metrics.bias)}</strong></div>
			</div>
			{#if rows.length}
				<div class="table-scroll">
					<table aria-label="Saved forecasts versus official results">
						<thead
							><tr
								><th>Match</th><th>Captured</th><th>Red estimate</th><th
									>Red actual</th
								><th>Blue estimate</th><th>Blue actual</th><th>Margin error</th
								><th>Status</th></tr
							></thead
						>
						<tbody
							>{#each rows as row (row.snapshot.matchKey)}
								<tr
									><td>{row.match?.label ?? row.snapshot.matchKey}</td><td
										title={row.snapshot.trainingMatches +
											' prior official matches'}
										>{new Date(row.snapshot.capturedAt).toLocaleString()}</td
									><td>{format(row.snapshot.redEstimate)}</td><td
										>{row.evaluation.status === 'scored'
											? format(row.evaluation.actualRed)
											: '—'}</td
									><td>{format(row.snapshot.blueEstimate)}</td><td
										>{row.evaluation.status === 'scored'
											? format(row.evaluation.actualBlue)
											: '—'}</td
									><td
										>{row.evaluation.status === 'scored'
											? format(row.evaluation.marginError)
											: '—'}</td
									><td>{row.evaluation.status}</td></tr
								>
							{/each}</tbody
						>
					</table>
				</div>
				<p>
					MAE is mean absolute score error; margin error and bias use estimate
					minus actual. Only verified scored captures contribute.
				</p>
			{:else}<p>
					No saved pre-match captures for this event on this device.
				</p>{/if}
		{/if}
	{/if}
</section>
<PrivateForecastHistory {session} />

<style>
	.forecast-panel {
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
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 12px;
		align-items: end;
	}
	h2 {
		margin: 0;
		font-size: 17px;
	}
	small,
	p,
	span,
	th {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
	}
	p {
		margin: 0;
		line-height: 1.5;
	}
	.controls :global(.mg2-field) {
		flex: 1;
		min-width: 200px;
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 8px;
	}
	.metrics div {
		display: grid;
		gap: 5px;
		padding: 10px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
	}
	strong {
		font-size: 21px;
	}
	.table-scroll {
		overflow: auto;
		max-height: 320px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	thead {
		position: sticky;
		top: 0;
		background: var(--mg-surface, #252525);
	}
	th,
	td {
		text-align: right;
		padding: 8px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		white-space: nowrap;
	}
	th:first-child,
	td:first-child {
		text-align: left;
	}
	@media (max-width: 600px) {
		.metrics {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
