import { questionKinds, type QuestionDraft } from '@lovat/forms';
export { type QuestionDraft, validateQuestion } from '@lovat/forms';
export const questionTypes = questionKinds;
export type QuestionType = (typeof questionTypes)[number];
export function isQuestionType(value: string): value is QuestionType {
	return (questionTypes as readonly string[]).includes(value);
}
export const questionIcons: Record<QuestionType, string> = {
	Rating: '/design-assets/8dc48.svg',
	Photo: '/design-assets/9d7f9.svg',
	'Single select': '/design-assets/1e9b7.svg',
	'Multiple Select': '/design-assets/f2888.svg',
	'Short Answer Text': '/design-assets/d943f.svg',
};
export function emptyQuestion(): QuestionDraft {
	return {
		kind: '',
		title: '',
		hint: '',
		required: false,
		minimum: 0,
		maximum: 10,
		maxPhotos: 1,
		options: [],
	};
}
export function questionSubtitle(kind: string, required: boolean): string {
	return required ? kind : `${kind} · Optional`;
}
export function nextOptionId(options: QuestionDraft['options']): string {
	let index = 1;
	while (options.some((option) => option.id === `draft:${index}`)) index++;
	return `draft:${index}`;
}
