<script lang="ts">
	import { favoriteTeams } from '#lib/features/team-lookup/favorites.svelte.ts';
	import { onMount } from 'svelte';
	import type {
		ScheduledMatch,
		TeamStanding,
		TeamSummary,
	} from '#lib/data/model.ts';
	import TeamRow from '#lib/shared/components/TeamRow.svelte';
	import { searchTeams } from '#lib/features/home/model.ts';
	let {
		account,
		teams,
		standings,
		matches: scheduleMatches,
		onmatchselect,
		query = $bindable(''),
		failed,
		onclose,
		onselect,
		onretry,
	}: {
		account: string;
		teams: TeamSummary[] | undefined;
		standings: TeamStanding[];
		matches?: readonly ScheduledMatch[];
		onmatchselect?: (match: ScheduledMatch) => void;
		query?: string;
		failed: boolean;
		onclose: () => void;
		onselect: (team: TeamSummary) => void;
		onretry: () => void;
	} = $props();
	let input: HTMLInputElement;
	let active = $state(-1);
	const listId = $props.id();
	const teamMatches = $derived(
		query.trim()
			? searchTeams(teams ?? [], query)
			: favoriteTeams(account)
					.filter(
						(number) =>
							!(teams ?? []).find((team) => team.number === number)
								?.robotBuildId,
					)
					.map(
						(number) =>
							(teams ?? []).find((team) => team.number === number) ?? {
								number,
								name: `Team ${number}`,
								branding: {},
							},
					),
	);
	const matchName = (match: ScheduledMatch) =>
		match.level === 'qualification'
			? `Qualification ${match.number}`
			: `Elimination ${match.number}`;
	const matches = $derived([
		...teamMatches.map((team) => ({
			type: 'team' as const,
			team,
			key: `team:${team.number}`,
		})),
		...(query.trim() && onmatchselect
			? (scheduleMatches ?? [])
					.filter((match) => {
						const term = query.trim().toLocaleLowerCase().replace(/\s+/g, '');
						return [String(match.number), match.label, matchName(match)].some(
							(value) =>
								value.toLocaleLowerCase().replace(/\s+/g, '').startsWith(term),
						);
					})
					.slice(0, 8)
					.map((match) => ({
						type: 'match' as const,
						match,
						key: `match:${match.key}`,
					}))
			: []),
	]);
	onMount(() => input.focus({ preventScroll: true }));
	function close() {
		input.blur();
		onclose();
	}
	function select(option: (typeof matches)[number]) {
		input.blur();
		if (option.type === 'team') onselect(option.team);
		else onmatchselect?.(option.match);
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
		aria-label={onmatchselect ? 'Search teams or matches' : 'Search teams'}
		aria-autocomplete="list"
		aria-expanded={matches.length > 0}
		aria-controls={matches.length ? listId : undefined}
		aria-activedescendant={active >= 0 && matches[active]
			? `${listId}-${active}`
			: undefined}
		placeholder={onmatchselect ? 'Search teams or matches' : 'Search teams'}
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
		aria-label={query.trim()
			? onmatchselect
				? 'Matching teams and matches'
				: 'Matching teams'
			: 'Favorite teams'}
	>
		{#each matches as option, index (option.key)}
			<button
				class="suggestion"
				role="option"
				id={`${listId}-${index}`}
				aria-selected={index === active}
				tabindex="-1"
				onmousedown={(event) => event.preventDefault()}
				onclick={() => select(option)}
			>
				{#if option.type === 'team'}<TeamRow
						team={option.team}
						standing={standings.find(
							(row) => row.team.number === option.team.number,
						)}
					/>{:else}{matchName(option.match)}{/if}
			</button>
		{/each}
	</div>
{:else if query.trim()}<p class="suggestions" role="status">
		{onmatchselect ? 'No matching teams or matches' : 'No matching teams'}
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
