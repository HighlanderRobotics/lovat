<script lang="ts">
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { Button, IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import TeamSearch from '#lib/features/home/TeamSearch.svelte';
	import DesktopHomeContent from './DesktopHomeContent.svelte';
	import type { MatchSummary } from '#lib/data/model.ts';
	import { leadingTeams, matchCards } from '#lib/features/home/model.ts';
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const event = $derived(session.event);
	const leaders = $derived(leadingTeams(session.standings, event?.id ?? ''));
	const cards = $derived(matchCards(session.matchStatus, event?.id ?? ''));
	$effect(() => {
		if (
			desktop &&
			searchOpen &&
			event &&
			session.schedule?.eventId !== event.id
		)
			untrack(() => {
				void session.loadSchedule().catch(() => {});
			});
	});
	let searchOpen = $state(false);
	let query = $state('');
	let refreshing = $state(false);
	let failed = $state(false);
	let body: HTMLDivElement;
	let pullStart: number | undefined;

	const initials = $derived(
		(session.user?.name ?? '?')
			.split(/\s+/)
			.slice(0, 2)
			.map((part) => part[0])
			.join(''),
	);
	$effect(() => {
		if (route === 'home.search')
			untrack(() => {
				searchOpen = true;
			});
	});
	$effect(() => {
		const key = `home:${event?.id ?? 'none'}`;
		untrack(() => {
			if (body) body.scrollTop = session.scrolls[key] ?? 0;
		});
		return () => {
			if (body) session.scrolls[key] = body.scrollTop;
		};
	});
	async function refresh() {
		if (refreshing) return;
		failed = false;
		refreshing = true;
		try {
			await session.refreshEvent();
		} catch {
			failed = true;
		} finally {
			refreshing = false;
		}
	}
	function closeSearch() {
		query = '';
		searchOpen = false;
		if (route === 'home.search')
			onaction({ type: 'navigation.open', route: 'home', replace: true });
	}
	function openSchedule() {
		session.values['search:scouting.matches'] = '';
		session.scouting.matchLevels = [];
		onaction({ type: 'navigation.open', route: 'scouting.matches' });
	}
	function viewMatch(match: MatchSummary, completed: boolean) {
		const red = event?.team != null && match.red.includes(event.team);
		onaction({
			type: 'navigation.open',
			route: completed
				? red
					? 'match.post.red'
					: 'match.post.blue'
				: red
					? 'match.pre.red'
					: 'match.pre.blue',
			params: { match: match.key },
		});
	}
</script>

<section class="home-native">
	<header>
		{#if desktop}
			<h1>Home</h1>
			{#if searchOpen}
				<div class="desktop-search">
					<TeamSearch
						account={session.user?.email ?? 'demo'}
						teams={session.roster}
						standings={session.standings}
						matches={session.schedule?.eventId === event?.id
							? session.schedule?.matches
							: undefined}
						bind:query
						failed={session.rosterFailed}
						onclose={closeSearch}
						onretry={refresh}
						onselect={(team) => {
							closeSearch();
							onaction({ type: 'lookup.team', team: team.number });
						}}
						onmatchselect={(match) => {
							closeSearch();
							viewMatch(match, match.phase === 'completed');
						}}
					/>
				</div>
			{:else}
				<button
					type="button"
					class="desktop-search-button"
					aria-label="Search teams or matches"
					onclick={() => (searchOpen = true)}
					><img src="/design-assets/desktop-event/search.svg" alt="" /><span
						>Search teams or matches</span
					></button
				>
			{/if}
		{:else if searchOpen}
			<TeamSearch
				account={session.user?.email ?? 'demo'}
				teams={session.roster}
				standings={session.standings}
				bind:query
				failed={session.rosterFailed}
				onclose={closeSearch}
				onretry={refresh}
				onselect={(team) => {
					closeSearch();
					onaction({ type: 'lookup.team', team: team.number });
				}}
			/>
		{:else}
			<button
				class="avatar"
				aria-label="Settings"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'settings.home' })}
				>{initials}</button
			>
			<h1>Lovat</h1>
			<IconButton
				variant="tertiary"
				label="search"
				onclick={() => (searchOpen = true)}
				>{#snippet icon()}<img
						src="/design-assets/cc651.svg"
						width="24"
						height="24"
						alt=""
					/>{/snippet}</IconButton
			>
		{/if}
	</header>
	<div
		class="home-body"
		role="region"
		aria-label="Tournament dashboard"
		ontouchstart={(event) => {
			pullStart = body.scrollTop === 0 ? event.touches[0]?.clientY : undefined;
		}}
		ontouchend={(event) => {
			if (
				pullStart !== undefined &&
				event.changedTouches[0].clientY - pullStart > 70
			)
				void refresh();
			pullStart = undefined;
		}}
		aria-busy={refreshing}
		data-layout-role="body"
		bind:this={body}
	>
		{#if failed}<p role="alert">
				Couldn’t refresh Home. Showing the last loaded event data.
			</p>
			<Button variant="secondary" onclick={refresh}>Retry</Button>{/if}
		{#if refreshing && event}
			<SkeletonRows label="Refreshing tournament" count={1} height={160} />
			<SkeletonRows label="Loading matches" count={2} height={106} />
			<div class="leaders">
				{#each [0, 1] as column (column)}
					<SkeletonRows label="Loading teams" count={2} height={52} />
				{/each}
			</div>
		{:else if !event}
			<EmptyState
				title="No tournament selected"
				body="Choose a tournament in Settings to see its matches and teams."
			>
				{#snippet action()}<Button
						onclick={() =>
							onaction({
								type: 'navigation.open',
								route: 'settings.tournament',
							})}>Choose tournament</Button
					>{/snippet}
			</EmptyState>
		{:else if desktop}
			<DesktopHomeContent
				{session}
				{onaction}
				onmatch={viewMatch}
				onschedule={openSchedule}
			/>
		{:else}
			<button
				class="event-header"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'settings.tournament' })}
			>
				{#if event.id.includes('casnf') || /san francisco/i.test(event.name)}<div
						class="event-image"
					>
						<img src="/design-assets/dfc39.png" alt="" />
					</div>{/if}<strong>{event.name}</strong>
			</button>
			<div class="home-columns">
				<section aria-labelledby="home-matches">
					<button
						class="section-title"
						aria-label="Matches"
						onclick={openSchedule}
						><h2 id="home-matches">Matches</h2>
						<img
							src="/design-assets/3f77d.svg"
							width="18"
							height="18"
							alt=""
						/></button
					>
					{#each cards as card (card.match.key)}
						<article
							class="match-card"
							aria-label={`${card.match.label}, ${card.label}`}
						>
							<button
								class="match-title"
								aria-label={`Open ${card.match.label} match page`}
								onclick={() =>
									viewMatch(card.match, card.label === 'Last match')}
							>
								<span class="match-name">
									{card.match.label.startsWith('Q')
										? `Qualification ${card.match.number}`
										: card.match.label.startsWith('E')
											? `Elimination ${card.match.number}`
											: card.match.label}
								</span>
								<span class="badge" class:live={card.confirmed}
									>{card.label}</span
								>
								<img
									class="open-match"
									src="/design-assets/afeb0.svg"
									alt=""
									width="18"
									height="18"
								/>
							</button>
							<div class="alliance blue" aria-label="Blue alliance">
								{#each card.match.blue as team}<button
										class:followed={team === event.team}
										onclick={() => onaction({ type: 'lookup.team', team })}
										>{team}</button
									>{/each}
							</div>
							<div class="alliance red" aria-label="Red alliance">
								{#each card.match.red as team}<button
										class:followed={team === event.team}
										onclick={() => onaction({ type: 'lookup.team', team })}
										>{team}</button
									>{/each}
							</div>
						</article>
					{/each}
					{#if !cards.length}<p class="notice">
							No current match information is available.
						</p>{/if}
					{#if event.team === null}<p class="notice">
							No competition team is associated with your account.
						</p>{:else if !session.matchStatus?.next}<div
							class="no-upcoming-card"
							role="status"
						>
							<span>No more upcoming matches for your team</span>
						</div>{/if}
				</section>
				<div class="home-secondary">
					<section aria-labelledby="home-teams">
						<button
							class="section-title"
							aria-label="Teams"
							onclick={() =>
								onaction({
									type: 'navigation.open',
									route: 'scouting.rankings',
								})}
							><h2 id="home-teams">Teams</h2>
							<img
								src="/design-assets/3f77d.svg"
								width="18"
								height="18"
								alt=""
							/></button
						>
						<div class="leaders">
							{#each leaders as standing (standing.team.number)}<button
									class="team-row"
									use:teamColor={standing.team.number}
									aria-label={`${standing.team.number} - ${standing.team.name}`}
									onclick={() =>
										onaction({
											type: 'lookup.team',
											team: standing.team.number,
										})}
								>
									<TeamLogo
										number={standing.team.number}
										src={standing.team.branding.logo}
										color={standing.team.number === 840
											? '#292929'
											: 'var(--team-primary, #292929)'}
										imageSize={24}
									/><span class="team-summary"
										><strong>{standing.team.number}</strong><small
											>{standing.rankingPoints ?? '—'} RP / {standing.played ??
												'—'} QM</small
										></span
									><span class="rank">{standing.rank}</span>
								</button>{/each}
						</div>
						{#if !leaders.length}<p class="notice">
								Official rankings have not been published.
							</p>{/if}
					</section>
					<button
						class="section-heading"
						onclick={() =>
							onaction({ type: 'navigation.open', route: 'alliances.home' })}
						><h2>Alliances</h2>
						<img
							src="/design-assets/3f77d.svg"
							width="18"
							height="18"
							alt=""
						/></button
					>
				</div>
			</div>
		{/if}
	</div>
</section>

<style>
	.home-columns,
	.home-secondary {
		display: contents;
	}
	:global(.desktop-layout) .home-native {
		bottom: var(--keyboard-inset, 0px);
		background: transparent;
	}
	:global(.desktop-layout) .home-body {
		padding: 16px 16px 24px;
	}
	:global(.desktop-layout) header {
		padding-inline: 16px;
		padding-block-start: 16px;
		height: 62px;
		gap: 16px;
	}
	:global(.desktop-layout) h1 {
		color: var(--mg-fg-primary, #e0e0e0);
		font:
			500 28px/36px Roboto,
			sans-serif;
	}
	.desktop-search,
	.desktop-search-button {
		max-width: 625px;
		width: 54%;
		position: relative;
	}
	.desktop-search-button {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 8px 12px;
		border: 1px solid var(--mg-line-edge, #555);
		border-radius: var(--mg-radius-sm, 7px);
		background: var(--mg-field, #171717);
		color: var(--mg-fg-secondary, #b7b7b7);
		text-align: start;
	}
	:global(.desktop-layout) .avatar {
		display: none;
	}
	:global(.desktop-layout) .home-columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(300px, 0.76fr);
		gap: 24px;
		align-items: start;
		margin-block-start: 12px;
	}
	:global(.desktop-layout) .home-secondary {
		display: block;
	}
	:global(.desktop-layout) .event-header {
		height: 210px;
		padding: 18px;
	}
	:global(.desktop-layout) .event-image img {
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 25%;
	}

	.no-upcoming-card {
		display: flex;
		justify-content: center;
		align-items: center;
		min-height: 122px;
		padding: 12px;
		text-align: center;
		background: #292929;
		border-radius: 7px;
		font:
			400 14px/20px Heebo,
			sans-serif;
	}
	.no-upcoming-card span {
		color: #fff;
		font-weight: 600;
	}
	.match-card:last-of-type {
		margin-bottom: 10px;
	}
	.home-native {
		position: absolute;
		inset: 0 0 max(61px, var(--keyboard-inset, 0px));
		display: flex;
		flex-direction: column;
		background: #1f1f1f;
		color: #e0e0e0;
	}
	header {
		flex-shrink: 0;
		position: relative;
		z-index: 3;
		height: 52px;
		padding: 0 15px;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	header :global(.search-row) {
		width: 100%;
	}
	h1 {
		margin: 0;
		font:
			500 30px/40px Heebo,
			sans-serif;
		color: #b59aff;
	}
	.avatar {
		width: 40px;
		height: 40px;
		padding: 0;
		border-radius: 50%;
		border: 1px solid #ffffff14;
		background: #353535;
		color: #e6e6e6;
		font:
			500 15px/20px Roboto,
			sans-serif;
	}
	.home-body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		padding: 10px 26px 12px;
	}
	.event-header {
		position: relative;
		width: 100%;
		height: 160px;
		padding: 13px;
		border-radius: 7px;
		overflow: hidden;
		display: flex;
		align-items: flex-end;
		text-align: start;
		background: #292929;
		color: inherit;
	}
	.event-image {
		position: absolute;
		inset: 0;
		overflow: hidden;
		opacity: 0.7;
	}
	.event-image img {
		position: absolute;
		width: 154.47%;
		max-width: none;
		height: 188.17%;
		left: -23.3%;
		top: -6.5%;
	}
	.event-header strong {
		z-index: 1;
		font:
			500 20px/32px Heebo,
			sans-serif;
		text-shadow: 0 1px 5px #000;
	}
	.section-title {
		display: flex;
		align-items: center;
		gap: 3px;
		width: 100%;
		min-height: 42px;
		color: inherit;
		background: transparent;
		padding: 4px 0;
		text-align: start;
	}
	h2 {
		margin: 0;
		font:
			500 20px/32px Heebo,
			sans-serif;
	}
	.match-name {
		margin: 0;
		font:
			500 14px/21px Heebo,
			sans-serif;
	}
	.match-card {
		margin-bottom: 10px;
		padding: 0;
		border-radius: 7px;
		overflow: hidden;
		background: #292929;
	}
	.match-title {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 5px 10px;
		min-height: 38px;
		background: transparent;
		color: inherit;
	}
	.badge {
		border-radius: 5px;
		background: #424242;
		padding: 3px 7px;
		font:
			500 10px/16px Heebo,
			sans-serif;
		text-transform: uppercase;
		letter-spacing: 0.4px;
	}
	.open-match {
		margin-left: auto;
		flex-shrink: 0;
	}
	.alliance {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		padding: 0 10px;
	}
	.blue {
		background: #364077;
	}
	.red {
		background: #793f3e;
	}
	.alliance button {
		min-width: 0;
		min-height: 34px;
		padding: 5px 0;
		text-align: center;
		background: transparent;
		color: inherit;
		font:
			400 16px/24px Heebo,
			sans-serif;
	}
	.alliance button:first-child {
		text-align: start;
	}
	.alliance button:last-child {
		text-align: end;
	}
	.followed {
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	.leaders {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}
	.team-row {
		display: flex;
		gap: 6px;
		align-items: center;
		min-width: 0;
		width: 100%;
		min-height: 52px;
		padding: 6px;
		text-align: start;
		border: 1px solid #424242;
		border-radius: 7px;
		color: inherit;
		background: linear-gradient(
			90deg,
			color-mix(in srgb, var(--team-primary, #292929) 45%, #292929),
			#292929
		);
	}
	.team-summary {
		min-width: 0;
		display: grid;
	}
	.team-summary strong {
		font:
			400 16px/21px Heebo,
			sans-serif;
	}
	.team-summary small {
		white-space: nowrap;
		font:
			400 10px/15px Heebo,
			sans-serif;
	}
	.rank {
		margin-left: auto;
		font:
			400 24px/32px Heebo,
			sans-serif;
	}
	.notice,
	[role='status'],
	[role='alert'] {
		font:
			400 13px/20px Roboto,
			sans-serif;
		color: #aaa;
	}
	.section-heading {
		display: flex;
		gap: 3px;
		align-items: center;
		padding: 12px 0;
		color: inherit;
		background: transparent;
	}
	button:focus-visible {
		outline: 2px solid #b59aff;
		outline-offset: -2px;
	}
</style>
