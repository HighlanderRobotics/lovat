import { describe, expect, it } from 'vitest';
import { answerPhotos } from './answerPhotos.ts';

describe('Team Lookup photo answers', () => {
	it('normalizes a legacy string and preserves all trusted array items in order', () => {
		const photo = '/design-assets/baed9.png';
		const second = '/robot-photos/example_2.webp';
		expect(answerPhotos(photo)).toEqual([photo]);
		expect(answerPhotos([photo, second])).toEqual([photo, second]);
	});

	it('does not render paths outside the trusted asset directories', () => {
		expect(
			answerPhotos([
				'https://example.com/photo.png',
				'//example.com/photo.png',
				'/design-assets/../photo.png',
				'/design-assets/photo.png?secret=yes',
				'/design-assets/drawing.svg',
				'/photo.png',
			]),
		).toEqual([]);
		expect(answerPhotos(false)).toEqual([]);
		expect(answerPhotos(null)).toEqual([]);
	});
});
