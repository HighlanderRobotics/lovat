<script lang="ts">
	import Glyph from '#lib/components/Icon.svelte';
	import Sparkline from './Sparkline.svelte';
	import type { MetricGroup, MetricRow } from './metric-cards';
	let {
		groups,
		onopen,
	}: { groups: readonly MetricGroup[]; onopen: (id: string) => void } =
		$props();
	function open(event: MouseEvent, row: MetricRow) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		if (row.detail !== false) onopen(row.id);
	}
</script>

<section class="metric-workspace" aria-label="Team metrics">
	<div class="groups">
		{#each groups.filter((group) => group.rows.length) as group (group.label)}
			<section class="metric-group" aria-label={group.label}>
				<h4 class="group-heading">{group.label}</h4>
				<div class="cards">
					{#each group.rows as row (row.id)}
						{#snippet content()}
							<div class="metric-head">
								<h4>{row.label}</h4>
								{#if row.detail !== false}<Glyph
										name="chevron_right"
										size={17}
									/>{/if}
							</div>
							<div class="value-line" class:long={row.value.length >= 8}>
								<div>
									<strong>{row.value === '--' ? '—' : row.value}</strong
									>{#if row.rank}<span class="rank">{row.rank}</span>{/if}
								</div>
								<Sparkline
									values={row.observations ?? []}
									label={row.trendLabel ??
										'Trend across available observations'}
									unavailable={row.trendUnavailable ?? false}
								/>
							</div>
						{/snippet}
						{#if row.href}<a
								class="metric"
								href={row.href}
								aria-label={row.accessibleLabel ?? row.label}
								onclick={(e) => open(e, row)}>{@render content()}</a
							>{:else if row.detail !== false}<button
								class="metric"
								type="button"
								aria-label={row.accessibleLabel ?? row.label}
								onclick={() => onopen(row.id)}>{@render content()}</button
							>{:else}<div class="metric static">{@render content()}</div>{/if}
					{/each}
				</div>
			</section>
		{:else}<p class="empty">No recorded observations.</p>{/each}
	</div>
</section>

<style>
	.metric-workspace {
		padding-top: 16px;
	}
	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(470px, 100%), 1fr));
		gap: 18px;
		align-items: start;
	}
	.metric-group {
		min-width: 0;
	}
	.group-heading {
		font:
			500 16px/22px Roboto,
			sans-serif;
		margin: 0 0 8px;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(170px, 100%), 1fr));
		gap: 9px;
		align-items: stretch;
	}
	.metric {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
		box-sizing: border-box;
		padding: 12px 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 9px;
		color: inherit;
		text-align: start;
		text-decoration: none;
		background: var(--mg-surface, #262626);
		font: inherit;
		cursor: pointer;
		min-height: 88px;
	}
	.metric:not(.static):hover {
		background: #303030;
	}
	.metric:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	.static {
		cursor: default;
	}
	.metric-head {
		font-size: 14px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	h4 {
		font:
			400 14px/20px Roboto,
			sans-serif;
		margin: 0;
	}
	.value-line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 5px;
		min-width: 0;
		margin-top: auto;
	}
	.value-line > div {
		display: flex;
		align-items: baseline;
		gap: 5px;
		min-width: 0;
		flex-wrap: nowrap;
	}
	.value-line.long :global(svg) {
		width: 45px;
	}
	.value-line strong {
		white-space: nowrap;
		font:
			500 24px/29px Heebo,
			Roboto,
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	.rank {
		font-size: 12px;
		color: var(--mg-primary, #b59aff);
	}
	.empty {
		padding: 14px;
	}
</style>
