<script lang="ts">
	import { toast } from '#lib/toast.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { robotRoleNames } from '#lib/models/types.ts';
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { Button, IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import DesktopReportBody from './DesktopReportBody.svelte';
	import ReportReviewDialog from './review/ReportReviewDialog.svelte';
	import {
		getScoutReportAnalysis,
		getScoutReportsByLongMatchKey,
		type MinimalScoutReportInfo,
		getEventsForScoutReport,
		getScoutReportFlag,
		setScoutReportFlag,
	} from '#lib/api/endpoints.ts';
	import {
		describeEvent,
		autoClimbNames,
		endgameClimbNames,
		type SingleScoutReportAnalysis,
		type ScoutReportEvent,
	} from '#lib/models/scoutReport.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const params = $derived((page.shallow?.url ?? page.url).searchParams);
	const id = $derived(params.get('report') ?? '');
	const team = $derived(params.get('team') ?? '');
	const matchKey = $derived(params.get('match') ?? '');
	const qualified = $derived(/_qm(\d+)$/.exec(matchKey)?.[1]);
	const matchLabel = $derived(
		session.schedule?.eventId === session.event?.id
			? (session.schedule?.matches.find((match) => match.key === matchKey)
					?.label ?? (qualified ? `Q${qualified}` : ''))
			: qualified
				? `Q${qualified}`
				: '',
	);
	let metadata = $state<MinimalScoutReportInfo>();
	let analysis = $state<SingleScoutReportAnalysis>(),
		events = $state<ScoutReportEvent[]>([]),
		error = $state(''),
		loading = $state(false),
		flagged = $state<boolean>(),
		flagSaving = $state(false);
	let generation = 0;
	const partition = $derived(`${session.user?.team}:${session.user?.email}`);
	let reviewOpen = $state(false);
	const reviewContext = $derived(partition + ':' + session.dataRevision);
	$effect(() => {
		id;
		reviewContext;
		reviewOpen = false;
	});
	async function load() {
		const request = ++generation;
		analysis = undefined;
		events = [];
		error = '';
		loading = true;
		try {
			if (!id)
				throw new Error(
					'Choose a report from the match or scouting response list.',
				);
			if (session.data.kind === 'mock') {
				// Coverage fixtures contain assignment/submission evidence, but no captured metrics.
				error =
					'This demo report confirms a submission. Its scoring metrics and capture timeline are not included in the demo dataset.';
			} else {
				void getScoutReportFlag(id)
					.then((value) => {
						if (request === generation) flagged = value;
					})
					.catch(() => {});
				const result = await Promise.allSettled([
					getScoutReportAnalysis(id),
					getEventsForScoutReport(id),
				]);
				if (request !== generation) return;
				if (result[0].status === 'fulfilled') analysis = result[0].value;
				if (result[1].status === 'fulfilled') events = result[1].value;
				error = result
					.filter((r) => r.status === 'rejected')
					.map((r) =>
						(r as PromiseRejectedResult).reason instanceof Error
							? (r as PromiseRejectedResult).reason.message
							: 'Report data unavailable.',
					)
					.join(' ');
			}
		} catch (e) {
			if (request === generation)
				error = e instanceof Error ? e.message : 'Report unavailable.';
		} finally {
			if (request === generation) loading = false;
		}
	}
	$effect(() => {
		const key = id + session.dataRevision;
		untrack(() => {
			flagged =
				session.data.kind === 'mock'
					? loadDraft(partition, `report-flag:${id}`, false)
					: undefined;
			void load();
		});
		return () => {
			generation++;
		};
	});
	async function toggleFlag() {
		const report = id;
		const next = !flagged;
		flagSaving = true;
		try {
			if (session.data.kind === 'mock') {
				const warning = saveDraft(partition, `report-flag:${report}`, next);
				if (warning) throw new Error(warning);
				flagged = next;
			} else {
				const saved = await setScoutReportFlag(report, next);
				if (id === report) flagged = saved;
			}
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : 'Could not save report flag.',
			);
		} finally {
			flagSaving = false;
		}
	}
	$effect(() => {
		const report = id,
			key = matchKey,
			hasDesktop = desktop;
		session.dataRevision;
		let active = true;
		metadata = undefined;
		if (report && key && hasDesktop && session.data.kind !== 'mock')
			void getScoutReportsByLongMatchKey(key)
				.then((items) => {
					if (active) metadata = items.find((item) => item.uuid === report);
				})
				.catch(() => {});
		return () => {
			active = false;
		};
	});
	function tab(timeline: boolean) {
		onaction({
			type: 'navigation.open',
			route: timeline ? 'raw.timeline' : 'raw.overview',
			replace: true,
			params: Object.fromEntries(params),
		});
	}
	const number = (value: unknown) =>
		typeof value === 'number' && Number.isFinite(value)
			? value.toFixed(1)
			: '—';
</script>

<Page
	title={desktop
		? `Scout report${team ? ' · ' + team : ''}${matchLabel ? ' in ' + matchLabel : ''}`
		: `${team ? team + ' · ' : ''}Scout Report`}
	back={() => onaction({ type: 'navigation.back' })}
>
	{#snippet actions()}
		{#if desktop}
			{#if session.user?.role === 'admin' && session.data.kind === 'api' && id}<Button
					variant="secondary"
					onclick={() => (reviewOpen = true)}>Review history</Button
				>{/if}
			<Button
				variant="secondary"
				disabled={!id || flagged === undefined || flagSaving}
				onclick={toggleFlag}
				>{#if flagged}<span class="flagged-icon"
						><Icon name="flag" size={18} fill /></span
					>{/if}{flagged ? 'Remove flag' : 'Flag report'}</Button
			>
		{:else}<IconButton
				variant="tertiary"
				label={flagged ? 'Remove flag' : 'Flag report'}
				aria-pressed={flagged ?? false}
				disabled={!id || flagged === undefined || flagSaving}
				onclick={toggleFlag}
				>{#snippet icon()}{#if flagged}<Icon name="flag" fill />{:else}<img
							src="/design-assets/feb58.svg"
							width="24"
							height="24"
							alt=""
						/>{/if}{/snippet}</IconButton
			>{/if}{/snippet}
	<div class="tabs" class:desktop role="tablist" aria-label="Report sections">
		{#each ['Overview', 'Timeline'] as tabName, i}<button
				role="tab"
				aria-selected={(route === 'raw.timeline') === (i === 1)}
				onclick={() => tab(i === 1)}>{tabName}</button
			>{/each}
	</div>

	{#if loading}<SkeletonRows label="Loading report" />{/if}
	{#if error}<p class="notice" role="status">{error}</p>
		<Button variant="secondary" onclick={load}>Retry</Button>{/if}
	{#if desktop}
		{#if !loading}<DesktopReportBody
				timeline={route === 'raw.timeline'}
				{analysis}
				{events}
				eventName={session.event?.name}
				{matchLabel}
				scouter={metadata?.scout.name}
				sourceTeam={metadata?.sourceTeam}
				{flagged}
			/>{/if}
	{:else if route === 'raw.timeline'}
		{#if events.length}<ol>
				{#each events
					.slice()
					.sort((a, b) => a.timestamp - b.timestamp) as event}<li>
						<time
							>{Math.floor(event.timestamp / 60000)}:{String(
								Math.floor(event.timestamp / 1000) % 60,
							).padStart(2, '0')}</time
						><span>{describeEvent(event)}</span>
					</li>{/each}
			</ol>{:else if !loading}<EmptyState
				title="No timeline available"
				body="Capture events will appear when the report provides them."
			/>{/if}
	{:else if analysis}
		{#if analysis.reliability?.startsWith('FLAGGED')}<p class="notice">
				This report is flagged and excluded from team analysis.
			</p>{/if}
		<div class="grid">
			<div class="stat">
				<strong>{number(analysis.totalPoints)}</strong><small>Score</small>
			</div>
			<div class="stat">
				<strong
					>{analysis.robotRoles.length
						? analysis.robotRoles
								.map((role) => robotRoleNames[role])
								.filter(Boolean)
								.join(', ') || '—'
						: '—'}</strong
				><small>Roles</small>
			</div>
		</div>
		{#each [{ title: 'Scoring & Feeding', rows: [['Scoring rate', analysis.scoringRate], ['Accuracy', analysis.accuracy], ['Fuel fed', analysis.ballsFed], ['Volleys', analysis.volleys]] }, { title: 'Defense', rows: [['Camping time (s)', analysis.campingDefenseTime], ['Contact time (s)', analysis.contactDefenseTime]] }, { title: 'Rating', rows: [['Driver ability /5', analysis.driverAbility], ['Defense effectiveness /5', analysis.defenseEffectiveness]] }] as section}<h2
			>
				{section.title}
			</h2>
			<div class="grid">
				{#each section.rows as [label, value]}<div class="stat">
						<strong>{number(value)}</strong><small>{label}</small>
					</div>{/each}
			</div>{/each}
		<h2>Climb</h2>
		<div class="grid">
			<div class="stat">
				<strong>{autoClimbNames[analysis.autoClimb] ?? '—'}</strong><small
					>Auto climb</small
				>
			</div>
			<div class="stat">
				<strong>{endgameClimbNames[analysis.climbResult] ?? '—'}</strong><small
					>Endgame climb</small
				>
			</div>
		</div>
		{#if analysis.notes}<h2>Notes</h2>
			<p class="card" data-copyable>{analysis.notes}</p>{/if}
		{#if analysis.robotBrokeDescription}<h2>Robot reliability</h2>
			<p class="card">{analysis.robotBrokeDescription}</p>{/if}
	{:else if !loading}<EmptyState
			title="Report metrics unavailable"
			body="No scoring values are inferred from submission status."
		/>{/if}
</Page>
{#if reviewOpen && session.user?.role === 'admin' && session.data.kind === 'api'}
	<ReportReviewDialog
		reportId={id}
		contextKey={reviewContext}
		close={() => (reviewOpen = false)}
	/>
{/if}

<style>
	.tabs.desktop button {
		flex: 0 0 auto;
		min-width: 90px;
		padding-inline: 12px;
	}
	.flagged-icon {
		color: #f6938b;
		display: inline-flex;
		margin-inline-end: 5px;
		animation: flag-in 0.18s ease-out;
	}
	@keyframes flag-in {
		from {
			transform: scale(0.65);
			opacity: 0.65;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.flagged-icon {
			animation: none;
		}
	}

	h2 {
		margin: 10px 0;
		font:
			500 20px/32px Heebo,
			sans-serif;
	}
	.tabs {
		display: flex;
		gap: 8px;
		margin-bottom: 12px;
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
	.grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}
	.stat {
		border: 1px solid #424242;
		background: #292929;
		padding: 10px 8px;
		min-height: 67px;
		border-radius: 8px;
		display: grid;
		text-align: center;
		gap: 4px;
	}
	.stat strong {
		font:
			500 18px/26px Heebo,
			sans-serif;
	}
	ol {
		list-style: none;
		padding: 0;
	}
	li {
		display: flex;
		gap: 8px;
		margin: 14px 0;
		line-height: 24px;
	}
	time {
		font-weight: 500;
		min-width: 36px;
	}
	li span {
		color: #b8b8b8;
	}
</style>
