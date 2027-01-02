<script lang="ts">
	let {
		label,
		items,
		value = $bindable(''),
	}: {
		label: string;
		items: { value: string; label: string; disabled?: boolean }[];
		value?: string;
	} = $props();
</script>

<!-- This is a control group that filters a shared table, not a set of
     tabpanels. Reuse the Magnolia segmented appearance with button semantics. -->
<div class="mg2-segmented">
	<div class="mg-tab-list" role="group" aria-label={label}>
		{#each items as item (item.value)}
			<button
				type="button"
				class="mg-pill primary"
				aria-pressed={value === item.value}
				disabled={item.disabled}
				onclick={() => (value = item.value)}>{item.label}</button
			>
		{/each}
	</div>
</div>

<style>
	.mg2-segmented {
		max-width: 100%;
	}
	.mg-tab-list {
		width: max-content;
	}
	.mg-tab-list button {
		flex: 0 0 auto;
		padding-inline: 16px;
	}
	/* Match Magnolia's selected segment for an aria-pressed filter button. */
	.mg-tab-list button[aria-pressed='true'] {
		background: var(--mg-v2-color-bg-control-selected);
		color: var(--mg-v2-color-fg-primary);
		font-weight: 500;
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.07),
			0 1px 0.5px rgba(0, 0, 0, 0.4);
	}
</style>
