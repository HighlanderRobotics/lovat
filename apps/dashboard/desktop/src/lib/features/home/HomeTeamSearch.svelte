<script lang="ts" generics="Row extends { number: string; name: string }">
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import { onMount, type Snippet } from 'svelte';

	let {
		rows,
		rowContent,
		onclose,
		onselect,
	}: {
		rows: Row[];
		rowContent: Snippet<[Row]>;
		onclose: () => void;
		onselect: (row: Row) => void;
	} = $props();

	const listId = $props.id();
	let input: HTMLInputElement;
	let query = $state('');
	let active = $state(-1);
	const search = $derived(query.trim().toLowerCase());
	const matches = $derived(
		search
			? rows.filter(
					({ number, name }) =>
						number.startsWith(search) || name.toLowerCase().includes(search),
				)
			: [],
	);

	onMount(() => input.focus({ preventScroll: true }));

	function close() {
		input.blur();
		onclose();
	}

	function select(row: Row) {
		close();
		onselect(row);
	}

	function keydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			close();
		} else if (
			matches.length &&
			(event.key === 'ArrowDown' || event.key === 'ArrowUp')
		) {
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
		} else if (event.key === 'Enter') {
			const result =
				matches[active] ?? (matches.length === 1 ? matches[0] : undefined);
			if (result) {
				event.preventDefault();
				select(result);
			}
		}
	}
</script>

<div class="design-live-search">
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
	<button type="button" aria-label="Close search" onclick={close}>×</button>
</div>
{#if matches.length}
	<div
		class="suggestions"
		id={listId}
		role="listbox"
		aria-label="Matching teams"
	>
		{#each matches as row, index (row.number)}
			<button
				class="suggestion"
				use:teamColor={Number(row.number)}
				type="button"
				role="option"
				id={`${listId}-${index}`}
				aria-selected={index === active}
				tabindex="-1"
				onmousedown={(event) => event.preventDefault()}
				onclick={() => select(row)}
			>
				{@render rowContent(row)}
			</button>
		{/each}
	</div>
{:else if search}
	<p class="suggestions" role="status">No matching teams</p>
{/if}

<style>
	.suggestions {
		position: absolute;
		inset: 100% 12px auto;
		max-height: min(280px, calc(100dvh - var(--keyboard-inset, 0px) - 120px));
		overflow-y: auto;
		overscroll-behavior: contain;
		display: grid;
		gap: 8px;
		padding: 10px;
		border: 1px solid var(--mg-line-edge, #404040);
		border-radius: 10px;
		background: var(--mg-base, #1f1f1f);
		box-shadow: 0 8px 20px #0006;
	}
	.suggestion {
		display: block;
		min-width: 0;
		width: 100%;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		padding: 0;
		border-radius: 7px;
		cursor: pointer;
	}
	.suggestion[aria-selected='true'] {
		outline: 2px solid #b59aff;
	}
</style>
