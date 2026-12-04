import { error, fail, redirect } from '@sveltejs/kit';
import { blogViewer, requireEditor } from '$lib/server/blog/auth';
import { blogAuthConfig } from '$lib/server/blog/config';
import { blogSlug, readPostFields } from '$lib/server/blog/forms';
import { createPost, listEditablePosts } from '$lib/server/blog/store';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, url }) => {
	const viewer = await blogViewer(cookies);
	if (viewer && !viewer.isEditor) {
		error(403, 'Blog editor access is required.');
	}
	return {
		posts: viewer?.isEditor ? await listEditablePosts() : [],
		isEditor: viewer?.isEditor ?? false,
		signInAvailable: blogAuthConfig()?.origin === url.origin
	};
};

export const actions = {
	create: async ({ request, cookies }) => {
		await requireEditor(cookies);
		const form = await request.formData();
		const slug = blogSlug.safeParse(form.get('slug'));
		const post = readPostFields(form);
		if (!slug.success || slug.data === 'admin' || slug.data === 'auth' || !post.success) {
			return fail(400, {
				message: 'Check the URL slug and complete all post fields.',
				values: post.success ? post.data : null
			});
		}

		const created = await createPost(slug.data, post.data);
		if (!created) {
			return fail(409, { message: 'A post with that URL already exists.', values: post.data });
		}
		redirect(303, `/blog/admin/${slug.data}`);
	}
} satisfies Actions;
