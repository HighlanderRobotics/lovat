import {validateQuestion as validateDraft} from "@lovat/forms";
import type { Form, Question } from './form-model';

export function ratingBounds(minimum: number, maximum: number) {
  const min = Math.max(0, Math.min(999, Number.isFinite(minimum) ? Math.trunc(minimum) : 0));
  const max = Math.max(min + 1, Math.min(1000, min + 100, Number.isFinite(maximum) ? Math.trunc(maximum) : min + 10));
  return { min, max };
}

export function setRatingBound(question: Question, bound: 'minimum' | 'maximum', value: number): Question {
  const { min, max } = ratingBounds(question.minimum, question.maximum);
  const proposed = Number.isFinite(value) ? Math.trunc(value) : bound === 'minimum' ? min : max;
  return bound === 'minimum'
    ? { ...question, minimum: Math.max(0, max - 100, Math.min(max - 1, proposed)), maximum: max }
    : { ...question, minimum: min, maximum: Math.max(min + 1, Math.min(1000, min + 100, proposed)) };
}

export function validateQuestion(question: Question) { return Object.values(validateDraft(question, {nonnegativeRatings:true}))[0]; }

export function setQuestionType(question: Question, kind: NonNullable<Question['kind']>) {
  if (kind === question.kind) return question;
  return kind === 'Multiple Select'
    ? { ...question, kind, minimum: 0, maximum: Math.max(2, question.options.length) }
    : kind === 'Rating' && (question.kind === 'Multiple Select' || question.minimum < 0 || question.minimum >= question.maximum)
      ? { ...question, kind, minimum: 0, maximum: 10 }
      : { ...question, kind };
}

export function saveQuestionDefinition(form: Form, question: Question, newId: () => string) {
  const prior = form.questions.find(item => item.id === question.id);
  const edited = {
    ...question,
    id: prior && prior.kind !== question.kind ? newId() : question.id,
    title: question.title.trim(),
    options: question.options.map(option => ({ ...option, label: option.label.trim() })),
  };
  return { ...form, committed: true, version: form.version + 1,
    questions: prior ? form.questions.map(item => item.id === prior.id ? edited : item) : [...form.questions, edited] };
}

export function removeQuestionDefinitions(form: Form, selected: string[]) {
  const questions = form.questions.filter(question => !selected.includes(question.id));
  if (form.committed && !questions.length) throw new Error('Keep at least one question in a published definition.');
  return questions.length === form.questions.length ? form : { ...form, questions, version: form.version + 1 };
}
