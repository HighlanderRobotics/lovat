<script lang="ts">
	import {
		IconButton,
		SearchField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { RouteName } from '#lib/app/routing/routes.ts';
	import {
		rankingMode,
		rankingModes,
		rankingRows,
		type RankingMode,
	} from './model.ts';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';

	let { session, route, onaction }: FeaturePageProps = $props();
	const mode = $derived(rankingMode(route));
	const query = $derived(session.values['search:rankings'] ?? '');
	const rows = $derived(
		rankingRows(session.standings, session.event?.id ?? '', mode, query),
	);
	const available = $derived(
		rankingRows(session.standings, session.event?.id ?? '', mode).some(
			(row) => row.value !== null,
		),
	);
	let refreshing = $state(false);
	let failed = $state(false);
	let body: HTMLDivElement;
	const shown = (value: string | number | null) =>
		value === null ? '—' : String(value);
	const scrollKey = () => `rankings:${session.event?.id}:${mode}`;
	function changeMode(next: RankingMode) {
		session.scrolls[scrollKey()] = body.scrollTop;
		const target: RouteName =
			next === 'official'
				? 'scouting.rankings'
				: next === 'score'
					? 'scouting.rankings.score'
					: 'scouting.rankings.record';
		onaction({ type: 'navigation.open', route: target });
	}
	async function refresh() {
		if (!session.event || refreshing) return;
		const eventId = session.event.id;
		const revision = session.dataRevision;
		refreshing = true;
		failed = false;
		try {
			const standings = await session.data.listStandings(eventId);
			if (session.event?.id === eventId && session.dataRevision === revision)
				session.standings = standings;
		} catch {
			failed = true;
		} finally {
			refreshing = false;
		}
	}
	$effect(() => {
		const key = scrollKey();
		untrack(() => {
			if (body) body.scrollTop = session.scrolls[key] ?? 0;
		});
		return () => {
			if (body) session.scrolls[key] = body.scrollTop;
		};
	});
</script>

<section class="rankings-page">
	<header>
		<IconButton
			variant="tertiary"
			label="Back"
			onclick={() => onaction({ type: 'navigation.back' })}
		>
			{#snippet icon()}<img
					src="/design-assets/match-schedule/back.svg"
					width="20"
					height="20"
					alt=""
				/>{/snippet}
		</IconButton>
		<h1>Team Rankings</h1>
		<IconButton
			variant="tertiary"
			label="Refresh rankings"
			disabled={refreshing}
			onclick={refresh}
		>
			{#snippet icon()}<img
					src="/design-assets/match-schedule/refresh.svg"
					width="20"
					height="20"
					alt=""
				/>{/snippet}
		</IconButton>
	</header>
	<p class="event">{session.event?.name ?? 'No tournament selected'}</p>
	<nav
		aria-label="Ranking mode"
		use:tabFocus={{ key: 'rankings', active: mode, variant: 'tabs' }}
	>
		{#each rankingModes as item}
			<button
				data-motion-tab={item.mode}
				aria-pressed={mode === item.mode}
				onclick={() => changeMode(item.mode)}>{item.label}</button
			>
		{/each}
	</nav>
	<div class="search">
		<SearchField
			label="Search teams"
			placeholder="Search teams"
			value={query}
			oninput={(event) => {
				session.values['search:rankings'] = event.currentTarget.value;
				body.scrollTop = 0;
			}}
		/>
	</div>
	<div class="rankings-body" data-layout-role="body" bind:this={body}>
		{#if refreshing}<p role="status">Refreshing rankings…</p>{/if}
		{#if failed}<p role="alert">
				Couldn’t refresh rankings. Showing the last loaded standings.
			</p>
			<button class="retry" onclick={refresh}>Retry</button>{/if}
		{#if mode === 'score'}<p class="definition">
				Average official alliance score, not individual robot contribution.
			</p>{:else if mode === 'record'}<p class="definition">
				Wins–losses–ties, ordered by wins divided by played matches.
			</p>{/if}
		{#if !available}
			<p role="status">
				{mode === 'official'
					? 'Official rankings have not been published.'
					: mode === 'score'
						? 'Average scores are unavailable for this event.'
						: 'Records are unavailable for this event.'}
			</p>
		{:else if !rows.length}
			<p role="status">No matching teams.</p>
			<button
				class="retry"
				onclick={() => (session.values['search:rankings'] = '')}
				>Clear search</button
			>
		{:else}
			{#each rows as { standing, rank } (standing.team.number)}
				<button
					class="team-row"
					onclick={() =>
						onaction({ type: 'lookup.team', team: standing.team.number })}
				>
					<span
						class="logo"
						style:background={standing.team.branding.color ??
							'var(--mg-surface, #292929)'}
					>
						{#if standing.team.branding.logo}<img
								src={standing.team.branding.logo}
								width="30"
								height="30"
								alt=""
							/>{/if}
					</span>
					<span class="identity"
						><strong>{standing.team.number} - {standing.team.name}</strong
						><small
							>{mode === 'official' ? '' : `#${shown(standing.rank)} / `}{shown(
								standing.rankingPoints,
							)} RP / {shown(standing.played)} QM</small
						></span
					>
					<span class="value"
						>{mode === 'official'
							? shown(rank)
							: mode === 'record'
								? shown(standing.record)
								: shown(standing.averageScore)}{#if mode !== 'official'}<small
								>Rank {shown(rank)}</small
							>{/if}</span
					>
				</button>
			{/each}
		{/if}
	</div>
</section>

<style>
	.rankings-page {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: var(--mg-base, #1f1f1f);
		color: var(--mg-on-base, #e6e6e6);
	}
	header {
		display: grid;
		grid-template-columns: 44px 1fr 44px;
		align-items: center;
		padding: 12px 4px 0;
	}
	h1 {
		margin: 0;
		text-align: center;
		font:
			500 17px/24px Roboto,
			sans-serif;
	}
	.event {
		text-align: center;
		margin: 8px 20px;
		font-size: 13px;
		color: var(--mg-on-surface-variant, #aaa);
	}
	nav {
		position: relative;
		display: flex;
		margin: 8px 26px;
		border-radius: 10px;
		background: var(--mg-surface, #292929);
	}
	nav button {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		padding: 8px 4px;
		color: inherit;
		font:
			500 13px/18px Roboto,
			sans-serif;
		background: transparent;
		z-index: 1;
	}
	.search {
		padding: 8px 26px 12px;
	}
	.rankings-body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		padding: 0 26px calc(120px + env(safe-area-inset-bottom));
	}
	.team-row {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		min-height: 64px;
		margin-bottom: 8px;
		padding: 12px;
		text-align: start;
		background: var(--mg-surface, #292929);
		color: inherit;
		border-radius: 10px;
	}
	.logo {
		width: 38px;
		height: 38px;
		flex-shrink: 0;
		display: grid;
		place-items: center;
		border-radius: 8px;
	}
	.identity {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 4px;
	}
	strong {
		font:
			500 15px/20px Roboto,
			sans-serif;
		overflow-wrap: anywhere;
	}
	small {
		display: block;
		font:
			400 12px/18px Roboto,
			sans-serif;
		color: var(--mg-on-surface-variant, #aaa);
	}
	.value {
		flex-shrink: 0;
		text-align: end;
		font:
			500 18px/24px Roboto,
			sans-serif;
	}
	.definition,
	[role='status'],
	[role='alert'] {
		font:
			400 13px/20px Roboto,
			sans-serif;
		color: var(--mg-on-surface-variant, #aaa);
	}
	.retry {
		min-height: 44px;
		padding: 8px 16px;
		color: inherit;
		border: 1px solid currentColor;
		border-radius: 8px;
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #bea1ef);
		outline-offset: 2px;
	}
</style>
