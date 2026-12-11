import { env } from '$env/dynamic/private';
import { error } from '@sveltejs/kit';
import postgres from 'postgres';
import release from '$lib/blog/release.json';

let connection: ReturnType<typeof postgres> | undefined;

export function blogDb() {
	const url = env.BLOG_DATABASE_URL;
	if (!url) {
		error(503, 'Blog storage is unavailable.');
	}

	return (connection ??= postgres(url, {
		max: 4,
		connect_timeout: 5,
		idle_timeout: 30,
		connection: { statement_timeout: 5000 }
	}));
}

export type PostSummary = {
	slug: string;
	title: string;
	summary: string;
	publishedAt: string;
};

type Post = PostSummary & { body: string };
export type EditablePost = Omit<Post, 'publishedAt'> & {
	publishedAt: string | null;
	revision: number;
};

export async function listPosts() {
	if (!env.BLOG_DATABASE_URL) {
		const { slug, title, summary, publishedAt } = release;
		return [{ slug, title, summary, publishedAt }];
	}

	return blogDb()<PostSummary[]>`
		SELECT slug, title, summary, (to_json(published_at) #>> '{}') AS "publishedAt"
		FROM blog_posts WHERE published_at IS NOT NULL ORDER BY published_at DESC, slug
	`;
}

export async function getPost(slug: string) {
	if (!env.BLOG_DATABASE_URL) {
		return slug === release.slug ? release : undefined;
	}

	const [post] = await blogDb()<Post[]>`
		SELECT slug, title, summary, body, (to_json(published_at) #>> '{}') AS "publishedAt"
		FROM blog_posts WHERE slug = ${slug} AND published_at IS NOT NULL
	`;
	return post;
}

export async function listEditablePosts() {
	return blogDb()<Pick<EditablePost, 'slug' | 'title' | 'publishedAt'>[]>`
		SELECT slug, title, (to_json(published_at) #>> '{}') AS "publishedAt"
		FROM blog_posts ORDER BY published_at DESC NULLS FIRST, slug
	`;
}

export async function getEditablePost(slug: string) {
	const [post] = await blogDb()<EditablePost[]>`
		SELECT slug, title, summary, body, (to_json(published_at) #>> '{}') AS "publishedAt", revision
		FROM blog_posts WHERE slug = ${slug}
	`;
	return post;
}

type PostFields = Pick<Post, 'title' | 'summary' | 'body'> & { publish: boolean };

export async function createPost(slug: string, fields: PostFields) {
	const result = await blogDb()`
		INSERT INTO blog_posts (slug, title, summary, body, published_at)
		VALUES (${slug}, ${fields.title}, ${fields.summary}, ${fields.body},
			CASE WHEN ${fields.publish} THEN now() ELSE NULL END)
		ON CONFLICT (slug) DO NOTHING
	`;
	return result.count > 0;
}

export async function updatePost(slug: string, revision: number, fields: PostFields) {
	const result = await blogDb()`
		UPDATE blog_posts SET title = ${fields.title}, summary = ${fields.summary},
			body = ${fields.body}, revision = revision + 1,
			published_at = CASE WHEN ${fields.publish} THEN coalesce(published_at, now()) ELSE NULL END
		WHERE slug = ${slug} AND revision = ${revision}
	`;
	return result.count > 0;
}

const commentsPerPage = 20;
type Comment = {
	id: string;
	displayName: string;
	body: string;
	postedAt: string;
	isAuthor: boolean;
};

export async function listComments(slug: string, accountKey: string | null, before: string | null) {
	if (!env.BLOG_DATABASE_URL) {
		return { comments: [], next: null };
	}

	const comments = await blogDb()<Comment[]>`
		SELECT id, display_name AS "displayName", body, (to_json(posted_at) #>> '{}') AS "postedAt",
			coalesce(account_key = ${accountKey}, false) AS "isAuthor"
		FROM blog_comments
		WHERE post_slug = ${slug}
			AND (${before}::uuid IS NULL OR (posted_at, id) <
				(SELECT posted_at, id FROM blog_comments WHERE id = ${before}::uuid AND post_slug = ${slug}))
		ORDER BY posted_at DESC, id DESC LIMIT ${commentsPerPage + 1}
	`;

	const page = comments.slice(0, commentsPerPage);
	return { comments: page, next: comments.length > commentsPerPage ? page.at(-1)?.id : null };
}

export async function addComment(
	slug: string,
	accountKey: string,
	displayName: string,
	body: string
) {
	return blogDb().begin(async (transaction) => {
		await transaction.unsafe('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [accountKey]);

		const [post] = await transaction.unsafe(
			'SELECT slug FROM blog_posts WHERE slug = $1 AND published_at IS NOT NULL FOR SHARE',
			[slug]
		);
		if (!post) {
			return 'unpublished';
		}

		const [recent] = await transaction.unsafe(
			`SELECT id FROM blog_comments
			WHERE account_key = $1 AND posted_at > clock_timestamp() - interval '30 seconds'
			LIMIT 1`,
			[accountKey]
		);
		if (recent) {
			return 'limited';
		}

		await transaction.unsafe(
			`INSERT INTO blog_comments (post_slug, account_key, display_name, body)
			VALUES ($1, $2, $3, $4)`,
			[slug, accountKey, displayName, body]
		);
		return 'posted';
	});
}

export async function removeComment(
	slug: string,
	id: string,
	accountKey: string,
	isEditor: boolean
) {
	const result = await blogDb()`
		DELETE FROM blog_comments WHERE post_slug = ${slug} AND id = ${id}
			AND (account_key = ${accountKey} OR ${isEditor})
	`;
	return result.count > 0;
}
