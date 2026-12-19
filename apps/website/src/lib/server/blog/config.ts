import { env } from '$env/dynamic/private';

export function blogAuthConfig() {
	const { BLOG_AUTH0_DOMAIN, BLOG_AUTH0_CLIENT_ID, BLOG_AUTH0_CLIENT_SECRET, BLOG_ORIGIN } = env;
	if (
		!env.BLOG_DATABASE_URL ||
		!BLOG_AUTH0_DOMAIN ||
		!BLOG_AUTH0_CLIENT_ID ||
		!BLOG_AUTH0_CLIENT_SECRET ||
		!BLOG_ORIGIN
	) {
		return null;
	}

	const origin = new URL(BLOG_ORIGIN);
	const issuer = new URL(`https://${BLOG_AUTH0_DOMAIN}/`);
	const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
	if (
		origin.origin !== BLOG_ORIGIN ||
		(origin.protocol !== 'https:' && !(loopback && origin.protocol === 'http:')) ||
		issuer.host !== BLOG_AUTH0_DOMAIN
	) {
		throw new Error('Invalid blog login configuration');
	}

	return {
		origin: origin.origin,
		issuer,
		clientId: BLOG_AUTH0_CLIENT_ID,
		clientSecret: BLOG_AUTH0_CLIENT_SECRET,
		secure: origin.protocol === 'https:',
		editorSubjects: (env.BLOG_EDITOR_SUBJECTS ?? '').split(',').map((value) => value.trim())
	};
}
