import type { Form, Question } from './form-model';

export function validateQuestion(question: Question) {
  if (!question.kind) return 'Choose a question type.';
  if (!question.title.trim()) return 'Enter a question title.';
  if (question.kind === 'Rating' && (
    !Number.isInteger(question.minimum) || !Number.isInteger(question.maximum) ||
    question.minimum < -1000 || question.maximum > 1000 || question.maximum <= question.minimum ||
    question.maximum - question.minimum > 100
  )) return 'Enter a rating range with a maximum above the minimum and at most 100 steps.';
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
    : kind === 'Rating' && (question.kind === 'Multiple Select' || question.minimum >= question.maximum)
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
