<script lang="ts">
	import {
		IconButton,
		Button,
		Radio,
		SearchField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { TournamentSummary } from '#lib/data/model.ts';

	let { session, onaction }: FeaturePageProps = $props();
	let query = $state('');
	let searching = $state(false);
	let selected = $state<TournamentSummary | null | undefined>();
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
		selected !== undefined
			? (selected?.key ?? null)
			: (session.event?.id ?? null),
	);
	const yours = $derived((tournaments ?? []).filter((t) => t.participant));
	const others = $derived((tournaments ?? []).filter((t) => !t.participant));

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
		onclick={() => (selected = tournament)}
	>
		<span class="indicator"
			><Radio
				label=""
				aria-label={tournament.name}
				value={tournament.key}
				group={current}
			/></span
		><span class="name">{tournament.name}</span>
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
		<h1>At Tournament</h1>
		<IconButton
			label="Search tournaments"
			variant="tertiary"
			onclick={() => (searching = !searching)}
			>{#snippet icon()}<img
					src="/design-assets/cc651.svg"
					width="24"
					height="24"
					alt=""
				/>{/snippet}</IconButton
		>
	</header>

	{#if searching}<div class="search">
			<SearchField
				label="Search tournaments"
				placeholder="Search tournaments"
				bind:value={query}
			/>
		</div>{/if}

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
				onclick={() => (selected = null)}
				><span class="indicator"
					><Radio
						label=""
						aria-label="None"
						value=""
						group={current ?? ''}
					/></span
				><span class="name">None</span></button
			>
			{#each [...yours, ...others] as tournament (tournament.key)}{@render option(
					tournament,
				)}{/each}
			{#if !yours.length && !others.length}
				<p class="notice">No tournaments match “{query}”.</p>
			{/if}
		{/if}
	</div>
	<div class="picker-footer">
		<Button
			disabled={choosing !== undefined || selected === undefined}
			onclick={() => choose(selected ?? null)}>Apply changes</Button
		>
	</div>
</section>

<style>
	.indicator {
		width: 20px;
		flex-shrink: 0;
		pointer-events: none;
	}
	.indicator :global(.mg2-choice) {
		min-height: 20px;
		padding: 0;
		width: 20px;
		gap: 0;
	}
	.picker-footer {
		position: absolute;
		bottom: 26px;
		left: 26px;
		right: 26px;
	}
	.picker-footer :global(.mg2-button) {
		width: 100%;
	}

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
		padding: 12px 4px 9px;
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
		gap: 5px;
		padding: 0 26px calc(120px + env(safe-area-inset-bottom));
	}

	.option {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		min-height: 44px;
		flex-shrink: 0;
		padding: 10px 8px;
		border-radius: 7px;
		background: #292929;
		color: inherit;
		text-align: start;
	}
	.option[aria-pressed='true'] {
		background: #292929;
	}
	.option:disabled {
		opacity: 1;
	}

	.name {
		font:
			400 15px/20px Roboto,
			sans-serif;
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
