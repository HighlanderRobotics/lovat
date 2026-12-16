import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayAnswer, summarizeAnswers } from '../../../src/features/forms/form-analysis.ts';

const rating = { id: 'rating', kind: 'Rating' };
const multi = { id: 'parts', kind: 'Multiple Select', options: [{ id: 'drive', label: 'Drive' }, { id: 'intake', label: 'Intake' }] };
function response(answers, scouter = 'Avery') {
  return { answers, questions: [rating, multi], scouter, match: '2026casnf_qm1' };
}
test('rating summaries exclude missing values but include zero', () => {
  const [question] = summarizeAnswers([response({ rating: 0 }), response({ rating: null }), response({ rating: 6 })]);
  assert.equal(question.mean, 3);
  assert.deepEqual(question.answers.map(entry => entry.answer), [0, 6]);
});
test('multiple choices count independently and exclude a missing submission', () => {
  const [, question] = summarizeAnswers([
    response({ parts: ['drive', 'intake', 'intake'] }),
    response({ parts: ['drive'] }, 'Morgan'),
    response({ parts: null }),
  ]);
  assert.deepEqual(question.options, [
    { label: 'Drive', count: 2, percent: 100 },
    { label: 'Intake', count: 1, percent: 50 },
  ]);
  assert.equal(question.answers[1].response.scouter, 'Morgan');
  assert.equal(displayAnswer(multi, question.answers[0].answer), 'Drive, Intake, Intake');
});
test('an explicit empty multi-select answer is a response', () => {
  const [, question] = summarizeAnswers([response({ parts: ['drive'] }), response({ parts: [] })]);
  assert.equal(question.options[0].percent, 50);
});
