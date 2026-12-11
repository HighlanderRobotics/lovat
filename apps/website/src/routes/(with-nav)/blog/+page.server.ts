import { blogViewer } from '$lib/server/blog/auth';
import { listPosts } from '$lib/server/blog/store';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
	const [posts, viewer] = await Promise.all([listPosts(), blogViewer(cookies)]);
	return { posts, isEditor: viewer?.isEditor ?? false };
};
