<script lang="ts">
	import {
		Button,
		Dialog,
		Radio,
		Checkbox,
		TextArea,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import {
		questionSubtitle,
		type QuestionDraft,
	} from '#lib/features/questions/model.ts';
	let { question, onclose }: { question: QuestionDraft; onclose: () => void } =
		$props();
	let answer = $state<string | null>(null),
		text = $state(''),
		rating = $state<number>(),
		chosen = $state<string[]>([]);
</script>

<Dialog open title="Question preview" {onclose}>
	<h2>{question.title}</h2>
	<p>{questionSubtitle(question.kind, question.required)}</p>
	{#if question.hint}<p>{question.hint}</p>{/if}
	{#if question.kind === 'Rating'}<label
			>Rating <output>{rating ?? 'Not answered'}</output><input
				type="range"
				min={question.minimum}
				max={question.maximum}
				bind:value={rating}
			/></label
		>
		<p>{question.minimum}–{question.maximum}</p>
	{:else if question.kind === 'Photo'}<p>
			Up to {question.maxPhotos} photos. Preview does not upload or submit observations.
		</p>
	{:else if question.kind === 'Short Answer Text'}<TextArea
			label="Answer"
			bind:value={text}
		/>
	{:else}{#each question.options as option}{#if question.kind === 'Single select'}<Radio
					label={option.label}
					value={option.id}
					bind:group={answer}
				/>{:else}<Checkbox
					label={option.label}
					checked={chosen.includes(option.id)}
					onchange={(event) => {
						chosen = (event.currentTarget as HTMLInputElement).checked
							? [...chosen, option.id]
							: chosen.filter((id) => id !== option.id);
					}}
				/>{/if}{#if option.hint}<p>{option.hint}</p>{/if}{/each}{/if}
	{#snippet actions()}<Button onclick={onclose}>Close preview</Button>{/snippet}
</Dialog>
