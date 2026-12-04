import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { blogViewer } from '$lib/server/blog/auth';
import { blogAuthConfig } from '$lib/server/blog/config';
import { commentFields } from '$lib/server/blog/forms';
import { addComment, getPost, listComments, removeComment } from '$lib/server/blog/store';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, cookies, url }) => {
	const [post, viewer] = await Promise.all([getPost(params.slug), blogViewer(cookies)]);
	if (!post) {
		error(404, 'Blog post not found.');
	}

	const before = url.searchParams.get('before');
	if (before && !z.uuid().safeParse(before).success) {
		error(400, 'Invalid comment page.');
	}

	const thread = await listComments(post.slug, viewer?.accountKey ?? null, before);
	return {
		post,
		...thread,
		hasOlderPage: !!before,
		signedIn: !!viewer,
		isEditor: viewer?.isEditor ?? false,
		signInAvailable: blogAuthConfig()?.origin === url.origin
	};
};

export const actions = {
	comment: async ({ request, params, cookies }) => {
		const viewer = await blogViewer(cookies);
		if (!viewer) {
			return fail(403, {
				message: 'Sign in with your Lovat Dashboard account to comment.',
				comment: null
			});
		}

		const form = await request.formData();
		const comment = commentFields.safeParse({
			displayName: form.get('displayName'),
			body: form.get('body')
		});
		if (!comment.success) {
			return fail(400, {
				message: 'Enter a display name and a comment within the limits.',
				comment: null
			});
		}

		const result = await addComment(
			params.slug,
			viewer.accountKey,
			comment.data.displayName,
			comment.data.body
		);
		if (result === 'unpublished') {
			error(404, 'Blog post not found.');
		}
		if (result === 'limited') {
			return fail(429, {
				message: 'Please wait 30 seconds between comments.',
				comment: comment.data
			});
		}
		redirect(303, `/blog/${params.slug}#comments`);
	},
	remove: async ({ request, params, cookies }) => {
		const viewer = await blogViewer(cookies);
		if (!viewer) {
			return fail(403, { message: 'Sign in to remove a comment.', comment: null });
		}

		const form = await request.formData();
		const id = z.uuid().safeParse(form.get('id'));
		if (!id.success) {
			return fail(400, { message: 'Invalid comment.', comment: null });
		}

		const removed = await removeComment(params.slug, id.data, viewer.accountKey, viewer.isEditor);
		if (!removed) {
			return fail(404, { message: 'Comment not found.', comment: null });
		}
		redirect(303, `/blog/${params.slug}#comments`);
	}
} satisfies Actions;
