<script lang="ts">
	import Glyph from '#lib/components/Icon.svelte';
	import Segments from '../Segments.svelte';
	import { SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	let {
		rows,
		onopen,
	}: {
		rows: readonly {
			id: string;
			label: string;
			segments: readonly {
				id: string;
				label: string;
				percent: number;
			}[];
			href?: string;
			detail?: boolean;
		}[];
		onopen: (id: string) => void;
	} = $props();
	let query = $state('');
	const visible = $derived(
		rows.filter((row) =>
			row.label.toLowerCase().includes(query.trim().toLowerCase()),
		),
	);
	function navigate(event: MouseEvent, id: string) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		onopen(id);
	}
</script>

<section aria-label="Team breakdowns" class="breakdown-workspace">
	<div class="title">
		<div>
			<h3>Breakdowns</h3>
			<p>{visible.length} distributions</p>
		</div>
		<div class="search">
			<SearchField
				label="Search breakdowns"
				placeholder="Search breakdowns"
				bind:value={query}
			/>
		</div>
	</div>
	<div class="grid">
		{#each visible as row (row.id)}
			{@const valid = row.segments.filter(
				(segment) => Number.isFinite(segment.percent) && segment.percent > 0,
			)}
			{@const total = valid.reduce((sum, segment) => sum + segment.percent, 0)}
			<article>
				{#if row.href}<a href={row.href} onclick={(e) => navigate(e, row.id)}
						>{row.label}<Glyph name="chevron_right" size={18} /></a
					>{:else if row.detail !== false}<button
						class="open"
						onclick={() => onopen(row.id)}
						>{row.label}<Glyph name="chevron_right" size={18} /></button
					>{:else}<h4>{row.label}</h4>{/if}
				{#if total > 0}<Segments segments={valid} large />{:else}<p
						class="empty"
					>
						No observations
					</p>{/if}
			</article>
		{:else}<p class="empty">No breakdowns available.</p>{/each}
	</div>
</section>

<style>
	h4 {
		font:
			500 16px/22px Roboto,
			sans-serif;
		margin: 0;
	}
	.title {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 12px;
	}
	h3 {
		font:
			500 18px/24px Roboto,
			sans-serif;
		margin: 0;
	}
	p {
		margin: 3px 0 0;
		font-size: 12px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
	.search {
		width: 260px;
		max-width: 100%;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(430px, 100%), 1fr));
		gap: 12px;
		align-items: start;
	}
	article {
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		padding: 14px;
		min-width: 0;
		background: var(--mg-surface, #262626);
	}
	a,
	.open {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		font:
			500 16px/22px Roboto,
			sans-serif;
		background: none;
		color: inherit;
		text-decoration: none;
		border: 0;
		padding: 0;
		width: 100%;
		cursor: pointer;
		text-align: left;
	}
	.empty {
		padding: 10px 0;
	}
</style>
