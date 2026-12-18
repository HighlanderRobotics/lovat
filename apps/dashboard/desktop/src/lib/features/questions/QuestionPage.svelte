<script lang="ts">
	import { untrack } from 'svelte';
	import { copy } from '#lib/features/forms/domain.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import type { QuestionDraft } from '#lib/features/questions/model.ts';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import QuestionEditor from '#lib/features/questions/QuestionEditor.svelte';
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	let ready = $state(false);
	$effect(() => {
		const id = session.forms.formId;
		untrack(() => {
			if (!session.questions.creatingQuestion) {
				const saved = loadDraft<{
					draft: QuestionDraft;
					editing?: string;
				} | null>(session.forms.partition, `form:${id}:question-draft`, null);
				session.questions.startQuestion();
				session.questions.savedQuestions = copy(
					session.forms.current?.questions ?? [],
				);
				if (
					saved?.draft &&
					typeof saved.draft.title === 'string' &&
					Array.isArray(saved.draft.options)
				) {
					session.questions.draft = saved.draft;
					session.questions.questionType = saved.draft.kind;
					session.questions.editingQuestionId = saved.editing;
				}
			}
			ready = true;
		});
	});
	$effect(() => {
		const draft = session.questions.draft;
		const editing = session.questions.editingQuestionId;
		const input = JSON.stringify(draft);
		if (ready && session.user?.role === 'admin')
			untrack(() =>
				saveDraft(
					session.forms.partition,
					`form:${session.forms.formId}:question-draft`,
					{ draft: JSON.parse(input), editing },
				),
			);
	});
</script>

{#if session.user?.role === 'admin'}
	<QuestionEditor
		runtime={session.questions}
		{desktop}
		formName={session.forms.current?.name}
		phase={route === 'questions.type' ? 'Type' : 'Options'}
		onphase={(phase) => onaction({ type: 'questions.phase', phase })}
		onback={() => onaction({ type: 'navigation.back' })}
		onsave={() => onaction({ type: 'questions.saved' })}
	/>
{:else}<p role="status">Read-only access. An Admin manages form questions.</p>
	<button onclick={() => onaction({ type: 'navigation.back' })}>Back</button
	>{/if}
