<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { picklistIconOptions, type PicklistIcon } from './icons.ts';
	let {
		value,
		onchange,
	}: { value: PicklistIcon; onchange: (icon: PicklistIcon) => void } = $props();
</script>

<div class="icon-picker">
	<span>Picklist icon</span>
	<div class="icon-options" role="group" aria-label="Picklist icon">
		{#each picklistIconOptions as icon (icon.name)}
			<button
				type="button"
				aria-label={icon.label}
				title={icon.label}
				aria-pressed={value === icon.name}
				class:chosen={value === icon.name}
				onclick={() => onchange(icon.name)}
			>
				<Icon name={icon.name} size={22} />
			</button>
		{/each}
	</div>
</div>

<style>
	.icon-picker {
		display: grid;
		gap: 8px;
		font-size: 13px;
	}
	.icon-options {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 4px;
	}
	button {
		display: grid;
		place-items: center;
		min-height: 38px;
		border-radius: 5px;
		color: var(--mg-fg-secondary, #b7b7b7);
		border: 1px solid transparent;
	}
	button:hover {
		background: var(--mg-control-selected, #353535);
		color: var(--mg-fg-primary, #e6e6e6);
	}
	button.chosen {
		border-color: var(--mg-primary, #b59aff);
		color: var(--mg-primary, #b59aff);
	}
</style>
