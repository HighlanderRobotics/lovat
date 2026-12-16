import {
	emptyQuestion,
	type QuestionDraft,
	type QuestionType,
} from '#lib/features/questions/model.ts';

export class QuestionsStore {
	selectType(kind: QuestionType) {
		if (this.creatingQuestion) {
			if (kind === 'Multiple Select' && this.draft.kind !== kind) {
				this.draft.minimum = 0;
				this.draft.maximum = Math.max(2, this.draft.options.length);
			}
			this.draft.kind = kind;
		}
		if (this.questionType !== kind) this.typeDirty = true;
		this.questionType = kind;
	}

	creatingQuestion = $state(false);
	draft = $state<QuestionDraft>(emptyQuestion());
	editingQuestionId = $state<string>();
	savedQuestions = $state<(QuestionDraft & { id: string })[]>([]);
	editQuestion(id: string) {
		const saved = this.savedQuestions.find((question) => question.id === id);
		if (saved) {
			this.creatingQuestion = true;
			this.editingQuestionId = id;
			this.draft = JSON.parse(JSON.stringify(saved));
			this.questionType = saved.kind;
		}
	}
	saveDraft() {
		const question = {
			...JSON.parse(JSON.stringify(this.draft)),
			id: this.editingQuestionId ?? `question:${crypto.randomUUID()}`,
		};
		const index = this.savedQuestions.findIndex(
			(item) => item.id === question.id,
		);
		if (index < 0) this.savedQuestions = [...this.savedQuestions, question];
		else
			this.savedQuestions = this.savedQuestions.map((item, at) =>
				at === index ? question : item,
			);
		this.editingQuestionId = question.id;
	}

	optionHints = $state<Record<string, string>>({});
	optionLabels = $state<Record<string, string>>({});
	editingOption = $state<{ key: string; label: string; hint?: string }>();
	deleted = $state<Record<string, boolean>>({});
	formDirty = $state(false);
	numbers = $state<Record<string, number>>({});
	questionType = $state('Rating');
	typeDirty = $state(false);

	startQuestion() {
		this.creatingQuestion = true;
		this.editingQuestionId = undefined;
		this.draft = { ...emptyQuestion(), kind: 'Single select' };
		this.questionType = 'Single select';
		this.typeDirty = false;
	}
}
