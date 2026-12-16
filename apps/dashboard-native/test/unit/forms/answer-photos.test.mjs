import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerPhotos, photoIndex } from '../../../src/features/forms/answer-photos.ts';

test('photo answers keep accepted images in their submitted order', () => {
  assert.deepEqual(answerPhotos(['/robot-photos/2026-8033.jpg', 42, 'https://images.example/pit.jpg', 'data:image/png;base64,AA==']), [
    { kind: 'robot', team: 8033 }, { kind: 'remote', uri: 'https://images.example/pit.jpg' },
    { kind: 'remote', uri: 'data:image/png;base64,AA==' },
  ]);
  assert.deepEqual(answerPhotos('/design-assets/baed9.png'), [{ kind: 'robot', team: 8033, event: '2026casnf' }]);
});

test('photo answers do not treat unsafe file references or non-images as usable URLs', () => {
  assert.deepEqual(answerPhotos(['/private/photo.jpg', 'file:///photo.jpg', 'data:text/html,hello',
    'https://user:password@example.test/a', 'https://', 'http://example.test/a']), []);
});

test('photo navigation wraps both ways and safely handles an empty or reduced set', () => {
  assert.equal(photoIndex(0, -1, 3), 2);
  assert.equal(photoIndex(2, 1, 3), 0);
  assert.equal(photoIndex(2, 0, 2), 0);
  assert.equal(photoIndex(2, 1, 0), 0);
});
