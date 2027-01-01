import type { Answer } from './model.ts';

export function answerPhotos(answer: Answer | null): string[] {
	// Forms may contain arbitrary strings. Only render known first-party assets.
	const candidates =
		typeof answer === 'string' ? [answer] : Array.isArray(answer) ? answer : [];
	return candidates.filter(
		(src) =>
			/^lovat-photo:forms\/\d+\/(?:[a-f0-9]{64}\/){4}\d+\/[a-f0-9]{64}$/.test(
				src,
			) ||
			/^data:image\/(jpeg|png|webp);base64,[a-z\d+/]+={0,2}$/i.test(src) ||
			/^\/(?:design-assets|robot-photos)\/[a-z\d_-]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(
				src,
			),
	);
}
