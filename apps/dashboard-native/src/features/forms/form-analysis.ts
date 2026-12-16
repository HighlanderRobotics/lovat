import type { Question, Response } from './form-model';

type Answer = Response['answers'][string];
type Attributed = { response: Response; answer: Answer };
export type AggregatedQuestion = {
  question: Question;
  answers: Attributed[];
  mean?: number;
  options?: { label: string; count: number; percent: number }[];
};

export function summarizeAnswers(responses: Response[]): AggregatedQuestion[] {
  const questions = new Map<string, AggregatedQuestion>();
  for (const response of responses) {
    for (const question of response.questions) {
      let entry = questions.get(question.id);
      if (!entry) {
        entry = { question, answers: [] };
        questions.set(question.id, entry);
      }
      const answer = response.answers[question.id];
      if (answer == null || (typeof answer === 'string' && !answer.trim())) continue;
      if (typeof answer === 'number' && !Number.isFinite(answer)) continue;
      entry.answers.push({ response, answer });
    }
  }
  return [...questions.values()].map(entry => {
    const { question, answers } = entry;
    if (question.kind === 'Rating') {
      const scores = answers.flatMap(({ answer }) => typeof answer === 'number' ? [answer] : []);
      return { ...entry, mean: scores.length ? scores.reduce((total, score) => total + score, 0) / scores.length : undefined };
    }
    if (question.kind === 'Single select' || question.kind === 'Multiple Select') {
      const selections = answers.flatMap(({ answer }) => Array.isArray(answer) ? [new Set(answer)] :
        typeof answer === 'string' ? [new Set([answer])] : []);
      return { ...entry, options: question.options.map(option => {
        const count = selections.filter(selection => selection.has(option.id) || selection.has(option.label)).length;
        return { label: option.label, count, percent: selections.length ? count * 100 / selections.length : 0 };
      }) };
    }
    return entry;
  });
}

export function displayAnswer(question: Question, answer: Answer) {
  const label = (value: string) => question.options.find(option => option.id === value)?.label ?? value;
  if (Array.isArray(answer)) return answer.map(label).join(', ');
  if (typeof answer === 'string') return label(answer);
  return answer == null ? '—' : String(answer);
}
