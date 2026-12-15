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

export function validateQuestion(question: Question) {
  if (!question.kind) return 'Choose a question type.';
  if (!question.title.trim()) return 'Enter a question title.';
  if (question.kind === 'Rating' && (
    !Number.isInteger(question.minimum) || !Number.isInteger(question.maximum) ||
    question.minimum < 0 || question.maximum > 1000 || question.maximum <= question.minimum ||
    question.maximum - question.minimum > 100
  )) return 'Enter a rating range starting at zero or higher, with a higher maximum and at most 100 steps.';
  if (question.kind === 'Photo' && (!Number.isInteger(question.maxPhotos) || question.maxPhotos < 1 || question.maxPhotos > 10)) {
    return 'Choose between 1 and 10 photos.';
  }
  if (question.kind === 'Single select' || question.kind === 'Multiple Select') {
    if (question.options.length < 2) return 'Add at least two options.';
    if (question.options.some(option => !option.label.trim())) return 'Enter a label for each option.';
    if (new Set(question.options.map(option => option.label.trim().toLowerCase())).size !== question.options.length) {
      return 'Use a different label for each option.';
    }
    if (question.kind === 'Multiple Select' && (!Number.isInteger(question.minimum) || !Number.isInteger(question.maximum) ||
      question.minimum < 0 || question.maximum < 1 || question.maximum < question.minimum || question.maximum > question.options.length)) {
      return 'Set selection limits within the available options.';
    }
  }
  return undefined;
}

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
