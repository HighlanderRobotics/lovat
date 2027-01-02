<script lang="ts">
	import { SearchField } from '@highlanderrobotics/magnolia-svelte/v2';
	import Glyph from '#lib/components/Icon.svelte';
	import Sparkline from './Sparkline.svelte';
	import type { MetricGroup, MetricRow } from './metric-cards';
	let {
		groups,
		onopen,
	}: { groups: readonly MetricGroup[]; onopen: (id: string) => void } =
		$props();
	let query = $state('');
	let detailed = $state(false);
	const needle = $derived(query.trim().toLowerCase());
	const filtered = $derived(
		groups
			.map((group) => ({
				...group,
				rows: group.rows.filter(
					(row) =>
						!needle ||
						row.label.toLowerCase().includes(needle) ||
						group.label.toLowerCase().includes(needle),
				),
			}))
			.filter((group) => group.rows.length),
	);
	const total = $derived(
		filtered.reduce((sum, group) => sum + group.rows.length, 0),
	);
	function open(event: MouseEvent, row: MetricRow) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		if (row.detail !== false) onopen(row.id);
	}
</script>

<section class="metric-workspace" aria-label="Team metrics">
	<div class="title">
		<div>
			<h3>Team metrics</h3>
			<p>{total} {total === 1 ? 'metric' : 'metrics'}</p>
		</div>
		<div class="actions">
			<button
				class="details"
				type="button"
				aria-pressed={detailed}
				onclick={() => (detailed = !detailed)}
				>{detailed ? 'Hide details' : 'Show details'}</button
			>
			<div class="search">
				<SearchField
					label="Search metrics"
					placeholder="Search metrics"
					bind:value={query}
				/>
			</div>
		</div>
	</div>
	<div class="groups">
		{#each filtered as group (group.label)}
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
							{#if detailed && (row.samples != null || row.range)}<div
									class="extra"
								>
									{#if row.samples != null}<span>{row.samples} samples</span
										>{/if}{#if row.range}<span>{row.range}</span>{/if}
								</div>{/if}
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
		{:else}<p class="empty">
				{needle ? 'No matching metrics.' : 'No recorded observations.'}
			</p>{/each}
	</div>
</section>

<style>
	.title {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 14px;
	}
	h3 {
		font:
			500 20px/26px Roboto,
			sans-serif;
		margin: 0;
	}
	p {
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		font:
			400 13px/18px Roboto,
			sans-serif;
		margin: 3px 0 0;
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}
	.details {
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 7px;
		background: none;
		color: inherit;
		min-height: 36px;
		padding: 0 12px;
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.details[aria-pressed='true'] {
		background: var(--mg-v2-color-bg-control-selected, #363636);
	}
	.search {
		width: 230px;
		max-width: 100%;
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
	.extra {
		font-size: 12px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		display: flex;
		justify-content: space-between;
		gap: 8px;
		flex-wrap: wrap;
		border-top: 1px solid var(--mg-line-subtle, #424242);
		padding-top: 8px;
	}
	.empty {
		padding: 14px;
	}
</style>
