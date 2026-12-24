import { error, isHttpError, redirect } from '@sveltejs/kit';
import { finishLogin, requireBlogAuth } from '$lib/server/blog/auth';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies }) => {
	const config = requireBlogAuth(url);
	let destination: string;
	try {
		destination = await finishLogin(config, cookies, url);
	} catch (err) {
		if (isHttpError(err)) {
			throw err;
		}
		error(400, 'Sign-in could not be completed. Return to the blog and try again.');
	}
	redirect(303, destination);
};
