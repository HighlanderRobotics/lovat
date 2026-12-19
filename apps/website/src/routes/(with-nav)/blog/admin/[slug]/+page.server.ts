import { error, fail, redirect } from '@sveltejs/kit';
import { requireEditor } from '$lib/server/blog/auth';
import { readPostFields } from '$lib/server/blog/forms';
import { getEditablePost, updatePost } from '$lib/server/blog/store';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, params }) => {
	await requireEditor(cookies);
	const post = await getEditablePost(params.slug);
	if (!post) {
		error(404, 'Blog post not found.');
	}
	return { post };
};

export const actions = {
	save: async ({ cookies, params, request }) => {
		await requireEditor(cookies);
		const form = await request.formData();
		const post = readPostFields(form);
		const revision = Number(form.get('revision'));
		if (!post.success || !Number.isInteger(revision) || revision < 1 || revision > 2147483647) {
			return fail(400, {
				message: 'Complete all post fields before saving.',
				values: null,
				revision: null
			});
		}

		const saved = await updatePost(params.slug, revision, post.data);
		if (!saved) {
			return fail(409, {
				message: 'This post changed since you opened it. Copy your changes and reload to compare.',
				values: post.data,
				revision
			});
		}
		redirect(303, `/blog/admin/${params.slug}`);
	}
} satisfies Actions;
