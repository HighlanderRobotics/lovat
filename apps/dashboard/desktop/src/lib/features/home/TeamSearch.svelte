<script lang="ts">
	import { favoriteTeams } from '#lib/features/team-lookup/favorites.svelte.ts';
	import { onMount } from 'svelte';
	import type { TeamStanding, TeamSummary } from '#lib/data/model.ts';
	import TeamRow from '#lib/shared/components/TeamRow.svelte';
	import { searchTeams } from '#lib/features/home/model.ts';
	let {
		account,
		teams,
		standings,
		query = $bindable(''),
		failed,
		onclose,
		onselect,
		onretry,
	}: {
		account: string;
		teams: TeamSummary[] | undefined;
		standings: TeamStanding[];
		query?: string;
		failed: boolean;
		onclose: () => void;
		onselect: (team: TeamSummary) => void;
		onretry: () => void;
	} = $props();
	let input: HTMLInputElement;
	let active = $state(-1);
	const listId = $props.id();
	const matches = $derived(
		query.trim()
			? searchTeams(teams ?? [], query)
			: favoriteTeams(account).map(
					(number) =>
						(teams ?? []).find((team) => team.number === number) ?? {
							number,
							name: `Team ${number}`,
							branding: {},
						},
				),
	);
	onMount(() => input.focus({ preventScroll: true }));
	function close() {
		input.blur();
		onclose();
	}
	function select(team: TeamSummary) {
		input.blur();
		onselect(team);
	}
	function keydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			close();
		}
		if (matches.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
			event.preventDefault();
			active =
				active < 0
					? event.key === 'ArrowDown'
						? 0
						: matches.length - 1
					: (active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) %
						matches.length;
			document
				.getElementById(`${listId}-${active}`)
				?.scrollIntoView({ block: 'nearest' });
		}
		if (event.key === 'Enter') {
			const team =
				matches[active] ?? (matches.length === 1 ? matches[0] : undefined);
			if (team) {
				event.preventDefault();
				select(team);
			}
		}
	}
</script>

<div class="search-row">
	<input
		bind:this={input}
		bind:value={query}
		oninput={() => (active = -1)}
		onkeydown={keydown}
		role="combobox"
		aria-label="Search teams"
		aria-autocomplete="list"
		aria-expanded={matches.length > 0}
		aria-controls={matches.length ? listId : undefined}
		aria-activedescendant={active >= 0 && matches[active]
			? `${listId}-${active}`
			: undefined}
		placeholder="Search teams"
		autocomplete="off"
		autocapitalize="none"
		enterkeyhint="search"
	/>
	{#if query}<button
			aria-label="Clear search"
			onclick={() => {
				query = '';
				active = -1;
				input.focus();
			}}>×</button
		>{/if}
	<button aria-label="Close search" onclick={close}>Cancel</button>
</div>
{#if failed && teams !== undefined}<p class="stale" role="status">
		Using the last loaded team directory.
	</p>{/if}
{#if teams === undefined && !matches.length}
	<div class="suggestions">
		<p role="status">
			Team directory unavailable. Search results may be incomplete.
		</p>
		<button class="retry" onclick={onretry}>Retry team directory</button>
	</div>
{:else if matches.length}
	<div
		class="suggestions"
		id={listId}
		role="listbox"
		aria-label={query.trim() ? 'Matching teams' : 'Favorite teams'}
	>
		{#each matches as team, index (team.number)}
			<button
				class="suggestion"
				role="option"
				id={`${listId}-${index}`}
				aria-selected={index === active}
				tabindex="-1"
				onmousedown={(event) => event.preventDefault()}
				onclick={() => select(team)}
			>
				<TeamRow
					{team}
					standing={standings.find((row) => row.team.number === team.number)}
				/>
			</button>
		{/each}
	</div>
{:else if query.trim()}<p class="suggestions" role="status">
		No matching teams
	</p>{/if}

<style>
	.search-row {
		display: flex;
		gap: 8px;
		align-items: center;
		min-height: 44px;
	}
	input {
		width: 0;
		flex: 1;
		min-height: 44px;
		border-radius: 8px;
		background: var(--mg-surface, #292929);
		color: inherit;
		padding: 8px 12px;
		font:
			400 15px/20px Roboto,
			sans-serif;
	}
	button {
		color: inherit;
		background: transparent;
		min-height: 44px;
		padding: 4px 8px;
	}
	.stale {
		font-size: 12px;
		margin: 0;
	}
	.suggestions {
		position: absolute;
		top: 100%;
		left: 12px;
		right: 12px;
		max-height: min(280px, calc(100dvh - var(--keyboard-inset, 0px) - 120px));
		overflow: auto;
		z-index: 3;
		margin: 0;
		display: grid;
		gap: 8px;
		padding: 10px;
		background: var(--mg-base, #1f1f1f);
		border: 1px solid var(--mg-line-edge, #404040);
		border-radius: 10px;
		box-shadow: 0 8px 20px #0006;
	}
	.suggestion {
		width: 100%;
		text-align: start;
		padding: 10px;
		border-radius: 8px;
		background: var(--mg-surface, #292929);
	}
	.suggestion[aria-selected='true'],
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #bea1ef);
		outline-offset: -2px;
	}
</style>
