import { z } from 'zod';

export const blogSlug = z
	.string()
	.max(64)
	.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const plainText = (max: number) =>
	z
		.string()
		.trim()
		.min(1)
		.max(max)
		.refine((value) => !value.includes('\0'));

export const postFields = z.object({
	title: plainText(100),
	summary: plainText(240),
	body: plainText(20000),
	publish: z.boolean()
});

export const commentFields = z.object({
	displayName: plainText(40),
	body: plainText(2000)
});

export function readPostFields(form: FormData) {
	return postFields.safeParse({
		title: form.get('title'),
		summary: form.get('summary'),
		body: form.get('body'),
		publish: form.get('publish') === 'on'
	});
}
