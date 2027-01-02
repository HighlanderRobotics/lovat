<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	let {
		text,
		note,
		label,
		disabled = false,
		editingBy,
		onedit,
	}: {
		text: string;
		note: string;
		label: string;
		disabled?: boolean;
		editingBy?: string;
		onedit: () => void;
	} = $props();
	let content: HTMLSpanElement | undefined = $state();
	let expanded = $state(false);
	let overflowing = $state(false);
	function measure() {
		if (!content) return;
		overflowing = content.scrollHeight > 37;
		if (!overflowing) expanded = false;
	}
	onMount(() => {
		const observer = new ResizeObserver(measure);
		if (content) observer.observe(content);
		measure();
		return () => observer.disconnect();
	});
	$effect(() => {
		void text;
		void expanded;
		void tick().then(measure);
	});
</script>

<div class="note-preview" class:expanded>
	<button
		type="button"
		class="note-cell"
		{disabled}
		title={editingBy ? 'Editing: ' + editingBy : note}
		aria-label={note ? 'Edit note: ' + note : 'Add note'}
		onclick={onedit}
	>
		{#if text}
			<span class="note-content" bind:this={content} class:expanded>{text}</span
			>
		{:else}
			<span class="note-placeholder"
				><span class="note-empty">—</span><span class="note-edit"
					><Icon name="edit" size={16} /> Add note</span
				></span
			>
		{/if}
	</button>
	{#if overflowing && text}
		<button
			type="button"
			class="note-toggle"
			aria-label={(expanded ? 'Collapse note for ' : 'Expand note for ') +
				label}
			aria-expanded={expanded}
			title={expanded ? 'Collapse note' : 'Expand note'}
			onclick={() => (expanded = !expanded)}
			><Icon
				name={expanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
				size={18}
			/></button
		>
	{/if}
</div>

<style>
	.note-preview {
		display: flex;
		align-items: flex-start;
		min-height: 51px;
		max-width: 290px;
		gap: 3px;
	}
	button {
		font: inherit;
		color: inherit;
		border: 0;
		background: none;
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.65;
		cursor: default;
	}
	.note-cell {
		display: flex;
		align-items: center;
		min-height: 51px;
		flex: 1;
		min-width: 0;
		text-align: left;
		padding: 7px 0;
		font-size: 13px;
		line-height: 18px;
	}
	.note-content {
		display: block;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		min-width: 0;
		max-height: 36px;
		overflow: hidden;
	}
	.note-content.expanded {
		max-height: none;
		overflow: visible;
	}
	.expanded .note-cell {
		align-items: flex-start;
	}
	.note-toggle {
		display: grid;
		place-items: center;
		flex: none;
		width: 24px;
		height: 30px;
		margin-top: 10px;
		border-radius: 5px;
		color: var(--mg-fg-secondary, #aaa);
	}
	.note-toggle:hover {
		background: var(--mg-control-selected, #353535);
		color: var(--mg-fg-primary, #e6e6e6);
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	.note-placeholder {
		color: var(--mg-fg-secondary, #aaa);
		opacity: 0.55;
	}
	.note-edit {
		display: none;
		align-items: center;
		gap: 5px;
	}
	:global(tr:hover) .note-empty,
	.note-cell:focus-visible .note-empty {
		display: none;
	}
	:global(tr:hover) .note-edit,
	.note-cell:focus-visible .note-edit {
		display: inline-flex;
	}
	@media print {
		.note-content {
			max-height: none;
			overflow: visible;
		}
		.note-toggle {
			display: none;
		}
		.note-cell {
			align-items: flex-start;
		}
	}
</style>
