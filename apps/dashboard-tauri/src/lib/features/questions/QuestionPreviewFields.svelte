<script lang="ts">
	import {
		Radio,
		Checkbox,
		TextArea,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { questionIcons, type QuestionDraft } from './model.ts';

	let { question }: { question: QuestionDraft } = $props();
	const id = $props.id();
	let answer = $state<string | null>(null);
	let text = $state('');
	let rating = $state<number>();
	let chosen = $state<string[]>([]);
	let photoCount = $state(0);
	const multi = $derived(question.kind === 'Multiple Select');
	const min = $derived(
		Number.isFinite(question.minimum) ? question.minimum : 0,
	);
	const max = $derived(
		Number.isFinite(question.maximum) && question.maximum > min
			? question.maximum
			: min + 1,
	);
	const photoLimit = $derived(Math.max(1, Math.trunc(question.maxPhotos) || 1));
</script>

<div class="preview-question" role="group" aria-labelledby={id + '-title'}>
	<div class="question-heading">
		{#if question.kind}
			<img src={questionIcons[question.kind]} alt="" width="20" height="20" />
		{/if}
		<div>
			<h3 id={id + '-title'}>{question.title.trim() || 'Question title'}</h3>
			<p>{question.kind} · {question.required ? 'Required' : 'Optional'}</p>
		</div>
	</div>
	{#if question.hint}<p>{question.hint}</p>{/if}
	{#if question.kind === 'Rating'}
		<div class="rating">
			<input
				type="range"
				aria-label="Rating"
				aria-describedby={id + '-rating'}
				{min}
				{max}
				value={rating ?? Math.floor((min + max) / 2)}
				oninput={(event) => (rating = event.currentTarget.valueAsNumber)}
			/>
			<p id={id + '-rating'}>
				{min}–{max} <output>{rating ?? 'Not answered'}</output>
			</p>
		</div>
	{:else if question.kind === 'Photo'}
		<label class="photo">
			<span>Add photos <small>· Up to {photoLimit}</small></span>
			<input
				type="file"
				accept="image/*"
				multiple={photoLimit > 1}
				onchange={(event) => {
					const input = event.currentTarget;
					photoCount = input.files?.length ?? 0;
					if (photoCount > photoLimit) input.value = '';
				}}
			/>
		</label>
		{#if photoCount > photoLimit}<p role="alert">
				Select up to {photoLimit} photos.
			</p>{/if}
	{:else if question.kind === 'Short Answer Text'}
		<TextArea label="Answer" placeholder="Type your answer" bind:value={text} />
	{:else if question.kind === 'Single select' || multi}
		{#if multi}<p>Select {question.minimum}–{question.maximum} options.</p>{/if}
		{#each question.options as option (option.id)}
			<div class="preview-option">
				{#if multi}
					<Checkbox
						label={option.label.trim() || 'Option label'}
						checked={chosen.includes(option.id)}
						disabled={!chosen.includes(option.id) &&
							chosen.length >= question.maximum}
						onchange={(event) => {
							chosen = (event.currentTarget as HTMLInputElement).checked
								? [...chosen, option.id]
								: chosen.filter((value) => value !== option.id);
						}}
					/>
				{:else}
					<Radio
						name={id}
						label={option.label.trim() || 'Option label'}
						value={option.id}
						bind:group={answer}
					/>
				{/if}
				{#if option.hint}<p>{option.hint}</p>{/if}
			</div>
		{/each}
	{/if}
</div>

<style>
	.preview-question {
		display: grid;
		gap: 10px;
		min-width: 0;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		padding: clamp(10px, 3vw, 14px);
		overflow-wrap: anywhere;
	}
	.question-heading {
		display: flex;
		align-items: flex-start;
		gap: 10px;
	}
	.question-heading img {
		flex: none;
		filter: brightness(0) invert(0.92);
	}
	h3,
	p {
		margin: 0;
	}
	h3 {
		font:
			500 16px/22px Roboto,
			sans-serif;
	}
	p,
	small {
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			400 13px/18px Roboto,
			sans-serif;
		white-space: pre-wrap;
	}
	.rating {
		display: grid;
		gap: 4px;
	}
	.rating input {
		width: 100%;
		accent-color: var(--mg-primary, #b59aff);
	}
	.rating p {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}
	.photo {
		display: grid;
		gap: 6px;
		border: 1px dashed var(--mg-line-subtle, #666);
		padding: 10px;
		border-radius: 8px;
	}
	.photo input {
		width: 100%;
		min-width: 0;
	}
	.preview-option {
		min-width: 0;
	}
	.preview-option p {
		margin-inline-start: 28px;
	}
</style>
