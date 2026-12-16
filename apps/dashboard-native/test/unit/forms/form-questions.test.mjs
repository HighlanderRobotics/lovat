import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ratingBounds, removeQuestionDefinitions, saveQuestionDefinition, setQuestionType, setRatingBound, validateQuestion } from '../../../src/features/forms/form-questions.ts';

const rating = { id: 'question', kind: 'Rating', title: 'Drive', hint: '', required: false, minimum: 0, maximum: 10, maxPhotos: 1, options: [] };
const response = { formId: 'draft', version: 4, answers: { question: 4 }, questions: [rating] };
const form = { id: 'draft', version: 4, questions: [rating, { ...rating, id: 'other' }], responses: [response], committed: true };

test('changing question type keeps historical answers on the original version and assigns a new identity', () => {
  const replacement = setQuestionType(rating, 'Short Answer Text');
  const next = saveQuestionDefinition(form, replacement, () => 'new-id');
  assert.equal(next.version, 5);
  assert.equal(next.questions[0].id, 'new-id');
  assert.equal(next.responses, form.responses);
  assert.equal(next.responses[0].questions[0].kind, 'Rating');
  assert.equal(saveQuestionDefinition(form, { ...rating, title: ' Drive update ' }, () => 'new-id').questions[0].id, 'question');
});

test('question validation covers format restrictions and selection limits before saving', () => {
  assert.equal(validateQuestion(rating), undefined);
  assert.match(validateQuestion({ ...rating, maximum: 0 }), /rating range/);
  assert.match(validateQuestion(setQuestionType(rating, 'Multiple Select')), /two options/);
  assert.match(validateQuestion({ ...rating, kind: 'Photo', maxPhotos: 11 }), /photos/);
  assert.match(validateQuestion({ ...rating, kind: 'Multiple Select', options: [
    { id: 'a', label: 'Robot' }, { id: 'b', label: 'robot ' },
  ] }), /different label/);
});

test('rating stepper ranges never produce a negative minimum or maximum', () => {
  assert.deepEqual(ratingBounds(-5, -1), { min: 0, max: 1 });
  assert.equal(setRatingBound(rating, 'minimum', -1).minimum, 0);
  assert.equal(setRatingBound(rating, 'maximum', -1).maximum, 1);
  assert.equal(setRatingBound(rating, 'minimum', 10).minimum, 9);
  assert.equal(setRatingBound(rating, 'maximum', 120).maximum, 100);
  assert.deepEqual(setRatingBound({ ...rating, minimum: -7, maximum: -2 }, 'maximum', 2),
    { ...rating, minimum: 0, maximum: 2 });
  assert.match(validateQuestion({ ...rating, minimum: -1 }), /zero or higher/);
});

test('deleting selected questions leaves captured responses intact and retains one published question', () => {
  const next = removeQuestionDefinitions(form, ['question']);
  assert.deepEqual(next.questions.map(question => question.id), ['other']);
  assert.equal(next.responses, form.responses);
  assert.throws(() => removeQuestionDefinitions(form, ['question', 'other']), /at least one question/);
});
