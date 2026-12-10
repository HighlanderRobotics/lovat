<script lang="ts">
	import { Select } from '@highlanderrobotics/magnolia-svelte/v2';

	let {
		items,
		value,
		onchange,
	}: {
		items: { value: string; label: string }[];
		value: string;
		onchange: (value: string | null) => void;
	} = $props();
</script>

<div class="source">
	<Select label="Data source" {items} bind:value={() => value, onchange} />
</div>

<style>
	.source :global(.mg2-select > label) {
		position: absolute;
		z-index: -1;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.source :global(.mg2-select-button) {
		min-height: 44px;
	}
	.source :global(.mg2-listbox) {
		top: calc(100% + 4px);
		display: grid;
		gap: 4px;
		padding: 4px;
	}
	.source :global(.mg2-listbox [role='option']) {
		min-height: 44px;
		padding: 8px 8px;
		font-size: var(--mg-v2-type-body-size, 15px);
		line-height: var(--mg-v2-type-body-line, 22px);
	}
</style>
