<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TeamStanding } from '#lib/data/model.ts';
	let {
		number,
		name,
		standing,
		projectedRank = null,
		inline = false,
		logoSrc,
		children,
	}: {
		number: number;
		name?: string;
		standing?: TeamStanding;
		projectedRank?: number | null;
		inline?: boolean;
		logoSrc?: string;
		children?: Snippet;
	} = $props();
	function ordinal(place: number | null | undefined) {
		if (place == null) return '—';
		const remainder = place % 100;
		const suffix =
			remainder >= 11 && remainder <= 13
				? 'th'
				: (['th', 'st', 'nd', 'rd'][place % 10] ?? 'th');
		return place + suffix;
	}
</script>

<section
	class="standing-card"
	class:inline
	aria-label={`Team ${number} standing`}
>
	<div class="standing-identity">
		{#if logoSrc}
			<img
				src={logoSrc}
				alt={name ? `${name} logo` : ''}
				width="28"
				height="28"
			/>
		{/if}
		<div>
			<h2>Team {number}</h2>
			{#if name && inline}<small title={name}>{name}</small>{/if}
		</div>
	</div>
	<dl class:has-projection={projectedRank != null}>
		<div>
			<dt>Rank</dt>
			<dd>{ordinal(standing?.rank)}</dd>
		</div>
		<div>
			<dt>Record</dt>
			<dd>{standing?.record?.replaceAll('-', '–') ?? '—'}</dd>
		</div>
		<div>
			<dt>Ranking points</dt>
			<dd>{standing?.rankingPoints ?? '—'}</dd>
		</div>
		{#if projectedRank != null}
			<div>
				<dt>Projected rank</dt>
				<dd>{ordinal(projectedRank)}</dd>
			</div>
		{/if}
	</dl>
	{#if children}
		<div class="standing-footer">{@render children()}</div>
	{/if}
</section>

<style>
	.standing-card {
		min-width: 0;
		border: 1px solid var(--mg-line-edge, #3d3d3d);
		border-radius: var(--mg-radius-md, 12px);
		background: var(--mg-surface, #262626);
		padding: 16px;
		color: inherit;
	}
	.standing-card.inline {
		background: var(--mg-base, #202020);
		display: grid;
		grid-template-columns: minmax(140px, 1fr) minmax(0, 1.15fr);
		align-items: center;
		gap: 7px 24px;
		padding: 12px 18px;
	}
	.standing-identity {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.standing-identity > div {
		min-width: 0;
	}
	.standing-identity img {
		flex: none;
		object-fit: contain;
		border-radius: 4px;
	}
	.standing-footer {
		grid-column: 1 / -1;
		min-width: 0;
	}
	h2 {
		font:
			500 19px/26px Roboto,
			sans-serif;
		margin: 0;
	}
	.inline h2 {
		font-size: 16px;
	}
	small {
		display: block;
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			400 13px/18px Roboto,
			sans-serif;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		column-gap: 8px;
		margin: 16px 0 0;
	}
	dl.has-projection {
		grid-template-columns: repeat(4, minmax(0, 1fr));
	}
	.inline dl {
		margin: 0;
	}
	dt {
		font:
			400 13px/18px Roboto,
			sans-serif;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	dd {
		margin: 5px 0 0;
		font:
			500 clamp(20px, 2.1vw, 32px)/1.18 Roboto,
			sans-serif;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
</style>
