<script lang="ts">
	import {
		Button,
		EmptyState,
		IconButton,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import TeamRow from '#lib/shared/components/TeamRow.svelte';
	import TeamSearch from '#lib/features/home/TeamSearch.svelte';
	import { leadingTeams, matchCards } from '#lib/features/home/model.ts';
	let { session, route, onaction }: FeaturePageProps = $props();
	const event = $derived(session.event);
	const leaders = $derived(leadingTeams(session.standings, event?.id ?? ''));
	const cards = $derived(matchCards(session.matchStatus, event?.id ?? ''));
	let searchOpen = $state(false);
	let query = $state('');
	let refreshing = $state(false);
	let failed = $state(false);
	let body: HTMLDivElement;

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
	function viewMatch(key: string) {
		session.values['search:scouting.matches'] = '';
		session.scouting.matchLevels = [];
		onaction({
			type: 'navigation.open',
			route: 'scouting.matches',
			params: { focus: key },
		});
	}
</script>

<section class="home-native">
	<header>
		{#if searchOpen}
			<TeamSearch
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
			<div class="brand">
				<img src="/favicon.png" width="32" height="32" alt="" />
				<h1>Lovat</h1>
			</div>
			<div class="actions">
				<IconButton
					variant="tertiary"
					label="search"
					onclick={() => (searchOpen = true)}
					>{#snippet icon()}<span
							class="material-symbols-outlined"
							aria-hidden="true">search</span
						>{/snippet}</IconButton
				>
				<IconButton
					variant="tertiary"
					label="Refresh Home"
					disabled={refreshing}
					onclick={refresh}
					>{#snippet icon()}<img
							src="/design-assets/match-schedule/refresh.svg"
							width="20"
							height="20"
							alt=""
						/>{/snippet}</IconButton
				>
				<button
					class="avatar"
					aria-label="Settings"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'settings.home' })}
					>{initials}</button
				>
			</div>
		{/if}
	</header>
	<div class="home-body" data-layout-role="body" bind:this={body}>
		{#if refreshing}<p role="status">Refreshing Home…</p>{/if}
		{#if failed}<p role="alert">
				Couldn’t refresh Home. Showing the last loaded event data.
			</p>
			<Button variant="secondary" onclick={refresh}>Retry</Button>{/if}
		{#if !event}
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
		{:else}
			<button
				class="event-header"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'settings.tournament' })}
			>
				<span class="eyebrow">AT TOURNAMENT</span><strong>{event.name}</strong
				><span aria-hidden="true">⌄</span>
			</button>
			<section aria-labelledby="home-matches">
				<button
					class="section-title"
					aria-label="Matches"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'scouting.matches' })}
					><h2 id="home-matches">Matches</h2>
					<span aria-hidden="true">›</span></button
				>
				{#each cards as card (card.match.key)}
					<article
						class="match-card"
						aria-label={`${card.match.label}, ${card.label}`}
					>
						<div class="match-title">
							<h3>
								{card.match.label.startsWith('Q')
									? `Qualification ${card.match.number}`
									: card.match.label.startsWith('E')
										? `Elimination ${card.match.number}`
										: card.match.label}
							</h3>
							<span class="badge" class:live={card.confirmed}>{card.label}</span
							>
						</div>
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
						<div class="match-footer">
							<small
								>{card.match.startTime === null
									? 'Start time unavailable'
									: `${new Date(card.match.startTime * 1000).toISOString().slice(11, 16)} UTC · scheduled`}</small
							><button onclick={() => viewMatch(card.match.key)}
								>View in schedule ›</button
							>
						</div>
					</article>
				{/each}
				{#if !cards.length}<p class="notice">
						No current match information is available.
					</p>{/if}
				{#if event.team === null}<p class="notice">
						No competition team is associated with your account.
					</p>{:else if !session.matchStatus?.next}<p class="notice">
						No upcoming matches for {event.team}.
					</p>{/if}
			</section>
			<section aria-labelledby="home-teams">
				<button
					class="section-title"
					aria-label="Teams"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'scouting.rankings' })}
					><h2 id="home-teams">Teams</h2>
					<span aria-hidden="true">›</span></button
				>
				{#each leaders as standing (standing.team.number)}<button
						class="team-row"
						onclick={() =>
							onaction({ type: 'lookup.team', team: standing.team.number })}
						><TeamRow team={standing.team} {standing} /></button
					>{/each}
				{#if !leaders.length}<p class="notice">
						Official rankings have not been published.
					</p>{/if}
			</section>
			<button
				class="section-heading"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'alliances.home' })}
				><h2>Alliances</h2>
				<span aria-hidden="true">›</span></button
			>
		{/if}
	</div>
</section>

<style>
	.home-native {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: var(--mg-base, #1f1f1f);
		color: var(--mg-on-base, #e6e6e6);
	}
	header {
		flex-shrink: 0;
		position: relative;
		z-index: 3;
		padding: 16px 20px 8px;
		min-height: 68px;
	}
	header,
	.brand,
	.actions,
	.match-title,
	.match-footer {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	header :global(.search-row) {
		width: 100%;
	}
	.brand {
		flex: 1;
	}
	h1 {
		margin: 0;
		font:
			500 28px/36px Heebo,
			sans-serif;
	}
	.actions {
		gap: 2px;
	}
	.avatar {
		min-width: 44px;
		min-height: 44px;
		padding: 8px;
		border-radius: 50%;
		background: var(--mg-surface, #292929);
		color: inherit;
	}
	.home-body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		padding: 12px 26px calc(110px + env(safe-area-inset-bottom));
	}
	.event-header {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 6px;
		width: 100%;
		min-height: 100px;
		text-align: start;
		padding: 18px;
		border-radius: 12px;
		background: var(--mg-surface, #292929);
		color: inherit;
	}
	.eyebrow {
		grid-column: span 2;
		font:
			500 11px/16px Roboto,
			sans-serif;
		color: var(--mg-on-surface-variant, #aaa);
		letter-spacing: 1px;
	}
	strong {
		font:
			500 20px/26px Roboto,
			sans-serif;
		overflow-wrap: anywhere;
	}
	.section-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		min-height: 52px;
		color: inherit;
		background: transparent;
		padding: 12px 0 8px;
	}
	h2 {
		margin: 0;
		font:
			500 20px/26px Roboto,
			sans-serif;
	}
	h3 {
		flex: 1;
		margin: 0;
		font:
			500 15px/20px Roboto,
			sans-serif;
	}
	.match-card {
		margin-bottom: 12px;
		padding: 12px;
		border-radius: 10px;
		background: var(--mg-surface, #292929);
	}
	.match-title {
		align-items: flex-start;
		margin-bottom: 10px;
	}
	.badge {
		max-width: 50%;
		font:
			500 11px/16px Roboto,
			sans-serif;
		text-align: end;
		color: var(--mg-on-surface-variant, #aaa);
	}
	.badge.live {
		color: var(--mg-primary, #bea1ef);
	}
	.alliance {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 4px;
		margin-top: 4px;
		border-radius: 6px;
		padding: 2px;
	}
	.blue {
		background: #243b53;
	}
	.red {
		background: #532a30;
	}
	.alliance button {
		min-width: 0;
		min-height: 40px;
		padding: 4px;
		background: transparent;
		color: inherit;
		font:
			500 16px/22px Roboto,
			sans-serif;
	}
	.followed {
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	.match-footer {
		margin-top: 8px;
		flex-wrap: wrap;
		justify-content: space-between;
	}
	small,
	.notice,
	[role='status'],
	[role='alert'] {
		font:
			400 13px/20px Roboto,
			sans-serif;
		color: var(--mg-on-surface-variant, #aaa);
	}
	.match-footer button {
		min-height: 44px;
		padding: 4px 0;
		color: var(--mg-primary, #bea1ef);
		background: transparent;
		font:
			500 13px/18px Roboto,
			sans-serif;
	}
	.team-row {
		display: block;
		width: 100%;
		min-height: 64px;
		padding: 12px;
		margin-bottom: 8px;
		text-align: start;
		border-radius: 10px;
		color: inherit;
		background: var(--mg-surface, #292929);
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #bea1ef);
		outline-offset: 2px;
	}
</style>
