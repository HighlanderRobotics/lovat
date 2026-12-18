<script lang="ts">
	import {
		IconButton,
		Button,
		Card,
		Radio,
		SearchField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { TournamentSummary } from '#lib/data/model.ts';

	let { session, onaction, desktop = false }: FeaturePageProps = $props();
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
	const dateFormat = new Intl.DateTimeFormat(undefined, {
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC',
	});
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
		{#if !desktop}<span class="indicator"
				><Radio
					label=""
					aria-label={tournament.name}
					value={tournament.key}
					group={current}
				/></span
			>{/if}<span class="name">{tournament.name}</span>{#if desktop}<span
				class="details"
				>{tournament.startDate
					? dateFormat.format(tournament.startDate * 1000)
					: (tournament.location ?? '—')}</span
			>{/if}
	</button>
{/snippet}

{#snippet options()}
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
			>{#if !desktop}<span class="indicator"
					><Radio
						label=""
						aria-label="None"
						value=""
						group={current ?? ''}
					/></span
				>{/if}<span class="name">None</span></button
		>
		{#each [...yours, ...others] as tournament (tournament.key)}{@render option(
				tournament,
			)}{/each}
		{#if !yours.length && !others.length}
			<p class="notice">No tournaments match “{query}”.</p>
		{/if}
	{/if}
{/snippet}

{#snippet apply()}
	<Button
		disabled={choosing !== undefined || selected === undefined}
		onclick={() => choose(selected ?? null)}
		>{desktop ? 'Apply' : 'Apply changes'}</Button
	>
{/snippet}

<section class="picker-page" class:desktop>
	{#if desktop}
		<header class="desktop-header">
			<div>
				<p>Settings</p>
				<h1>Choose tournament</h1>
			</div>
			{@render apply()}
		</header>
		<div class="desktop-picker-body" data-layout-role="body">
			<div class="desktop-search">
				<SearchField
					label="Search tournaments"
					placeholder="Search tournaments"
					bind:value={query}
				/>
			</div>
			<div class="desktop-picker-grid">
				<Card title="Available tournaments">
					<div class="desktop-picker-column-labels">
						<span>Tournament</span><span>Details</span>
					</div>
					{@render options()}
				</Card>
				<Card title="Selection">
					<dl>
						<div>
							<dt>Mode</dt>
							<dd>Active event</dd>
						</div>
						<div>
							<dt>Selected tournament</dt>
							<dd>
								{selected === undefined
									? (session.event?.name ?? 'None')
									: (selected?.name ?? 'None')}
							</dd>
						</div>
						<div>
							<dt>Applied to</dt>
							<dd>Dashboard analysis</dd>
						</div>
					</dl>
				</Card>
			</div>
		</div>
	{:else}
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
			{@render options()}
		</div>
		<div class="picker-footer">{@render apply()}</div>
	{/if}
</section>

<style>
	.desktop {
		background: var(--mg-background, #171717);
	}
	.desktop-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 26px clamp(20px, 2.5vw, 32px) 18px;
	}
	.desktop-header p {
		margin: 0;
		font-size: 13px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.desktop-header h1 {
		text-align: start;
		font-size: var(--mg-text-title-lg, 28px);
		line-height: var(--mg-text-title-lg-lh, 36px);
	}
	.desktop-picker-body {
		overflow: auto;
		padding: 0 clamp(20px, 2.5vw, 32px) 32px;
	}
	.desktop-search {
		width: min(100%, 300px);
		margin-bottom: 18px;
	}
	.desktop-picker-grid {
		display: grid;
		align-items: start;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 20px;
	}
	.desktop-picker-column-labels,
	.desktop .option {
		display: grid;
		grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
		gap: 12px;
	}
	.desktop-picker-column-labels {
		padding-block: 8px;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
	}
	.desktop .option {
		background: transparent;
		min-height: 44px;
		border-bottom: 1px solid var(--mg-line-subtle, #353535);
		border-radius: 0;
	}
	.desktop .option[aria-pressed='true'] {
		background: var(--mg-selected, #444);
	}
	.desktop .option:hover {
		background: var(--mg-hover, #383838);
	}
	.desktop .details {
		color: var(--mg-fg-secondary, #b7b7b7);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.desktop dl,
	.desktop dd {
		margin: 0;
	}
	.desktop dl > div {
		display: grid;
		gap: 3px;
		padding: 8px 0;
	}
	.desktop dl > div + div {
		border-top: 1px solid var(--mg-line-subtle, #353535);
	}
	.desktop dt {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
	}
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
