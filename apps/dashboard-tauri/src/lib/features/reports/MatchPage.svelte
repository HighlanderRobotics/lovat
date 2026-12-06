<script lang="ts">
	import { motionDuration } from '#lib/shared/motion/duration.ts';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { matchAnalysis, type MatchMetric } from './matchAnalysis.ts';
	import { officialMatchScores } from '#lib/features/team-lookup/public-results.ts';
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import {
		getScoutReportsByLongMatchKey,
		type MinimalScoutReportInfo,
	} from '#lib/api/endpoints.ts';
	let { session, route, onaction }: FeaturePageProps = $props();
	const key = $derived(
		(page.shallow?.url ?? page.url).searchParams.get('match') ?? '',
	);
	let match = $state<ScheduledMatch>(),
		reports = $state<Record<number, MinimalScoutReportInfo[]>>({}),
		error = $state(''),
		loading = $state(false),
		alliance = $state<'red' | 'blue'>('blue'),
		expanded = $state<number | null>(null),
		metrics = $state<Record<number, Record<string, MatchMetric>>>({});
	let generation = 0;
	async function load() {
		const id = ++generation;
		match = undefined;
		reports = {};
		metrics = {};
		loading = true;
		error = '';
		try {
			if (!session.event) throw new Error('Select an event first.');
			const schedule = await session.data.listSchedule(session.event.id);
			if (id !== generation) return;
			match =
				schedule.matches.find((m) => m.key === key) ??
				schedule.matches.find((m) => String(m.number) === key);
			if (!match)
				throw new Error('This match is not in the selected event schedule.');
			if (session.data.kind === 'api') {
				const analysis = matchAnalysis(
					[...match.red, ...match.blue],
					match.key,
					session.event.id,
				).catch((e) => {
					if (id === generation)
						error = e instanceof Error ? e.message : 'Match data unavailable.';
					return {};
				});
				const result = await Promise.allSettled(
					[...match.red, ...match.blue].map(
						async (team, index) =>
							[
								team,
								await getScoutReportsByLongMatchKey(`${match!.key}_${index}`),
							] as const,
					),
				);
				try {
					const rows = await analysis;
					if (id === generation) metrics = rows;
				} catch (e) {
					if (id === generation)
						error = e instanceof Error ? e.message : 'Match data unavailable.';
				}
				if (id !== generation) return;
				reports = Object.fromEntries(
					result.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])),
				);
				if (result.some((r) => r.status === 'rejected'))
					error = 'Some team reports could not be loaded.';
			}
		} catch (e) {
			if (id === generation)
				error = e instanceof Error ? e.message : 'Match unavailable.';
		} finally {
			if (id === generation) loading = false;
		}
	}
	$effect(() => {
		const context = key + session.event?.id + session.dataRevision;
		untrack(() => {
			alliance = route.endsWith('.red') ? 'red' : 'blue';
			void load();
		});
		return () => {
			generation++;
		};
	});
	const stations = $derived(
		match ? (alliance === 'red' ? match.redStations : match.blueStations) : [],
	);
	function raw(report: string, team: number) {
		onaction({
			type: 'navigation.open',
			route: 'raw.overview',
			params: { report, team: String(team), match: match!.key },
		});
	}
</script>

<div class="alliance-wash" class:red={alliance === 'red'} aria-hidden="true">
	<div class="blue-wash"></div>
	<div class="red-wash"></div>
</div>
<Page
	title={`${session.event?.name ?? 'Event'} · ${match?.label ?? 'Match'}`}
	back={() => onaction({ type: 'navigation.back' })}
>
	{#if loading}<p role="status">Loading match…</p>{/if}{#if error}<p
			class="notice danger"
			role="alert"
		>
			{error}
		</p>
		<Button variant="secondary" onclick={load}>Retry</Button>{/if}
	{#if match}{@const official = officialMatchScores(
			session.event!.id,
			match.number,
			match.level,
		)}
		<div class="match-score" aria-label="Official score">
			{match.scores?.red.score != null && match.scores?.blue.score != null
				? `${match.scores.red.score} - ${match.scores.blue.score}`
				: official
					? `${official.red} - ${official.blue}`
					: '— - —'}
		</div>
		<div class="tabs" role="tablist" aria-label="Alliance">
			{#each ['red', 'blue'] as color}<button
					role="tab"
					aria-selected={alliance === color}
					onclick={() => (alliance = color as typeof alliance)}
					>{color === 'red' ? 'Red' : 'Blue'}</button
				>{/each}
		</div>
		<h2>Fuel Scored</h2>
		{#key alliance}<div
				class="alliance-content"
				in:fly={{
					x: alliance === 'blue' ? 18 : -18,
					duration: motionDuration(180),
				}}
			>
				{#each stations as slot, i}{@const team = session.roster?.find(
						(t) => t.number === slot.team,
					) ?? { number: slot.team, name: 'Team', branding: {} }}
					<div class="match-team" use:teamColor={team.number}>
						<button
							class="list-row"
							aria-expanded={expanded === slot.team}
							onclick={() =>
								(expanded = expanded === slot.team ? null : slot.team)}
						>
							{#if team.branding.logo}<img
									src={team.branding.logo}
									width="38"
									height="38"
									alt=""
								/>{/if}<span class="identity"
								><strong>{team.number}</strong><small
									>{(reports[slot.team]?.length ?? 0) ||
										(slot.submitted ? 1 : 0)} reports</small
								></span
							><strong class="team-score"
								>{metrics[slot.team]?.totalFuelOutputted?.value != null
									? Math.round(
											Number(metrics[slot.team].totalFuelOutputted.value) -
												Number(metrics[slot.team].totalBallsFed?.value ?? 0),
										)
									: '—'}<img
									src="/design-assets/27b7f.svg"
									style:transform={expanded === slot.team
										? 'rotate(90deg)'
										: 'none'}
									width="16"
									height="16"
									alt=""
								/></strong
							></button
						>{#if expanded === slot.team}
							<Button
								variant="tertiary"
								onclick={() =>
									onaction({
										type: 'navigation.open',
										route: 'lookup.overview',
										params: { team: String(team.number) },
									})}>Open team lookup</Button
							>
							{#if session.data.kind === 'mock'}{#if slot.submitted}<button
										class="list-row"
										onclick={() =>
											raw(
												`${match!.key}:${alliance === 'red' ? i : i + 3}:0`,
												slot.team,
											)}>{slot.scouter ?? 'Scouter'} · Submitted</button
									>{:else}<p class="notice">No report submitted.</p>{/if}
							{:else}{#each reports[slot.team] ?? [] as report}<button
										class="list-row"
										onclick={() => raw(report.uuid, slot.team)}
										>{report.scout.name} · Open report</button
									>{:else}<p class="notice">
										No readable reports.
									</p>{/each}{/if}{/if}
					</div>{/each}
			</div>{/key}
		<Button
			variant="secondary"
			onclick={() => {
				session.strategy.slots = [...match!.red, ...match!.blue];
				onaction({ type: 'navigation.open', route: 'strategy.predictor' });
			}}>Predict this match</Button
		>
	{:else if !loading}<EmptyState
			title="Match not found"
			body="Open a match from the selected event's schedule."
		/>{/if}
</Page>

<style>
	.match-team > .list-row > img {
		background: var(--team-primary, #292929);
		padding: 7px;
		border-radius: 4px;
		object-fit: contain;
	}
	.alliance-wash {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: #1f1f1f;
	}
	.blue-wash,
	.red-wash {
		position: absolute;
		inset: 0;
		transition: opacity 240ms ease;
	}
	.blue-wash {
		background: linear-gradient(270deg, #2c3da1, transparent);
		opacity: 1;
	}
	.red-wash {
		background: linear-gradient(270deg, #a12c36, transparent);
		opacity: 0;
	}
	.alliance-wash.red .blue-wash {
		opacity: 0;
	}
	.alliance-wash.red .red-wash {
		opacity: 1;
	}
	:global(.workspace-page:has(.alliance-content)) {
		background: transparent;
	}
	.alliance-content {
		position: relative;
	}
	.team-score img {
		transition: transform 160ms ease;
	}
	@media (prefers-reduced-motion: reduce) {
		.blue-wash,
		.red-wash,
		.team-score img {
			transition: none;
		}
	}

	.match-score {
		border: 1px solid #666;
		border-radius: 7px;
		padding: 5px;
		min-height: 41px;
		text-align: center;
		font:
			500 28px/31px Heebo,
			sans-serif;
		margin: 7px -3px 10px;
		background: #292929;
	}
	h2 {
		margin: 10px 0;
		font:
			500 20px/32px Heebo,
			sans-serif;
	}
	.match-team {
		border: 1px solid #424242;
		background: #262626;
		border-radius: 7px;
		margin: 10px 0;
		overflow: hidden;
	}
	.match-team > .list-row {
		min-height: 52px;
		padding: 6px;
		gap: 7px;
	}
	.identity {
		flex: 1;
		display: grid;
	}
	.identity strong {
		font:
			500 16px/20px Heebo,
			sans-serif;
	}
	.identity small {
		font:
			400 12px/15px Heebo,
			sans-serif;
	}
	.team-score {
		display: flex;
		gap: 6px;
		align-items: center;
		font:
			500 24px/32px Heebo,
			sans-serif;
	}

	.tabs {
		display: flex;
		gap: 8px;
	}
	.tabs button {
		min-height: 36px;
		flex: 1;
		background: transparent;
		color: #b8b8b8;
		border-radius: 8px;
		text-transform: capitalize;
	}
	.tabs [aria-selected='true'] {
		background: #424242;
		color: #e6e6e6;
	}
</style>
