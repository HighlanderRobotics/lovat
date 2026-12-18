<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import RefreshButton from '#lib/shared/loading/RefreshButton.svelte';
	import {
		Button,
		SegmentedControl,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import {
		getAllianceSelections,
		type AllianceSelection,
	} from '#lib/api/endpoints.ts';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	import { matchScoreboard } from '#lib/features/reports/matchScoreboard.ts';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import Page from '#lib/shared/workspace/Page.svelte';
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import TeamIdentity from '#lib/shared/components/TeamIdentity.svelte';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';

	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const bracket = $derived(route === 'alliances.bracket');
	const activeTab = $derived(bracket ? 'bracket' : 'rosters');
	const viewTabs = [
		{ value: 'rosters', label: 'Alliances' },
		{ value: 'bracket', label: 'Bracket' },
	];
	const event = $derived(session.event);
	const playoff = $derived(
		session.schedule?.eventId === event?.id
			? (session.schedule?.matches.filter(
					(match) => match.level === 'elimination',
				) ?? [])
			: [],
	);
	let alliances = $state<AllianceSelection[]>([]);
	const ours = $derived(
		event?.team != null
			? alliances.find(({ teams }) => teams.includes(event!.team!))
			: undefined,
	);
	const selectionTime = $derived(
		event?.id === session.schedule?.eventId
			? session.schedule?.breaks.find(
					({ kind }) => kind === 'alliance-selection',
				)?.startTime
			: undefined,
	);
	const allianceEmpty = $derived(
		route === 'alliances.selecting'
			? 'Alliance selection in progress'
			: selectionTime != null && selectionTime * 1000 > Date.now()
				? `Alliance selection at ${new Date(selectionTime * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
				: 'No alliances yet',
	);
	let refreshing = $state(false);
	let error = $state('');
	let generation = 0;
	let refreshingEvent: string | undefined;
	async function load(eventId: string) {
		if (refreshing && refreshingEvent === eventId) return;
		const request = ++generation;
		refreshingEvent = eventId;
		refreshing = true;
		error = '';
		const [selection, schedule] = await Promise.allSettled([
			session.data.kind === 'mock'
				? Promise.resolve<AllianceSelection[]>([])
				: getAllianceSelections(eventId),
			session.loadSchedule(),
		]);
		if (request !== generation || event?.id !== eventId) return;
		if (selection.status === 'fulfilled') alliances = selection.value;
		if (selection.status === 'rejected' && schedule.status === 'rejected')
			error = 'Couldn’t refresh alliance selections or playoff matches.';
		else if (selection.status === 'rejected')
			error = 'Couldn’t refresh alliance selections.';
		else if (schedule.status === 'rejected')
			error = 'Couldn’t refresh playoff matches.';
		refreshing = false;
	}

	$effect(() => {
		const eventId = event?.id;
		untrack(() => {
			alliances = [];
			refreshing = false;
			error = '';
			if (eventId) void load(eventId);
		});
		return () => {
			generation++;
		};
	});
	function changeTab(target: string) {
		if (target !== activeTab)
			onaction({
				type: 'navigation.open',
				route: target === 'bracket' ? 'alliances.bracket' : 'alliances.home',
				replace: true,
			});
	}
	function openMatch(match: ScheduledMatch) {
		onaction({
			type: 'navigation.open',
			route: match.phase === 'completed' ? 'match.post.blue' : 'match.pre.blue',
			params: { match: match.key },
		});
	}
	function openTeam(number: number) {
		onaction({ type: 'lookup.team', team: number });
	}
	function team(number: number) {
		return (
			session.roster?.find((item) => item.number === number) ?? {
				number,
				name: 'Team ' + number,
				branding: {},
			}
		);
	}
</script>

<Page title="Alliances" back={() => onaction({ type: 'navigation.back' })}>
	{#snippet actions()}{#if event}
			<RefreshButton
				label="Refresh alliances"
				{refreshing}
				onclick={() => load(event!.id)}
			/>
		{/if}{/snippet}
	{#if desktop}
		<div class="desktop-alliances">
			<SegmentedControl
				label="Alliance view"
				items={viewTabs}
				bind:value={() => activeTab, changeTab}
			/>
			{#if !event}
				<EmptyState title="Select an event">
					{#snippet action()}<Button
							variant="secondary"
							onclick={() =>
								onaction({
									type: 'navigation.open',
									route: 'settings.tournament',
								})}>Choose tournament</Button
						>{/snippet}
				</EmptyState>
			{:else if refreshing && !alliances.length && !playoff.length}
				<SkeletonRows label="Loading alliances" count={4} height={44} />
			{:else}
				{#if error}<div class="inline-error">
						<p role="alert">{error}</p>
						<Button variant="secondary" onclick={() => void load(event!.id)}
							>Retry</Button
						>
					</div>{/if}
				{#if !alliances.length && (!bracket || !playoff.length)}
					<EmptyState title={allianceEmpty} />
				{:else}
					{#if alliances.length}<div
							class="alliance-columns"
							class:single={bracket || !ours}
						>
							<section
								class="desktop-panel rosters"
								aria-label="Alliance rosters"
							>
								<h2>
									<img
										src="/design-assets/desktop-event/alliance.svg"
										alt=""
									/>Alliance rosters
								</h2>
								<table>
									<thead
										><tr
											><th scope="col">Alliance</th><th scope="col">Captain</th
											><th scope="col">Pick 1</th><th scope="col">Pick 2</th
											></tr
										></thead
									>
									<tbody
										>{#each alliances as alliance, index (index)}
											<tr class:your-alliance={alliance === ours}>
												<th scope="row"
													>{index + 1}{#if alliance.backup}<small
															>Backup {alliance.backup.in} for {alliance.backup
																.out}</small
														>{/if}</th
												>
												{#each [0, 1, 2] as seat}
													{@const member = alliance.teams[seat]}
													<td
														>{#if member != null}{@const identity =
																team(member)}
															<button
																type="button"
																onclick={() => openTeam(member)}
																aria-label={`Open team ${member} ${identity.name}`}
																title={identity.name}
																><TeamLogo
																	number={member}
																	src={identity.branding.logo}
																	color={identity.branding.color}
																	size={18}
																	imageSize={14}
																/>{member}</button
															>
														{:else}—{/if}</td
													>
												{/each}
											</tr>
										{/each}</tbody
									>
								</table>
							</section>
							{#if !bracket && ours}<section
									class="desktop-panel your-roster"
									aria-label="Your alliance"
								>
									<h2>Your alliance</h2>
									{#each ours.teams as member, index (member)}
										<button type="button" onclick={() => openTeam(member)}
											><small>{index === 0 ? 'Captain' : `Pick ${index}`}</small
											><span>{member} · {team(member).name}</span></button
										>
									{/each}
								</section>{/if}
						</div>{/if}
					{#if bracket && playoff.length}
						<section class="desktop-panel path" aria-label="Playoff path">
							<h2>Playoff path</h2>
							{#each playoff as match (match.key)}
								{@const scores =
									match.phase === 'completed'
										? matchScoreboard(event.id, match)
										: undefined}
								<button type="button" onclick={() => openMatch(match)}>
									<span
										><strong>{match.label}</strong><small
											>{match.blue.join(', ')} vs {match.red.join(', ')}</small
										></span
									>
									<span
										>{#if scores?.blue.score != null && scores?.red.score != null}{scores
												.blue.score}–{scores.red.score}{/if}</span
									>
									<img
										src="/design-assets/desktop-event/row-arrow.svg"
										alt=""
									/>
								</button>
							{/each}
						</section>
					{/if}
				{/if}
			{/if}
		</div>
	{:else if !event}
		<EmptyState title="Select an event">
			{#snippet action()}<Button
					variant="secondary"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'settings.tournament' })}
					>Choose tournament</Button
				>{/snippet}
		</EmptyState>
	{:else if refreshing}
		<SkeletonRows label="Loading alliances" count={4} height={88} />
	{:else}
		{#if error}<p role="alert">{error}</p>
			<Button variant="secondary" onclick={() => load(event!.id)}>Retry</Button
			>{/if}
		{#if !error && !alliances.length}
			<EmptyState title="Alliance selections haven’t been posted" />
		{/if}
		{#each alliances as alliance, i (i)}
			<section class="selection" aria-label={`Alliance ${i + 1}`}>
				<h2>Alliance {i + 1}</h2>
				<div class="teams">
					{#each alliance.teams as number (number)}
						<button
							use:teamColor={number}
							aria-label={`${number} ${team(number).name}`}
							onclick={() => onaction({ type: 'lookup.team', team: number })}
						>
							<TeamIdentity team={team(number)} stacked />
						</button>
					{/each}
				</div>
				{#if alliance.backup}<small
						>Backup {alliance.backup.in} replaces {alliance.backup.out}</small
					>{/if}
			</section>
		{/each}
		{#if playoff.length}
			<h2>Playoff Matches</h2>
			{#each playoff as match (match.key)}
				<button
					class="match"
					onclick={() =>
						onaction({
							type: 'navigation.open',
							route:
								match.phase === 'completed'
									? 'match.post.blue'
									: 'match.pre.blue',
							params: { match: match.key },
						})}
				>
					<strong>{match.label}</strong><span
						>{match.red.join(', ')} vs {match.blue.join(', ')}</span
					>
				</button>
			{/each}
		{/if}
	{/if}
</Page>

<style>
	.desktop-alliances :global(.mg-tab-list) {
		width: max-content;
		margin-block: 0 16px;
	}
	.desktop-alliances :global(.mg-tab-list button) {
		flex: none;
		min-width: 85px;
	}
	.alliance-columns {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}
	.alliance-columns.single {
		grid-template-columns: 1fr;
	}
	.desktop-panel {
		border: 1px solid var(--mg-line-edge, #3d3d3d);
		border-radius: var(--mg-radius-md, 12px);
		background: var(--mg-surface, #262626);
		padding: 14px 16px;
	}
	.desktop-panel h2 {
		margin: 0 0 12px;
		display: flex;
		align-items: center;
		gap: 7px;
		font:
			500 19px/26px Roboto,
			sans-serif;
	}
	.desktop-panel button {
		background: transparent;
		color: inherit;
		text-align: start;
	}
	.desktop-panel button:hover {
		background: #ffffff0d;
	}
	.desktop-panel button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: start;
		font:
			400 14px/20px Roboto,
			sans-serif;
	}
	th,
	td {
		padding: 8px 0;
		border-block-end: 1px solid var(--mg-line-edge, #393939);
		text-align: start;
	}
	thead th {
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	tbody th {
		font-weight: 400;
	}
	tbody td button {
		display: flex;
		align-items: center;
		gap: 7px;
		min-height: 28px;
		padding: 2px 6px 2px 0;
		border-radius: 4px;
		font-variant-numeric: tabular-nums;
	}
	tbody tr:last-child > * {
		border-block-end: none;
	}
	tbody .your-alliance th {
		color: var(--mg-primary, #b59aff);
	}
	tbody small {
		display: block;
	}
	.your-roster button,
	.path button {
		width: 100%;
		padding: 10px 0;
		border-block-end: 1px solid var(--mg-line-edge, #393939);
		text-align: start;
		display: grid;
		gap: 3px;
	}
	.your-roster button:last-child,
	.path button:last-child {
		border-block-end: none;
	}
	.path {
		margin-block-start: 18px;
	}
	.path button {
		display: grid;
		gap: 8px;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
	}
	.path button > span:first-child {
		display: grid;
	}
	.path strong {
		font:
			500 15px/20px Roboto,
			sans-serif;
	}
	.inline-error {
		margin-block-end: 14px;
	}

	.selection {
		margin: 0 0 14px;
	}
	h2 {
		font-size: 16px;
		margin: 0 0 8px;
	}
	.teams {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 6px;
	}
	.teams button,
	.match {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		color: inherit;
		text-align: start;
		background-color: #292929;
		border: 1px solid #424242;
		border-radius: 7px;
		padding: 7px;
	}
	.teams button {
		min-height: 52px;
	}
	.match {
		margin: 0 0 8px;
		width: 100%;
	}
	.match span,
	small {
		color: #b7b7b7;
		font-size: 12px;
	}
</style>
