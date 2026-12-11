<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import QuestionPreviewFields from '#lib/features/questions/QuestionPreviewFields.svelte';
	import type { FormQuestion } from './domain.ts';

	let {
		name,
		description,
		questions,
	}: {
		name?: string;
		description?: string;
		questions: readonly FormQuestion[];
	} = $props();
</script>

<div class="form-preview-content">
	{#if name}<h2>{name}</h2>{/if}
	{#if description}<p class="description">{description}</p>{/if}
	<p>Preview only. Answers aren’t saved.</p>
	{#each questions as question (question.id)}
		<QuestionPreviewFields {question} />
	{:else}
		<EmptyState title="No questions yet" />
	{/each}
</div>

<style>
	.form-preview-content {
		display: grid;
		gap: 12px;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	h2,
	p {
		margin: 0;
	}
	h2 {
		font:
			500 18px/24px Roboto,
			sans-serif;
	}
	p {
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	.description {
		white-space: pre-wrap;
	}
</style>
