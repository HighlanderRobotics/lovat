<script lang="ts">
	import Glyph from '#lib/components/Icon.svelte';
	import {
		Button,
		SearchField,
		Select,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { EventSchedule } from '#lib/data/model.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import { isTauri } from '#lib/config.ts';
	import {
		eventYear,
		filterHistoryEvents,
		providerLinks,
		playoffRows,
		type HistoryEvent,
	} from './model.ts';
	import { loadSeasonHistory } from './data.ts';
	import DistrictPointsPanel from './DistrictPointsPanel.svelte';

	let { session, onaction, desktop = false }: FeaturePageProps = $props();
	const currentYear = new Date().getFullYear();
	const years = Array.from(
		{ length: Math.max(1, currentYear + 2 - 1992) },
		(_, index) => {
			const year = String(currentYear + 1 - index);
			return { value: year, label: year };
		},
	);
	let season = $state('');
	const year = $derived(
		Number(season) || eventYear(session.event?.id ?? '') || currentYear,
	);
	let query = $state('');
	let ownOnly = $state(false);
	let selectedKey = $state('');
	let events = $state<HistoryEvent[]>([]);
	let catalogLoading = $state(false);
	let catalogError = $state('');
	let catalogRetry = $state(0);
	let schedule = $state<EventSchedule | null>(null);
	let scheduleLoading = $state(false);
	let scheduleError = $state('');
	let scheduleRetry = $state(0);
	let team = $state('');
	let linkError = $state(false);
	const accountContext = $derived(
		JSON.stringify([
			session.data.kind,
			session.user?.email,
			session.user?.team,
			session.dataRevision,
		]),
	);
	const list = $derived(filterHistoryEvents(events, query, ownOnly));
	const selected = $derived(
		list.find((event) => event.key === selectedKey) ?? list[0],
	);
	const publicLinks = $derived(selected ? providerLinks(selected) : []);
	const playoffs = $derived(
		schedule && selected && schedule.eventId === selected.key
			? playoffRows(schedule, selected.key, team)
			: null,
	);
	function matchingTeam(number: number | null) {
		return !team.trim() || String(number) === team.trim();
	}
	const awards = $derived(
		selected?.awards?.filter(
			(award) =>
				!team.trim() ||
				award.recipients.some((recipient) =>
					matchingTeam(recipient.teamNumber),
				),
		),
	);
	const alliances = $derived(
		selected?.alliances
			?.map((alliance, index) => ({ ...alliance, index: index + 1 }))
			.filter(
				(alliance) =>
					!team.trim() ||
					[...alliance.teams, alliance.backup?.in, alliance.backup?.out].some(
						(number) => String(number) === team.trim(),
					),
			),
	);
	const ranks = $derived(
		selected?.rankings
			?.filter((rank) => matchingTeam(rank.teamNumber))
			.slice()
			.sort((a, b) => a.rank - b.rank),
	);
	$effect(() => {
		const requestYear = year;
		const context = accountContext;
		const retry = catalogRetry;
		let active = true;
		untrack(() => {
			events = [];
			selectedKey = '';
			team = '';
			catalogError = '';
			catalogLoading = true;
			const currentEvent = session.event?.id;
			const stillCurrent = () =>
				active &&
				accountContext === context &&
				year === requestYear &&
				catalogRetry === retry;
			void loadSeasonHistory(session.data, requestYear, stillCurrent)
				.then((result) => {
					if (!stillCurrent()) return;
					events = result;
					selectedKey = result.some((event) => event.key === currentEvent)
						? currentEvent!
						: '';
				})
				.catch((error) => {
					if (stillCurrent())
						catalogError =
							error instanceof Error
								? error.message
								: 'Event history is unavailable.';
				})
				.finally(() => {
					if (stillCurrent()) catalogLoading = false;
				});
		});
		return () => {
			active = false;
		};
	});
	$effect(() => {
		const id = selected?.key;
		const context = accountContext;
		const retry = scheduleRetry;
		let active = true;
		untrack(() => {
			schedule = null;
			scheduleError = '';
			linkError = false;
			if (!id) {
				scheduleLoading = false;
				return;
			}
			scheduleLoading = true;
			const stillCurrent = () =>
				active &&
				selected?.key === id &&
				accountContext === context &&
				scheduleRetry === retry;
			void session.data
				.listSchedule(id)
				.then((result) => {
					if (result.eventId !== id)
						throw new Error('Mismatched event schedule.');
					if (stillCurrent()) schedule = result;
				})
				.catch(() => {
					if (stillCurrent())
						scheduleError =
							'Stored match results are not available to this session.';
				})
				.finally(() => {
					if (stillCurrent()) scheduleLoading = false;
				});
		});
		return () => {
			active = false;
		};
	});
	async function openLink(url: string) {
		linkError = false;
		try {
			if (isTauri) {
				const { openUrl } = await import('@tauri-apps/plugin-opener');
				await openUrl(url);
			} else window.open(url, '_blank', 'noopener,noreferrer');
		} catch {
			linkError = true;
		}
	}
	const dash = '—';
</script>

<Page
	title="Event history"
	large={desktop}
	titleRowActions={desktop}
	back={() => onaction({ type: 'navigation.back' })}
>
	{#snippet actions()}<Button
			variant="secondary"
			disabled={catalogLoading}
			onclick={() => catalogRetry++}>Refresh catalog</Button
		>{/snippet}
	<section class="history">
		<div class="toolbar">
			<Select
				label="Season"
				items={years}
				bind:value={
					() => String(year),
					(value) => {
						season = value ?? '';
						query = '';
					}
				}
			/>
			<SearchField
				label="Search history"
				placeholder="Event, location or key"
				bind:value={query}
			/>
			<Button variant="secondary" onclick={() => (ownOnly = !ownOnly)}
				>{ownOnly ? 'My team only' : 'All events'}</Button
			>
		</div>
		<p class="notice">
			Browse archived event results without changing your active tournament.{session
				.data.kind === 'mock'
				? ' Demo catalog only; authoritative award and district data unavailable.'
				: ' Results are official snapshots imported into Lovat.'}
		</p>
		{#if catalogLoading}<p role="status">Loading season catalog…</p>
		{:else if catalogError}<p role="alert">{catalogError}</p>
			<Button onclick={() => catalogRetry++}>Retry catalog</Button>
		{:else}
			<div class="layout">
				<section class="event-list" aria-label="Historical events">
					<div class="heading">
						<h2>Events</h2>
						<small>{list.length} of {events.length}</small>
					</div>
					{#each list as event (event.key)}
						<button
							class="event-row"
							aria-pressed={selected?.key === event.key}
							onclick={() => {
								selectedKey = event.key;
								team = '';
							}}
						>
							<b>{event.name}</b>
							<small
								>{event.startDate ?? 'Date unknown'} · {event.key}{event.isParticipant
									? ' · My team'
									: ''}</small
							>
						</button>
					{:else}<p>No events match this season and filter.</p>{/each}
				</section>
				{#if selected}
					<section class="detail" aria-label="Historical event details">
						<div class="heading">
							<div>
								<h2>{selected.name}</h2>
								<small
									>{selected.key} · {selected.location ??
										'Location unavailable'}</small
								>
							</div>
						</div>
						<div class="facts">
							<div>
								<small>Dates</small><b
									>{selected.startDate ?? dash}{selected.endDate
										? ' – ' + selected.endDate
										: ''}</b
								>
							</div>
							<div>
								<small>Official update</small><b
									>{selected.officialUpdatedAt
										? new Date(selected.officialUpdatedAt).toLocaleDateString()
										: 'Unavailable'}</b
								>
							</div>
							<div>
								<small>District</small><b
									>{selected.districtKey ?? 'Unavailable'}</b
								>
							</div>
						</div>
						{#if publicLinks.length}<div class="links">
								{#each publicLinks as link (link.url)}<Button
										variant="secondary"
										onclick={() => openLink(link.url)}
										>{link.label}
										<Glyph name="external_link" size={16} /></Button
									>{/each}
							</div>{/if}
						{#if linkError}<p role="alert">
								Could not open the provider link.
							</p>{/if}
						<SearchField
							label="Filter event evidence by team"
							placeholder="Exact team number"
							bind:value={team}
						/>
						<section class="panel" aria-label="Awards">
							<h3>Awards</h3>
							{#if selected.awards === null}<p>
									Official awards snapshot has not been imported or is
									unavailable.
								</p>
							{:else if !selected.awards.length}<p>
									The stored awards snapshot is empty.
								</p>
							{:else if !awards?.length}<p>No awards match this team.</p>
							{:else}
								{#each awards as award, index (index)}
									<div class="award">
										<b>{award.name}</b><span
											>{award.recipients
												.map((recipient) =>
													[
														recipient.teamNumber
															? '#' + recipient.teamNumber
															: '',
														recipient.name ?? '',
													]
														.filter(Boolean)
														.join(' · '),
												)
												.filter(Boolean)
												.join(', ') || 'Recipients unavailable'}</span
										>
									</div>
								{/each}
							{/if}
						</section>
						<section class="panel" aria-label="Official alliance selections">
							<h3>Alliance selections</h3>
							{#if selected.alliances === null}<p>
									Alliance-selection snapshot has not been imported or is
									unavailable.
								</p>
							{:else if !selected.alliances.length}<p>
									The stored alliance-selection snapshot is empty.
								</p>
							{:else if !alliances?.length}<p>No selections match this team.</p>
							{:else}{#each alliances as alliance (alliance.index)}
									<div class="award">
										<b>Alliance {alliance.index}</b><span
											>{#each alliance.teams as number, i}{#if i > 0}
													<Glyph name="arrow_right" size={14} />
												{/if}{number}{:else}Teams unavailable{/each}{alliance.backup
												? ' · Backup ' +
													alliance.backup.in +
													' replaced ' +
													alliance.backup.out
												: ''}</span
										>
									</div>
								{/each}{/if}
						</section>
						<section class="panel" aria-label="Playoff results">
							<h3>Playoff results</h3>
							{#if scheduleLoading}<p role="status">Loading match results…</p>
							{:else if scheduleError}<p role="alert">{scheduleError}</p>
								<Button variant="secondary" onclick={() => scheduleRetry++}
									>Retry matches</Button
								>
							{:else if !playoffs?.length}<p>
									{team.trim()
										? 'No stored playoff matches for this team.'
										: 'No playoff matches in the stored schedule.'}
								</p>
							{:else}<div class="table-wrap">
									<table>
										<thead
											><tr
												><th>Match</th><th>Blue teams</th><th>Blue</th><th
													>Red</th
												><th>Red teams</th><th>Status</th></tr
											></thead
										>
										<tbody
											>{#each playoffs as match (match.key)}<tr>
													<td>{match.label}</td><td class="blue"
														>{match.blue.join(', ') || dash}</td
													><td>{match.blueScore ?? dash}</td><td
														>{match.redScore ?? dash}</td
													><td class="red">{match.red.join(', ') || dash}</td
													><td>{match.status}</td>
												</tr>{/each}</tbody
										>
									</table>
								</div>{/if}
							<small
								>Match scores are shown only when final and known. Scores alone
								do not establish playoff advancement.</small
							>
						</section>
						<section class="panel" aria-label="Official qualification rankings">
							<div class="heading">
								<h3>Qualification rankings</h3>
								<small
									>{selected.rankingsUpdatedAt
										? new Date(selected.rankingsUpdatedAt).toLocaleDateString()
										: ''}</small
								>
							</div>
							{#if selected.rankings === null}<p>
									Official ranking snapshot has not been imported or is
									unavailable.
								</p>
							{:else if !selected.rankings.length}<p>
									The stored ranking snapshot is empty.
								</p>
							{:else if !ranks?.length}<p>No ranking for this team.</p>
							{:else}<div class="table-wrap">
									<table>
										<thead
											><tr
												><th>Rank</th><th>Team</th><th>Played</th><th>W–L–T</th
												></tr
											></thead
										>
										<tbody
											>{#each ranks as item (item.teamNumber)}<tr
													><td>{item.rank}</td><td>{item.teamNumber}</td><td
														>{item.matchesPlayed}</td
													><td
														>{item.record
															? [
																	item.record.wins,
																	item.record.losses,
																	item.record.ties,
																].join('–')
															: dash}</td
													></tr
												>{/each}</tbody
										>
									</table>
								</div>{/if}
						</section>
						<section
							class="panel"
							aria-label="District points and qualification"
						>
							<DistrictPointsPanel
								{selected}
								context={accountContext}
								mock={session.data.kind === 'mock'}
								{team}
							/>
						</section>
					</section>
				{/if}
			</div>
		{/if}
	</section>
</Page>

<style>
	.history {
		display: grid;
		gap: 12px;
	}
	.toolbar {
		display: grid;
		grid-template-columns: minmax(100px, 140px) minmax(140px, 1fr) auto;
		align-items: end;
		gap: 10px;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(200px, 1fr) minmax(0, 2.4fr);
		align-items: start;
		gap: 14px;
	}
	.event-list,
	.detail {
		display: grid;
		gap: 9px;
		min-width: 0;
	}
	.event-list {
		max-height: min(72vh, 650px);
		overflow: auto;
		padding-right: 5px;
	}
	.heading {
		display: flex;
		justify-content: space-between;
		gap: 10px;
		align-items: center;
	}
	h2,
	h3 {
		margin: 0;
	}
	.heading small,
	.event-row small,
	.facts small,
	.panel small,
	p {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
		margin: 0;
	}
	.event-row {
		text-align: start;
		display: grid;
		gap: 3px;
		padding: 10px;
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #252525);
		color: inherit;
		border-radius: 8px;
	}
	.event-row[aria-pressed='true'] {
		border-color: var(--mg-primary, #b59aff);
	}
	.event-row b {
		overflow-wrap: anywhere;
		font-size: 14px;
	}
	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
		gap: 10px;
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #252525);
		padding: 12px;
		border-radius: 9px;
	}
	.facts div {
		display: grid;
		gap: 4px;
	}
	.facts b {
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.panel {
		display: grid;
		gap: 8px;
		padding: 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		background: var(--mg-surface, #252525);
	}
	.panel h3 {
		font-size: 16px;
	}
	.award {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 10px;
		border-top: 1px solid var(--mg-line-subtle, #424242);
		padding-block: 8px;
		font-size: 12px;
		overflow-wrap: anywhere;
	}
	.award span {
		color: var(--mg-fg-secondary, #b7b7b7);
		text-align: end;
	}
	.table-wrap {
		overflow: auto;
		max-height: 400px;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	th {
		text-align: start;
		color: var(--mg-fg-secondary, #b7b7b7);
		position: sticky;
		top: 0;
		background: var(--mg-surface, #252525);
	}
	th,
	td {
		padding: 8px 5px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	.blue {
		color: #aebeff;
	}
	.red {
		color: #f6a19c;
	}
	@media (max-width: 780px) {
		.layout {
			grid-template-columns: 1fr;
		}
		.event-list {
			max-height: 280px;
		}
		.toolbar {
			grid-template-columns: 1fr 2fr;
		}
	}
</style>
