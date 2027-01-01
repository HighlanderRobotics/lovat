<script lang="ts">
	import FormDesktopFrame from '#lib/features/forms/desktop/FormDesktopFrame.svelte';
	import FormDesktopSplit from '#lib/features/forms/desktop/FormDesktopSplit.svelte';
	import FormDesktopFacts from '#lib/features/forms/desktop/FormDesktopFacts.svelte';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	import {
		Button,
		TextField,
		Switch,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import {
		questionTypes,
		questionIcons,
		validateQuestion,
		nextOptionId,
		type QuestionType,
	} from '#lib/features/questions/model.ts';
	import {
		Submission,
		submitMock,
	} from '#lib/shared/forms/submission.svelte.ts';
	import SubmissionNotice from '#lib/shared/forms/SubmissionNotice.svelte';
	import SavedQuestionPreview from './SavedQuestionPreview.svelte';
	import type { QuestionsStore } from '#lib/features/questions/store.svelte.ts';
	let {
		runtime,
		desktop = false,
		formName,
		allowPhotos = true,
		phase,
		onphase,
		onback,
		onsave,
	}: {
		runtime: QuestionsStore;
		desktop?: boolean;
		formName?: string;
		allowPhotos?: boolean;
		phase: 'Type' | 'Options';
		onphase: (phase: 'Type' | 'Options') => void;
		onback: () => void;
		onsave: () => void;
	} = $props();
	const submission = new Submission();
	let preview = $state(false);
	const draft = $derived(runtime.draft);
	function select(kind: QuestionType) {
		runtime.selectType(kind);
		submission.reset();
	}

	function addOption() {
		const count = draft.options.length;
		draft.options = [
			...draft.options,
			{ id: nextOptionId(draft.options), label: '', hint: '' },
		];
		if (draft.kind === 'Multiple Select' && draft.maximum === count)
			draft.maximum = draft.options.length;
	}
	async function save() {
		if (phase === 'Type') {
			if (draft.kind) onphase('Options');
			return;
		}
		const saved = await submission.run(
			() => validateQuestion(draft),
			() => submitMock(() => runtime.saveDraft()),
		);
		if (saved) onsave();
	}
</script>

{#snippet typePicker()}
	<div class="question-type-list" role="radiogroup" aria-label="Question type">
		{#each questionTypes.filter((kind) => allowPhotos || kind !== 'Photo') as kind}<button
				class="question-type-card"
				role="radio"
				aria-checked={draft.kind === kind}
				onclick={() => {
					select(kind);
					if (desktop) onphase('Options');
				}}
				><span
					class="question-type-glyph"
					style={`mask-image:url('${questionIcons[kind]}')`}
				></span>{kind}</button
			>{/each}
	</div>
{/snippet}
{#snippet optionFields()}
	<TextField
		label="Title"
		placeholder="Question title"
		bind:value={draft.title}
		error={submission.errors.title}
		oninput={() => submission.reset()}
	/>
	<Switch label="Required" bind:checked={draft.required} />
	<TextField label="Hint" placeholder="Hint" bind:value={draft.hint} />
	{#if draft.kind === 'Rating'}
		<div class="question-editor-range">
			<TextField
				label="Minimum value"
				type="number"
				value={String(draft.minimum)}
				oninput={(event) => (draft.minimum = Number(event.currentTarget.value))}
			/><TextField
				label="Maximum value"
				type="number"
				value={String(draft.maximum)}
				oninput={(event) => (draft.maximum = Number(event.currentTarget.value))}
			/>
		</div>
		{#if submission.errors.range}<p class="question-field-error" role="alert">
				{submission.errors.range}
			</p>{/if}
	{:else if draft.kind === 'Photo'}
		<TextField
			label="Maximum photos"
			type="number"
			min="1"
			value={String(draft.maxPhotos)}
			oninput={(event) => (draft.maxPhotos = Number(event.currentTarget.value))}
			error={submission.errors.maxPhotos}
		/>
	{:else if draft.kind === 'Single select' || draft.kind === 'Multiple Select'}
		{#if draft.kind === 'Multiple Select'}<div class="question-editor-range">
				<TextField
					label="Minimum selections"
					type="number"
					min="0"
					value={String(draft.minimum)}
					oninput={(event) =>
						(draft.minimum = Number(event.currentTarget.value))}
				/><TextField
					label="Maximum selections"
					type="number"
					min="1"
					value={String(draft.maximum)}
					oninput={(event) =>
						(draft.maximum = Number(event.currentTarget.value))}
				/>
			</div>
			{#if submission.errors.range}<p class="question-field-error" role="alert">
					{submission.errors.range}
				</p>{/if}{/if}
		<h2>Options</h2>
		{#if submission.errors.options}<p class="question-field-error" role="alert">
				{submission.errors.options}
			</p>{/if}
		{#each draft.options as option, index (option.id)}<div
				class="question-option-editor"
			>
				<TextField
					label={`Option ${index + 1}`}
					placeholder="Option label"
					bind:value={option.label}
					error={submission.errors[`option:${option.id}`]}
				/><TextField
					label={`Option ${index + 1} hint`}
					placeholder="Hint"
					bind:value={option.hint}
				/><Button
					variant="tertiary"
					onclick={() =>
						(draft.options = draft.options.filter(
							(item) => item.id !== option.id,
						))}>Remove option {index + 1}</Button
				>
			</div>{/each}
		<Button variant="secondary" onclick={addOption}>Add option</Button>
	{/if}
{/snippet}

{#if desktop}
	<FormDesktopFrame
		section="Forms & questions"
		title={phase === 'Type'
			? 'Question type'
			: draft.kind || 'Question settings'}
		subtitle={formName}
		back={onback}
	>
		{#snippet actions()}
			{#if phase === 'Options'}
				<Button variant="secondary" onclick={() => onphase('Type')}
					>Question type</Button
				>
				<Button
					variant="tertiary"
					aria-label="Preview question"
					disabled={!draft.kind}
					onclick={() => (preview = true)}
				>
					<img src="/design-assets/87068.svg" alt="" width="20" height="20" />
				</Button>
			{/if}
		{/snippet}
		<SubmissionNotice {submission} onretry={save} />
		{#if phase === 'Type'}
			<div class="desktop-type-panel">
				<FormDesktopSplit title="Question types"
					>{@render typePicker()}</FormDesktopSplit
				>
			</div>
		{:else}
			<FormDesktopSplit title="Question settings" sideTitle="Question details">
				<div class="desktop-question-fields">{@render optionFields()}</div>
				<div class="desktop-question-submit">
					<Button
						disabled={!draft.kind || submission.status === 'pending'}
						onclick={save}
					>
						{submission.status === 'pending' ? 'Saving…' : 'Save question'}
					</Button>
				</div>
				{#snippet side()}
					<FormDesktopFacts
						facts={[
							{ label: 'Form', value: formName ?? '—' },
							{ label: 'Type', value: draft.kind || '—' },
							{ label: 'Required', value: draft.required ? 'Yes' : 'No' },
						]}
					/>
				{/snippet}
			</FormDesktopSplit>
		{/if}
	</FormDesktopFrame>
{:else}
	<div class="question-editor" data-figma-node="runtime:question-editor">
		<header>
			<Button
				variant="tertiary"
				aria-label="Back"
				onclick={() => (preview ? (preview = false) : onback())}
				><img src="/design-assets/0ccbb.svg" alt="" /></Button
			>
			<h1>{runtime.editingQuestionId ? 'Edit question' : 'New question'}</h1>
			<Button
				variant="tertiary"
				aria-label="Preview question"
				disabled={!draft.kind}
				onclick={() => (preview = true)}
				><img src="/design-assets/87068.svg" alt="" /></Button
			>
		</header>
		<div class="question-editor-scroll" data-layout-role="body">
			<div
				class="question-editor-tabs"
				use:tabFocus={{ key: 'question', active: phase, variant: 'tabs' }}
				role="tablist"
				aria-label="Question editor"
			>
				<Button
					variant="tertiary"
					role="tab"
					data-motion-tab="Type"
					aria-selected={phase === 'Type'}
					onclick={() => onphase('Type')}>Type</Button
				><Button
					variant="tertiary"
					role="tab"
					data-motion-tab="Options"
					aria-selected={phase === 'Options'}
					disabled={!draft.kind}
					onclick={() => onphase('Options')}>Options</Button
				>
			</div>
			<SubmissionNotice {submission} onretry={save} />
			{#if phase === 'Type'}{@render typePicker()}{:else}{@render optionFields()}{/if}
		</div>
		<footer data-layout-role="footer">
			<Button
				disabled={!draft.kind || submission.status === 'pending'}
				onclick={save}
				>{submission.status === 'pending' ? 'Saving…' : 'Save changes'}</Button
			>
		</footer>
	</div>
{/if}
{#if preview && draft.kind}
	<SavedQuestionPreview question={draft} onclose={() => (preview = false)} />
{/if}

<style>
	.desktop-type-panel {
		width: min(100%, 372px);
	}
	.desktop-type-panel .question-type-list {
		gap: 8px;
	}
	.desktop-type-panel .question-type-card {
		min-height: 48px;
		padding: 8px 12px;
	}
	.desktop-question-fields {
		display: grid;
		gap: 14px;
		max-width: 490px;
	}
	.desktop-question-submit {
		display: flex;
		justify-content: flex-end;
		margin-top: 14px;
	}
	.question-editor {
		position: absolute;
		inset: 0;
		bottom: var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		color: #e6e6e6;
		background: #1f1f1f;
	}
	.question-editor > header {
		display: flex;
		align-items: center;
		padding: 12px 4px 8px;
		flex: none;
	}
	.question-editor > header h1 {
		flex: 1;
		text-align: center;
		margin: 0;
		font:
			500 17px/24px Roboto,
			sans-serif;
	}
	.question-editor > header :global(button) {
		width: 44px;
		height: 44px;
		padding: 10px;
	}
	.question-editor-scroll {
		flex: 1;
		min-height: 0;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 8px 26px 20px;
	}
	.question-editor-tabs {
		display: flex;
		gap: 4px;
		margin-bottom: 4px;
	}
	.question-editor-tabs :global(button) {
		flex: 1;
		min-height: 36px;
	}
	.question-editor-tabs :global([aria-selected='true']) {
		background: #3c3c3c;
	}
	.question-type-list {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.question-type-card {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 16px;
		border-radius: 12px;
		background: #262626;
		outline: 1px solid #424242;
		color: #e6e6e6;
		font:
			500 15px/22px Roboto,
			sans-serif;
		text-align: left;
	}
	.question-type-card[aria-checked='true'] {
		background: #34323c;
		outline-color: #b59aff;
	}
	.question-type-glyph {
		width: 24px;
		height: 24px;
		mask-size: 24px 24px;
		mask-repeat: no-repeat;
		background: #e6e6e6;
	}
	.question-type-card[aria-checked='true'] .question-type-glyph {
		background: #b59aff;
	}
	.question-editor footer {
		flex: none;
		padding: 12px 26px 26px;
	}
	.question-editor footer :global(button) {
		width: 100%;
		height: 44px;
	}
	.question-editor-range {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}
	.question-option-editor {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px;
		border-radius: 10px;
		background: #262626;
	}
	.question-editor h2 {
		margin: 0;
		font:
			500 15px/22px Roboto,
			sans-serif;
	}
	.question-field-error {
		color: #f4c7c3;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
</style>
