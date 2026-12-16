<script lang="ts">
	import { teamGradientColor } from '#lib/teamColors.ts';
	import {
		Button,
		IconButton,
		SegmentedControl,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { tick, untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { QualificationRanking, TeamSummary } from '#lib/data/model.ts';
	import { teamSummary } from '#lib/data/mock/fixtures.ts';
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import {
		rankingMode,
		rankingModes,
		rankingRows,
		type RankingMode,
	} from './model.ts';

	let { session, route, onaction }: FeaturePageProps = $props();
	const mode = $derived(rankingMode(route));
	const eventId = $derived(session.event?.id);
	const query = $derived(session.values['search:rankings'] ?? '');
	const modes = rankingModes.map(({ mode, label }) => ({ value: mode, label }));

	let searching = $state(false);
	let header: HTMLElement;
	let body = $state<HTMLDivElement>();
	let pullStart: { x: number; y: number } | undefined;
	let results = $state<Record<string, QualificationRanking[]>>({});
	let loading = $state<Record<string, boolean>>({});
	let failures = $state<Record<string, boolean>>({});
	const key = $derived(`${session.dataRevision}:${eventId}:${mode}`);
	const standings = $derived(
		new Map(
			session.standings
				.filter((row) => row.eventId === eventId)
				.map((row) => [row.team.number, row]),
		),
	);
	const roster = $derived(
		new Map(session.roster?.map((team) => [team.number, team])),
	);
	const rows = $derived.by(() => {
		const term = query.trim().toLocaleLowerCase();
		const official = [...standings.values()];
		if (mode === 'official') {
			return rankingRows(official, eventId ?? '', mode, term).map(
				({ standing, value }) => ({
					team: standing.team,
					value,
					played: standing.played,
					record: null,
				}),
			);
		}
		return (results[key] ?? [])
			.map(({ teamNumber, value, record, includedMatches }) => {
				const team =
					standings.get(teamNumber)?.team ??
					roster.get(teamNumber) ??
					teamSummary(teamNumber, 'Team ' + teamNumber);
				return { team, value, record, played: includedMatches };
			})
			.filter(
				({ team }) =>
					!term ||
					`${team.number} ${team.name}`.toLocaleLowerCase().includes(term),
			);
	});
	const available = $derived(
		mode === 'official'
			? [...standings.values()].some(({ rank }) => rank !== null)
			: results[key]?.some(({ value }) => value !== null),
	);
	const pending = $derived(
		!!eventId &&
			(loading[key] ||
				(mode !== 'official' && results[key] === undefined && !failures[key])),
	);
	const searchOpen = $derived(searching || !!query || route.endsWith('search'));

	function changeMode(next: string) {
		if (next === mode) return;
		const target =
			next === 'official'
				? 'scouting.rankings'
				: next === 'score'
					? 'scouting.rankings.score'
					: 'scouting.rankings.record';
		onaction({ type: 'navigation.open', route: target, replace: true });
	}
	function back() {
		onaction({ type: 'navigation.back' });
	}
	async function startSearch() {
		searching = true;
		await tick();
		header?.querySelector('input')?.focus({ preventScroll: true });
	}
	function stopSearch() {
		header?.querySelector('input')?.blur();
		session.values['search:rankings'] = '';
		searching = false;
		if (route.endsWith('search')) {
			const routeForMode = {
				official: 'scouting.rankings',
				score: 'scouting.rankings.score',
				record: 'scouting.rankings.record',
			} as const;
			onaction({
				type: 'navigation.open',
				route: routeForMode[mode],
				replace: true,
			});
		}
	}

	async function load(event: string, ranking: RankingMode, requestKey: string) {
		if (loading[requestKey]) return;
		loading[requestKey] = true;
		failures[requestKey] = false;
		try {
			if (ranking === 'official') {
				const data = await session.data.listStandings(event);
				if (key === requestKey) session.standings = data;
			} else {
				results[requestKey] = await session.data.listQualificationRankings(
					event,
					ranking === 'score' ? 'average-score' : 'record',
				);
			}
		} catch {
			failures[requestKey] = true;
		} finally {
			loading[requestKey] = false;
		}
	}
	function refresh() {
		if (eventId) void load(eventId, mode, key);
	}
	$effect(() => {
		const event = eventId;
		const ranking = mode;
		const requestKey = key;
		untrack(() => {
			if (
				event &&
				ranking !== 'official' &&
				results[requestKey] === undefined &&
				!failures[requestKey]
			)
				void load(event, ranking, requestKey);
		});
	});
	const scrollKey = $derived(`rankings:${eventId}:${mode}`);
	$effect(() => {
		const id = scrollKey;
		const ready = !pending;
		if (ready)
			void tick().then(() => {
				if (id === scrollKey && body) body.scrollTop = session.scrolls[id] ?? 0;
			});
	});
	function valueLabel(row: (typeof rows)[number]) {
		if (row.value === null) return '—';
		if (mode === 'score') return row.value.toFixed(1);
		if (mode === 'record' && row.record)
			return `${row.record.wins}-${row.record.losses}-${row.record.ties}`;
		return String(row.value);
	}
	const shown = (value: number | null | undefined) => value ?? '—';
	function openTeam(team: TeamSummary) {
		header?.querySelector('input')?.blur();
		onaction({ type: 'lookup.team', team: team.number });
	}
</script>

<section class="rankings-page">
	<header class:searchOpen bind:this={header}>
		<IconButton variant="tertiary" label="Back" onclick={back}>
			{#snippet icon()}<img
					src="/design-assets/0ccbb.svg"
					width="20"
					height="20"
					alt=""
				/>{/snippet}
		</IconButton>
		{#if searchOpen}
			<TextField
				class="ranking-search"
				label="Search teams"
				placeholder="Search teams"
				type="search"
				value={query}
				oninput={(event) => {
					session.values['search:rankings'] = event.currentTarget.value;
					if (body) body.scrollTop = 0;
				}}
				onkeydown={(event) => {
					if (event.key === 'Escape') {
						event.preventDefault();
						stopSearch();
					}
				}}
			/>
			<IconButton variant="tertiary" label="Close search" onclick={stopSearch}>
				{#snippet icon()}<img
						src="/design-assets/4a41a.svg"
						width="24"
						height="24"
						alt=""
					/>{/snippet}
			</IconButton>
		{:else}
			<h1>Teams</h1>
			<IconButton variant="tertiary" label="Search teams" onclick={startSearch}>
				{#snippet icon()}<img
						src={mode === 'official'
							? '/design-assets/1f35c.svg'
							: '/design-assets/cc651.svg'}
						width="24"
						height="24"
						alt=""
					/>{/snippet}
			</IconButton>
		{/if}
	</header>
	<div class="mode">
		<SegmentedControl
			label="Ranking mode"
			items={modes}
			bind:value={() => mode, changeMode}
		>
			{#snippet children(tab)}
				{#if tab === mode}
					<div
						class="rankings-body"
						role="region"
						aria-label="Tournament rankings"
						aria-busy={pending}
						data-layout-role="body"
						bind:this={body}
						onscroll={(event) => {
							if (!pending)
								session.scrolls[scrollKey] = event.currentTarget.scrollTop;
						}}
						ontouchstart={(event) => {
							const touch = event.touches[0];
							pullStart =
								event.currentTarget.scrollTop === 0 && touch
									? { x: touch.clientX, y: touch.clientY }
									: undefined;
						}}
						ontouchend={(event) => {
							const touch = event.changedTouches[0];
							if (
								pullStart &&
								touch &&
								touch.clientY - pullStart.y > 70 &&
								Math.abs(touch.clientX - pullStart.x) < 45
							)
								refresh();
							pullStart = undefined;
						}}
						ontouchcancel={() => (pullStart = undefined)}
					>
						{#if pending}
							<SkeletonRows label="Loading rankings" count={4} height={53} />
						{:else}
							{#if failures[key]}
								<p role="alert">Couldn’t load rankings.</p>
								<Button variant="secondary" onclick={refresh}>Retry</Button>
							{/if}
							{#if !available && !failures[key]}
								<p role="status">
									{mode === 'official'
										? 'Official rankings have not been published.'
										: mode === 'score'
											? 'Average scores are unavailable for this event.'
											: 'Records are unavailable for this event.'}
								</p>
							{:else if available && !rows.length}
								<p role="status">No matching teams.</p>
								<Button variant="secondary" onclick={stopSearch}
									>Clear search</Button
								>
							{:else if available}
								{#each rows as row (row.team.number)}
									{@const standing = standings.get(row.team.number)}
									<button
										class="team-row"
										use:teamColor={row.team.number}
										style:--team-card-tint={row.team.branding.tint &&
											teamGradientColor(row.team.branding.tint)}
										onclick={() => openTeam(row.team)}
									>
										<span
											class="logo"
											class:light-logo={row.team.number === 840}
											style:--logo-color={row.team.branding.color}
										>
											{#if row.team.branding.logo}<img
													src={row.team.branding.logo}
													width="38"
													height="38"
													alt=""
												/>{/if}
										</span>
										<span class="identity">
											<span class="name">
												<span>{row.team.number} - {row.team.name}</span>
												<img
													src="/design-assets/a620f.svg"
													width="16"
													height="16"
													alt=""
												/>
											</span>
											<small
												>{mode !== 'official' && standing?.rank != null
													? `#${standing.rank} / `
													: ''}{shown(standing?.rankingPoints)} RP / {shown(
													standing?.played ?? row.played,
												)} QM</small
											>
										</span>
										<strong>{valueLabel(row)}</strong>
									</button>
								{/each}
							{/if}
						{/if}
					</div>
				{/if}
			{/snippet}
		</SegmentedControl>
	</div>
</section>

<style>
	.rankings-page {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: #1f1f1f;
		color: #e0e0e0;
	}
	header {
		flex: none;
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		align-items: center;
		height: 60px;
		padding: 8px 4px 0;
	}
	header.searchOpen {
		height: 72px;
		padding-bottom: 4px;
	}
	header :global(.ranking-search label) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	h1 {
		text-align: center;
		margin: 0;
		font:
			500 17px/24px Roboto,
			sans-serif;
	}
	.mode {
		flex: 1;
		min-height: 0;
	}
	.mode :global(.mg2-segmented),
	.mode :global(.mg-tabs),
	.mode :global([role='tabpanel']:not([hidden])) {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	.mode :global(.mg2-segmented) {
		height: 100%;
	}
	.mode :global([role='tabpanel']) {
		padding: 0;
	}
	.mode :global(.mg-tab-list) {
		display: flex;
		flex: none;
		margin: 0 26px 10px;
	}
	.mode :global(.mg-tab-list button:last-child) {
		flex: 1;
	}
	@media (max-width: 370px) {
		.mode :global(.mg-tab-list button) {
			padding-inline: 6px;
			font-size: 13px;
		}
	}
	.rankings-body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: contain;
		padding: 0 26px 26px;
	}
	.team-row {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		height: 53px;
		margin-bottom: 10px;
		padding: 6px 16px 6px 6px;
		text-align: start;
		background-color: #292929;
		border: 1px solid #424242;
		color: inherit;
		border-radius: 7px;
	}
	.logo {
		display: grid;
		place-items: center;
		flex: none;
		width: 38px;
		height: 38px;
		border-radius: 4px;
		overflow: hidden;
		background: var(--logo-color, var(--team-primary, #292929));
	}
	.logo img {
		object-fit: contain;
	}
	.logo.light-logo {
		background: #292929;
	}
	.identity {
		display: grid;
		flex: 1;
		min-width: 0;
		gap: 2px;
	}
	.name {
		display: flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
		font:
			400 16px/21px Heebo,
			sans-serif;
	}
	.name span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name img {
		flex: none;
	}
	small {
		font:
			400 10px/15px Heebo,
			sans-serif;
		white-space: nowrap;
	}
	strong {
		flex: none;
		font:
			400 24px/32px Heebo,
			sans-serif;
	}
	[role='status'],
	[role='alert'] {
		font:
			400 13px/20px Roboto,
			sans-serif;
		color: #b7b7b7;
	}
	button:focus-visible {
		outline: 2px solid #bea1ef;
		outline-offset: -2px;
	}
</style>
