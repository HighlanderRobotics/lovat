<script lang="ts">
	import Glyph from '#lib/components/Icon.svelte';
	import { SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	let {
		rows,
		onopen,
	}: {
		rows: readonly {
			id: string;
			label: string;
			segments: readonly { id: string; label: string; percent: number }[];
			href?: string;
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
					>{:else}<button class="open" onclick={() => onopen(row.id)}
						>{row.label}<Glyph name="chevron_right" size={18} /></button
					>{/if}
				{#if total > 0}
					<div class="bar" aria-hidden="true">
						{#each valid as segment, index (segment.id)}<div
								style:flex-grow={segment.percent}
								style:--tone={String(index % 6)}
							></div>{/each}
					</div>
					<ul>
						{#each valid as segment, index (segment.id)}<li>
								<i style:--tone={String(index % 6)}></i><span
									>{segment.label}</span
								><strong>{Math.round(segment.percent)}%</strong>
							</li>{/each}
					</ul>
				{:else}<p class="empty">No observations</p>{/if}
			</article>
		{:else}<p class="empty">No breakdowns available.</p>{/each}
	</div>
</section>

<style>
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
		grid-template-columns: repeat(auto-fit, minmax(min(310px, 100%), 1fr));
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
	.bar {
		display: flex;
		height: 12px;
		gap: 2px;
		border-radius: 4px;
		overflow: hidden;
		margin: 14px 0;
	}
	.bar div,
	i {
		background: color-mix(
			in srgb,
			var(--mg-primary, #b59aff) calc(100% - var(--tone) * 15%),
			#4b4b4b
		);
		flex-basis: 0;
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 8px;
	}
	li {
		display: grid;
		grid-template-columns: 9px minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px;
		font-size: 13px;
	}
	i {
		width: 9px;
		height: 9px;
		border-radius: 2px;
	}
	strong {
		font-variant-numeric: tabular-nums;
		font-weight: 500;
	}
	.empty {
		padding: 10px 0;
	}
</style>
