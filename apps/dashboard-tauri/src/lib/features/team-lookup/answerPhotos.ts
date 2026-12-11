import type { Answer } from './model.ts';

export function answerPhotos(answer: Answer | null): string[] {
	// Forms may contain arbitrary strings. Only render known first-party assets.
	const candidates =
		typeof answer === 'string' ? [answer] : Array.isArray(answer) ? answer : [];
	return candidates.filter((src) =>
		/^\/(?:design-assets|robot-photos)\/[a-z\d_-]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(
			src,
		),
	);
}
