import { error, redirect } from '@sveltejs/kit';
import {
	blogDestination,
	blogViewer,
	requireBlogAuth,
	signOut,
	startLogin
} from '$lib/server/blog/auth';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, url, cookies }) => {
	const config = requireBlogAuth(url);
	const form = await request.formData();
	const destination = blogDestination(form.get('destination'));

	if (form.get('intent') === 'sign-out') {
		await signOut(config, cookies);
		redirect(303, destination);
	}

	if (form.get('intent') !== 'sign-in') {
		error(400, 'Unknown sign-in request.');
	}
	if (await blogViewer(cookies)) {
		redirect(303, destination);
	}

	let authorization: string;
	try {
		authorization = await startLogin(config, cookies, destination);
	} catch {
		error(503, 'Dashboard sign-in is temporarily unavailable.');
	}
	redirect(303, authorization);
};
