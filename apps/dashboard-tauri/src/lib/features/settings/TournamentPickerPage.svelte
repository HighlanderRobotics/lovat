<script lang="ts">
	import {
		IconButton,
		SearchField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { TournamentSummary } from '#lib/data/model.ts';

	let { session, onaction }: FeaturePageProps = $props();
	let query = $state('');
	let tournaments = $state<TournamentSummary[]>();
	let failed = $state(false);
	let choosing = $state<string | null>();
	let chooseFailed = $state(false);
	let request = 0;

	// Search the server as the query changes, ignoring responses that arrive late.
	$effect(() => {
		const term = query;
		const id = ++request;
		const timer = setTimeout(
			() => {
				failed = false;
				session.data.listTournaments(term).then(
					(result) => {
						if (id === request) tournaments = result;
					},
					() => {
						if (id === request) failed = true;
					},
				);
			},
			term ? 150 : 0,
		);
		return () => clearTimeout(timer);
	});

	// While a choice loads, show it as selected rather than the cleared event.
	const current = $derived(
		choosing !== undefined ? choosing : (session.event?.id ?? null),
	);
	const yours = $derived((tournaments ?? []).filter((t) => t.participant));
	const others = $derived((tournaments ?? []).filter((t) => !t.participant));

	const date = (seconds: number | null) =>
		seconds === null
			? ''
			: new Intl.DateTimeFormat('en-US', {
					month: 'short',
					day: 'numeric',
					year: 'numeric',
				}).format(new Date(seconds * 1000));

	async function choose(tournament: TournamentSummary | null) {
		choosing = tournament?.key ?? null;
		chooseFailed = false;
		try {
			await session.selectTournament(tournament);
			onaction({ type: 'navigation.back' });
		} catch {
			chooseFailed = true;
		} finally {
			choosing = undefined;
		}
	}
</script>

{#snippet option(tournament: TournamentSummary)}
	<button
		class="option"
		aria-pressed={current === tournament.key}
		disabled={choosing !== undefined}
		onclick={() => choose(tournament)}
	>
		<span class="text">
			<span class="name">{tournament.name}</span>
			<span class="detail"
				>{[tournament.location, date(tournament.startDate)]
					.filter(Boolean)
					.join(' · ')}</span
			>
		</span>
		{#if choosing === tournament.key}<span class="status">Loading…</span
			>{:else if current === tournament.key}<img
				src="/design-assets/match-schedule/check-blue.svg"
				width="18"
				height="18"
				alt="Selected"
			/>{/if}
	</button>
{/snippet}

<section class="picker-page">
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
		<h1>At tournament</h1>
		<span></span>
	</header>

	<div class="search">
		<SearchField
			label="Search tournaments"
			placeholder="Search tournaments"
			bind:value={query}
		/>
	</div>

	<div class="picker-body" data-layout-role="body">
		{#if chooseFailed}
			<p class="notice" role="alert">
				Couldn’t load that tournament’s data. Try again.
			</p>
		{/if}
		{#if failed}
			<p class="notice" role="alert">
				Couldn’t load tournaments. Check your connection and try again.
			</p>
		{:else if !tournaments}
			{#each [0, 1, 2, 3] as _}<div
					class="option skeleton"
					aria-hidden="true"
				></div>{/each}
		{:else}
			<button
				class="option"
				aria-pressed={current === null}
				disabled={choosing !== undefined}
				onclick={() => choose(null)}
			>
				<span class="text"><span class="name">None</span></span>
				{#if current === null}<img
						src="/design-assets/match-schedule/check-blue.svg"
						width="18"
						height="18"
						alt="Selected"
					/>{/if}
			</button>
			{#if yours.length}
				<h2>Your team’s events</h2>
				{#each yours as tournament (tournament.key)}{@render option(
						tournament,
					)}{/each}
			{/if}
			{#if others.length}
				<h2>{yours.length ? 'Other events' : 'Events'}</h2>
				{#each others as tournament (tournament.key)}{@render option(
						tournament,
					)}{/each}
			{/if}
			{#if !yours.length && !others.length}
				<p class="notice">No tournaments match “{query}”.</p>
			{/if}
		{/if}
	</div>
</section>

<style>
	.picker-page {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: var(--mg-base, #1f1f1f);
		color: #e6e6e6;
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
			500 var(--mg-text-title-sm, 17px) / var(--mg-text-title-sm-lh, 24px)
				Roboto,
			sans-serif;
	}
	.search {
		padding: 16px 26px 10px;
	}
	.picker-body {
		flex: 1;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 0 26px calc(120px + env(safe-area-inset-bottom));
	}
	h2 {
		margin: 12px 10px 0;
		color: #9a9a9a;
		font:
			500 13px/18px Roboto,
			sans-serif;
	}
	.option {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		min-height: 56px;
		padding: 10px 14px;
		border-radius: 10px;
		background: #292929;
		color: inherit;
		text-align: start;
	}
	.option[aria-pressed='true'] {
		outline: 1px solid #615279;
		outline-offset: -1px;
		background: #2e2a38;
	}
	.option:disabled {
		opacity: 1;
	}
	.text {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.name {
		font:
			400 15px/20px Roboto,
			sans-serif;
	}
	.detail,
	.status {
		color: #9a9a9a;
		font-size: 13px;
	}
	.skeleton {
		animation: pulse 1.2s ease-in-out infinite alternate;
	}
	@keyframes pulse {
		from {
			opacity: 0.5;
		}
		to {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.skeleton {
			animation: none;
		}
	}
	.notice {
		margin: 8px 4px;
		color: #9a9a9a;
	}
</style>
