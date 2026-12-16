<script lang="ts">
	import PreviewDialog from './PreviewDialog.svelte';
	import QuestionPreviewFields from './QuestionPreviewFields.svelte';
	import type { QuestionDraft } from './model.ts';

	let { question, onclose }: { question: QuestionDraft; onclose: () => void } =
		$props();
</script>

<PreviewDialog title="Question preview" {onclose}>
	<QuestionPreviewFields {question} />
</PreviewDialog>
