<script lang="ts">
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import {
		Button,
		EmptyState,
		TextArea,
		Dialog,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import TeamIdentity from '#lib/shared/components/TeamIdentity.svelte';
	import { metricCategories, breakdowns, formatMetric } from '#lib/metrics.ts';
	import {
		categoryMetricsQuery,
		breakdownMetricsQuery,
		notesQuery,
		metricDetailsQuery,
		breakdownDetailsQuery,
		updateNote,
		type CategoryMetrics,
		type BreakdownMetrics,
		type Note,
		type MetricDetails,
		type BreakdownDetailsReport,
	} from '#lib/api/endpoints.ts';
	let { session, route, onaction }: FeaturePageProps = $props();
	const params = $derived((page.shallow?.url ?? page.url).searchParams),
		number = $derived(Number(params.get('team') ?? session.teamLookup.team)),
		item = $derived(params.get('item') ?? ''),
		team = $derived(
			session.roster?.find((t) => t.number === number) ?? {
				number,
				name: 'Team',
				branding: {},
			},
		);
	let section = $state('Data'),
		tab = $state('Metrics'),
		metrics = $state<CategoryMetrics>({}),
		breakdown = $state<BreakdownMetrics>({}),
		notes = $state<Note[]>([]),
		details = $state<MetricDetails>(),
		segments = $state<BreakdownDetailsReport[]>([]),
		loading = $state(false),
		error = $state(''),
		editing = $state<Note>(),
		body = $state(''),
		saving = $state(false);
	let generation = 0;
	const metric = $derived(
		metricCategories.flatMap((c) => c.metrics).find((m) => m.path === item),
	);
	async function load() {
		const id = ++generation;
		metrics = {};
		breakdown = {};
		notes = [];
		details = undefined;
		segments = [];
		error = '';
		loading = true;
		try {
			if (!Number.isSafeInteger(number) || number <= 0)
				throw new Error('Choose a valid team.');
			if (route === 'lookup.metric') {
				const result = await metricDetailsQuery(number, item).fn();
				if (id === generation) details = result;
			} else if (route === 'lookup.breakdown') {
				const result = await breakdownDetailsQuery(number, item).fn();
				if (id === generation) segments = result;
			} else {
				const results = await Promise.allSettled([
					categoryMetricsQuery(number).fn(),
					breakdownMetricsQuery(number).fn(),
					notesQuery(number).fn(),
				]);
				if (id !== generation) return;
				if (results[0].status === 'fulfilled') metrics = results[0].value;
				if (results[1].status === 'fulfilled') breakdown = results[1].value;
				if (results[2].status === 'fulfilled') notes = results[2].value;
				error = results
					.flatMap((r) =>
						r.status === 'rejected'
							? [
									r.reason instanceof Error
										? r.reason.message
										: 'Some analysis is unavailable.',
								]
							: [],
					)
					.join(' ');
			}
		} catch (e) {
			if (id === generation)
				error = e instanceof Error ? e.message : 'Analysis unavailable.';
		} finally {
			if (id === generation) loading = false;
		}
	}
	$effect(() => {
		const key = number + ':' + route + ':' + item + ':' + session.dataRevision;
		untrack(() => void load());
		return () => {
			generation++;
		};
	});
	function detail(path: string, kind: 'metric' | 'breakdown') {
		onaction({
			type: 'navigation.open',
			route: kind === 'metric' ? 'lookup.metric' : 'lookup.breakdown',
			params: { team: String(number), item: path },
		});
	}
	function value(path: string) {
		if (path in metrics) return metrics[path];
		for (const category of Object.values(metrics))
			if (category && typeof category === 'object' && path in category)
				return (category as Record<string, unknown>)[path];
		return undefined;
	}
	function match(key: string) {
		onaction({
			type: 'navigation.open',
			route: 'match.post.blue',
			params: { match: key },
		});
	}
</script>

<Page
	title={metric?.localizedName ??
		(route === 'lookup.breakdown' ? 'Breakdown Details' : 'Team Lookup')}
	back={() => onaction({ type: 'navigation.back' })}
>
	<div class="team"><TeamIdentity {team} /></div>
	<p class="notice">
		Analysis uses your saved data sources. Missing values are shown as —.
	</p>
	{#if error}<p class="notice danger" role="alert">{error}</p>
		<Button variant="secondary" onclick={load}>Retry</Button
		>{/if}{#if loading}<p role="status">Loading analysis…</p>{/if}
	{#if route === 'lookup.metric'}
		{#if details}<div class="card">
				<strong
					>{metric
						? formatMetric(metric, details.result)
						: String(details.result ?? '—')}</strong
				><small> · Current result</small>
			</div>
			{#if details.hasAll}<p class="notice">
					All teams: {metric
						? formatMetric(metric, details.all)
						: String(details.all ?? '—')}
				</p>{/if}{#if details.hasDifference}<p class="notice">
					Difference: {details.difference ?? '—'}
				</p>{/if}{#each details.array as row}<button
					class="list-row"
					onclick={() => match(row.match.toMediumKey())}
					><span class="text"
						><strong>{row.match.getLocalizedDescription()}</strong><small
							>{row.tournamentName}</small
						></span
					><span>{row.dataPoint ?? '—'}</span></button
				>{:else}<EmptyState
					title="No match data"
					body="No eligible reports provide this metric."
				/>{/each}{/if}
	{:else if route === 'lookup.breakdown'}
		{#each segments as row}<button
				class="list-row"
				onclick={() => match(row.match.toMediumKey())}
				><span class="text"
					><strong>{row.segmentPath}</strong><small
						>{row.match.getLocalizedDescription()} · {row.scouterName ??
							'Unknown scouter'} · Source {row.sourceTeam}</small
					></span
				></button
			>{:else}<EmptyState
				title="No breakdown data"
				body="No eligible reports provide this breakdown."
			/>{/each}
	{:else}
		<div class="tabs" role="tablist" aria-label="Team sections">
			{#each ['Overview', 'Data', 'Matches'] as name}<button
					role="tab"
					aria-selected={section === name}
					onclick={() => (section = name)}>{name}</button
				>{/each}
		</div>
		{#if section === 'Matches'}<Button
				onclick={() =>
					onaction({
						type: 'navigation.open',
						route: 'scouting.matches.team',
						params: { team: String(number) },
					})}>View event matches</Button
			>
		{:else}<div class="tabs" role="tablist" aria-label="Analysis tabs">
				{#each ['Metrics', 'Breakdowns', 'Notes'] as name}<button
						role="tab"
						aria-selected={tab === name}
						onclick={() => (tab = name)}>{name}</button
					>{/each}
			</div>
			{#if tab === 'Metrics'}{#each metricCategories as category}<h2>
						{category.localizedName}
					</h2>
					<div class="metrics">
						{#each category.metrics.filter((m) => !m.hideOverview) as metric}<button
								class="stat"
								onclick={() => detail(metric.path, 'metric')}
								><strong>{formatMetric(metric, value(metric.path))}</strong
								><small>{metric.abbreviatedLocalizedName}</small></button
							>{/each}
					</div>{/each}
			{:else if tab === 'Breakdowns'}{#each breakdowns as definition}<h2>
						{definition.localizedName}
					</h2>
					<button
						class="list-row card"
						onclick={() => detail(definition.path, 'breakdown')}
						><span class="text"
							>{#each definition.segments as segment}<span
									>{segment.localizedNameSingular}: {breakdown[
										definition.path
									]?.[segment.path] ?? '—'}</span
								>{/each}</span
						><span aria-hidden="true">›</span></button
					>{/each}
			{:else}{#each notes as note}<div class="card">
						<p>{note.body}</p>
						<small
							>{note.matchIdentity.getLocalizedDescription()} · {note.author ??
								'Unknown author'}</small
						>{#if note.uuid && session.user?.role === 'admin' && note.type === 'note'}<Button
								variant="tertiary"
								onclick={() => {
									editing = note;
									body = note.body;
								}}>Edit note</Button
							>{/if}
					</div>{:else}<EmptyState
						title="No notes"
						body="No eligible scouting notes are available for this team."
					/>{/each}{/if}
		{/if}
	{/if}
</Page>
<Dialog
	open={!!editing}
	onclose={() => (editing = undefined)}
	title="Edit scouting note"
	><TextArea label="Note" bind:value={body} />{#snippet actions()}<Button
			variant="tertiary"
			disabled={saving}
			onclick={() => (editing = undefined)}>Cancel</Button
		><Button
			disabled={saving || !body.trim()}
			onclick={async () => {
				if (!editing?.uuid || session.user?.role !== 'admin') return;
				saving = true;
				try {
					await updateNote(editing.uuid, body);
					editing.body = body;
					editing = undefined;
				} catch (e) {
					error = e instanceof Error ? e.message : 'Could not update note.';
				} finally {
					saving = false;
				}
			}}>Save</Button
		>{/snippet}</Dialog
>

<style>
	.team {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.tabs {
		display: flex;
		gap: 4px;
		margin: 14px 0;
	}
	.tabs button {
		flex: 1;
		min-height: 36px;
		background: transparent;
		color: #b8b8b8;
		border-radius: 8px;
	}
	.tabs [aria-selected='true'] {
		background: #424242;
		color: #e6e6e6;
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.stat {
		border: 1px solid #424242;
		background: #292929;
		color: inherit;
		border-radius: 8px;
		padding: 10px 4px;
		display: grid;
		gap: 6px;
		text-align: center;
	}
	.stat strong {
		font-weight: 400;
		font-size: 17px;
	}
	.stat small {
		font-size: 12px;
	}
</style>
