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
	let detailed = $state(false);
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
	<div class="groups" class:single={filtered.length === 1}>
		{#each filtered as group (group.label)}
			{@const shown = group.rows.filter(
				(row) => detailed || needle || row.value !== '—',
			)}
			<section class="module" aria-label={group.label}>
				<h4>{group.label}</h4>
				{#each shown as row (row.id)}
					{#snippet content()}
						<div class="metric-head">
							<span>{row.label}</span>{#if row.detail !== false}<Glyph
									name="chevron_right"
									size={17}
								/>{/if}
						</div>
						<div class="value-line">
							<div>
								<strong>{row.value}</strong>{#if row.rank}<span class="rank"
										>{row.rank}</span
									>{/if}
							</div>
							{#if row.observations?.length}<Sparkline
									values={row.observations}
								/>{/if}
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
				{:else}<p class="empty-module">No recorded observations.</p>{/each}
			</section>
		{:else}<p class="empty">No matching metrics.</p>{/each}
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
		grid-template-columns: repeat(auto-fill, minmax(min(295px, 100%), 1fr));
		gap: 14px;
		align-items: start;
	}
	.groups.single {
		grid-template-columns: 1fr;
	}
	.groups.single .module {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
		gap: 10px;
		background: none;
		border: 0;
		overflow: visible;
	}
	.groups.single h4 {
		grid-column: 1/-1;
		padding: 2px 0 0;
	}
	.groups.single .metric {
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #262626);
		border-radius: 8px;
		padding: 14px;
	}
	.groups.single .metric:not(.static):hover {
		background: #303030;
	}
	.module {
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 9px;
		background: var(--mg-surface, #262626);
		overflow: hidden;
		min-width: 0;
	}
	h4 {
		margin: 0;
		padding: 13px 15px;
		font:
			500 16px/22px Roboto,
			sans-serif;
	}
	.metric {
		display: grid;
		gap: 5px;
		width: 100%;
		box-sizing: border-box;
		padding: 8px 15px 10px;
		border: 0;
		border-top: 1px solid var(--mg-line-subtle, #424242);
		color: inherit;
		text-align: start;
		text-decoration: none;
		background: none;
		font: inherit;
		cursor: pointer;
	}
	.metric:not(.static):hover {
		background: #ffffff06;
	}
	.metric:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	.static {
		cursor: default;
	}
	.metric-head {
		font-size: 13px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.value-line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-width: 0;
	}
	.value-line > div {
		display: flex;
		align-items: baseline;
		gap: 7px;
		min-width: 0;
		flex-wrap: wrap;
	}
	.value-line strong {
		font:
			500 22px/28px Heebo,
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
	}
	.empty-module {
		border-top: 1px solid var(--mg-line-subtle, #424242);
		padding: 12px 15px;
		margin: 0;
	}
	.empty {
		padding: 14px;
	}
</style>
