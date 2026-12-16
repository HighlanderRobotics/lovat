<script lang="ts">
	import { IconButton } from '@highlanderrobotics/magnolia-svelte/v2';

	let {
		notes,
		label = 'Notes',
	}: {
		notes: { id: string; text: string; attribution: string }[];
		label?: string;
	} = $props();
	let selectedId = $state<string>();
	const index = $derived(
		Math.max(
			0,
			notes.findIndex((note) => note.id === selectedId),
		),
	);
	const note = $derived(notes[index]);
</script>

<div class="note-pager" role="group" aria-label={label}>
	{#if note}
		<div class="note-content" aria-live="polite">
			<p>{note.text}</p>
			<small>{note.attribution}</small>
		</div>
		{#if notes.length > 1}
			<div class="note-controls">
				<IconButton
					variant="tertiary"
					label="Previous note"
					disabled={index === 0}
					onclick={() => (selectedId = notes[index - 1].id)}
				>
					{#snippet icon()}<img
							src="/design-assets/0ccbb.svg"
							alt=""
						/>{/snippet}
				</IconButton>
				<span>{index + 1} of {notes.length}</span>
				<IconButton
					variant="tertiary"
					label="Next note"
					disabled={index === notes.length - 1}
					onclick={() => (selectedId = notes[index + 1].id)}
				>
					{#snippet icon()}<img
							src="/design-assets/ee233.svg"
							alt=""
						/>{/snippet}
				</IconButton>
			</div>
		{/if}
	{:else}
		<p>No notes recorded.</p>
	{/if}
</div>

<style>
	.note-pager {
		display: grid;
		gap: 8px;
		padding: 12px;
	}
	.note-content {
		display: grid;
		gap: 3px;
		overflow-wrap: anywhere;
	}
	p {
		margin: 0;
		white-space: pre-wrap;
	}
	small,
	.note-controls span {
		color: #b7b7b7;
	}
	.note-controls {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
</style>
