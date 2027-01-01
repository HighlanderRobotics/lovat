<script lang="ts">
	import {
		Button,
		SearchField,
		Select,
		IconButton,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Page from '#lib/shared/workspace/Page.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import {
		matchEstimates,
		matchObservations,
		validationSnapshot,
	} from './api.ts';
	import {
		validationQueue,
		stations,
		type Estimate,
		type Observation,
	} from './model.ts';
	import MatchEvidence from './MatchEvidence.svelte';

	let { session, onaction, desktop = false }: FeaturePageProps = $props();
	let snapshot = $state<Awaited<ReturnType<typeof validationSnapshot>>>();
	let loading = $state(false);
	let error = $state('');
	let revision = $state(0);
	let query = $state('');
	let filter = $state('attention');
	let selectedKey = $state('');
	const eventId = $derived(session.event?.id);
	const permitted = $derived(
		session.user?.role === 'admin' && !!session.user.team,
	);
	const mock = $derived(session.data.kind === 'mock');
	const names = $derived(
		new Map((session.roster ?? []).map((team) => [team.number, team.name])),
	);
	let estimates = $state<Map<string, Estimate>>(new Map());
	let observations = $state<Observation[]>([]);
	let partialObservations = $state(false);
	let detailLoading = $state(false);
	let scoreError = $state('');
	let detailsLoaded = $state(false);

	$effect(() => {
		const event = eventId;
		const allowed = permitted;
		const data = session.data;
		session.dataRevision;
		session.user?.email;
		session.user?.team;
		revision;
		let active = true;
		untrack(() => {
			snapshot = undefined;
			error = '';
			loading = false;
			selectedKey = '';
			if (!event || !allowed) return;
			loading = true;
			void validationSnapshot(data, event)
				.then((value) => {
					if (active) snapshot = value;
				})
				.catch((cause: unknown) => {
					if (active)
						error =
							cause instanceof Error
								? cause.message
								: 'Could not load validation data.';
				})
				.finally(() => {
					if (active) loading = false;
				});
		});
		return () => {
			active = false;
		};
	});

	const queue = $derived(
		validationQueue(snapshot?.matches ?? [], snapshot?.reports ?? []),
	);
	const totals = $derived(
		queue.reduce(
			(sum, row) => ({
				covered: sum.covered + row.covered,
				missing: sum.missing + row.missing,
				extra: sum.extra + row.extra,
				flagged: sum.flagged + row.flagged,
				duplicates: sum.duplicates + row.sameScoutDuplicates,
			}),
			{ covered: 0, missing: 0, extra: 0, flagged: 0, duplicates: 0 },
		),
	);
	const filters = [
		{ label: 'Needs review', value: 'attention' },
		{ label: 'All completed', value: 'all' },
		{ label: 'Missing own reports', value: 'missing' },
		{ label: 'Multiple reports', value: 'multiple' },
		{ label: 'Flagged / bad', value: 'flagged' },
		{ label: 'Repeated scouter', value: 'duplicate' },
	];
	const visible = $derived(
		queue.filter((row) => {
			if (
				filter === 'attention' &&
				!(row.missing || row.flagged || row.sameScoutDuplicates)
			)
				return false;
			if (filter === 'missing' && !row.missing) return false;
			if (filter === 'multiple' && !row.extra) return false;
			if (filter === 'flagged' && !row.flagged) return false;
			if (filter === 'duplicate' && !row.sameScoutDuplicates) return false;
			const term = query.trim().toLowerCase();
			return (
				!term ||
				[
					row.match.label,
					row.match.key,
					...stations(row.match).flatMap((slot) => [
						slot.team,
						names.get(slot.team),
					]),
					...row.indexed.flatMap((report) => [
						report.scouter,
						report.reliability,
					]),
				].some(
					(value) =>
						value != null && String(value).toLowerCase().includes(term),
				)
			);
		}),
	);
	const selected = $derived(
		visible.find((row) => row.match.key === selectedKey) ?? visible[0],
	);

	$effect(() => {
		const match = selected?.match;
		const event = eventId;
		const sampleData = mock;
		const allowed = permitted;
		session.user?.email;
		session.user?.team;
		session.dataRevision;
		let active = true;
		untrack(() => {
			estimates = new Map();
			observations = [];
			scoreError = '';
			partialObservations = false;
			detailsLoaded = false;
			detailLoading = false;
			if (
				!event ||
				!match ||
				!allowed ||
				sampleData ||
				!match.key.startsWith(event + '_')
			)
				return;
			detailLoading = true;
			void Promise.allSettled([
				matchEstimates(event, match),
				matchObservations(match),
			]).then(([score, notes]) => {
				if (!active) return;
				if (score.status === 'fulfilled') estimates = score.value;
				else
					scoreError =
						'Scoring comparison unavailable for the selected sources.';
				if (notes.status === 'fulfilled') {
					observations = notes.value.rows;
					partialObservations = notes.value.partial;
				} else partialObservations = true;
				detailsLoaded = true;
				detailLoading = false;
			});
		});
		return () => {
			active = false;
		};
	});
	function report(id: string, team: number, match: string) {
		onaction({
			type: 'navigation.open',
			route: 'raw.overview',
			params: { report: id, team: String(team), match },
		});
	}
</script>

<Page
	title="Validation"
	large={desktop}
	titleRowActions={desktop}
	back={() => onaction({ type: 'navigation.back' })}
>
	{#snippet actions()}
		<IconButton
			variant="tertiary"
			label="Refresh validation"
			disabled={loading || !eventId || !permitted}
			onclick={() => revision++}
		>
			{#snippet icon()}<Icon name="refresh" />{/snippet}
		</IconButton>
	{/snippet}
	{#if !permitted}
		<EmptyState
			title="Scouting lead access required"
			body="Report quality and your team's submitted-report index are available to scouting leads."
		/>
	{:else if !eventId}
		<EmptyState title="Select a tournament" />
	{:else if loading}
		<p role="status">Loading completed matches and report index…</p>
	{:else if error}
		<p role="alert">{error}</p>
		<Button variant="secondary" onclick={() => revision++}>Retry</Button>
	{:else if snapshot}
		<div class="title-info">
			<div>
				<strong>{session.event?.name ?? 'Tournament'}</strong><small
					>{queue.length} completed matches · Own-team coverage</small
				>
			</div>
			{#if mock}<small>Demo coverage data</small>{/if}
		</div>
		<div class="metrics" aria-label="Report quality summary">
			<div>
				<small>Covered robots</small><strong
					>{totals.covered}/{totals.covered + totals.missing}</strong
				>
			</div>
			<div>
				<small>Missing own reports</small><strong
					class:attention={totals.missing > 0}>{totals.missing}</strong
				>
			</div>
			<div>
				<small>Additional reports</small><strong>{totals.extra}</strong>
			</div>
			<div>
				<small>Flagged / bad{snapshot.partial ? ' (indexed)' : ''}</small
				><strong class:attention={totals.flagged > 0}>{totals.flagged}</strong>
			</div>
			<div>
				<small>Repeated scouter{snapshot.partial ? ' (indexed)' : ''}</small
				><strong>{totals.duplicates}</strong>
			</div>
		</div>
		{#if snapshot.partial}<p role="status" class="notice">
				The server returned its 500-report index limit. Coverage uses submitted
				counts from the full schedule; flagged, repeated scouter and report-link
				lists may be incomplete.
			</p>{/if}
		<p class="muted">
			Multiple reports may be intentional. Repeated submissions from the same
			scouter need review, not automatic deletion. Coverage counts submissions,
			not verified accuracy.
		</p>
		<div class="validation-grid" class:desktop>
			<section class="panel" aria-label="Completed match review queue">
				<div class="panel-heading">
					<h2>Review queue</h2>
					<span>{visible.length} matches</span>
				</div>
				<SearchField
					label="Search completed matches"
					placeholder="Match, robot or scouter"
					bind:value={query}
				/>
				<Select
					label="Report quality filter"
					items={filters}
					bind:value={() => filter, (value) => (filter = value ?? 'attention')}
				/>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="queue-scroll"
					role="region"
					aria-label="Review queue results"
					tabindex="0"
				>
					<table>
						<thead
							><tr
								><th scope="col">Match</th><th scope="col">Own</th><th
									scope="col">Extra</th
								><th scope="col">Flags</th><th scope="col">Repeat</th></tr
							></thead
						>
						<tbody>
							{#each visible as row (row.match.key)}
								<tr class:active={selected?.match.key === row.match.key}>
									<td
										><button
											type="button"
											class="match-link"
											aria-pressed={selected?.match.key === row.match.key}
											onclick={() => (selectedKey = row.match.key)}
											>{row.match.label}</button
										></td
									>
									<td class:attention={row.missing > 0}
										>{row.covered}/{stations(row.match).length}</td
									>
									<td>{row.extra}</td><td class:attention={row.flagged > 0}
										>{row.flagged}</td
									><td>{row.sameScoutDuplicates}</td>
								</tr>
							{/each}
						</tbody>
					</table>
					{#if !visible.length}<EmptyState
							title={queue.length
								? 'No matches in this filter'
								: 'No completed matches'}
						/>{/if}
				</div>
			</section>
			<section class="panel" aria-label="Selected match evidence">
				{#if selected}
					{#key selected.match.key}
						<MatchEvidence
							quality={selected}
							{names}
							{estimates}
							{observations}
							{partialObservations}
							{detailsLoaded}
							{detailLoading}
							{scoreError}
							{mock}
							{eventId}
							partialIndex={snapshot.partial}
							reviewContext={`${session.user?.team}:${session.user?.email}:${session.dataRevision}:${eventId}`}
							openReport={(id, team) => report(id, team, selected!.match.key)}
							openMatch={() =>
								onaction({
									type: 'navigation.open',
									route: 'match.post.blue',
									params: { match: selected!.match.key },
								})}
						/>
					{/key}
				{:else}<EmptyState title="Choose a match to inspect" />{/if}
			</section>
		</div>
	{/if}
</Page>

<style>
	.title-info {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		margin-bottom: 12px;
	}
	.title-info > div {
		display: grid;
		gap: 3px;
	}
	.title-info strong {
		font-size: 17px;
		font-weight: 500;
	}
	.title-info small,
	.metrics small,
	.muted,
	.notice,
	.panel-heading span {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
		line-height: 1.5;
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
		gap: 8px;
	}
	.metrics > div,
	.panel {
		border: 1px solid var(--mg-line-subtle, #414141);
		background: var(--mg-overlay, #262626);
		border-radius: 10px;
		padding: 12px;
	}
	.metrics > div {
		display: grid;
		gap: 4px;
	}
	.metrics strong {
		font-size: 23px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.attention {
		color: var(--mg-danger, #f39794);
	}
	.validation-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}
	.validation-grid.desktop {
		grid-template-columns: minmax(290px, 0.8fr) minmax(0, 1.2fr);
		align-items: start;
	}
	.panel {
		display: grid;
		gap: 10px;
		min-width: 0;
	}
	.panel-heading {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		align-items: baseline;
	}
	h2 {
		margin: 0;
		font:
			500 17px/24px Heebo,
			sans-serif;
	}
	.queue-scroll {
		max-height: 61dvh;
		overflow: auto;
		scrollbar-gutter: stable;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: left;
		font:
			400 13px/20px Roboto,
			sans-serif;
	}
	th,
	td {
		padding: 8px 6px;
		border-bottom: 1px solid var(--mg-line-subtle, #414141);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	th {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--mg-overlay, #262626);
		font-weight: 500;
		color: var(--mg-fg-secondary, #aaa);
	}
	tr.active td {
		background: var(--mg-control-selected, #373737);
	}
	.match-link {
		color: inherit;
		background: transparent;
		text-decoration: underline;
		text-underline-offset: 3px;
		font-weight: 500;
		min-height: 24px;
		min-width: 32px;
	}
	.match-link:focus-visible,
	.queue-scroll:focus-visible {
		outline: 2px solid var(--mg-line-accent, #b59aff);
		outline-offset: -2px;
	}
	@media (max-width: 1100px) {
		.validation-grid.desktop {
			grid-template-columns: minmax(0, 1fr);
		}
		.queue-scroll {
			max-height: 38dvh;
		}
	}
</style>
