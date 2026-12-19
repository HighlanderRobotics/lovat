import { readFile } from 'node:fs/promises';
import postgres from 'postgres';

const databaseUrl = process.env.BLOG_DATABASE_URL;
if (!databaseUrl) {
	throw new Error('Set BLOG_DATABASE_URL to the dedicated website blog database.');
}

const [migration, release] = await Promise.all([
	readFile(new URL('../sql/001-blog.sql', import.meta.url), 'utf8'),
	readFile(new URL('../src/lib/blog/release.json', import.meta.url), 'utf8').then(JSON.parse)
]);
const sql = postgres(databaseUrl, { max: 1, connect_timeout: 5, onnotice: () => {} });

try {
	await sql.begin(async (transaction) => {
		await transaction.unsafe(migration).simple();
		await transaction`
			INSERT INTO blog_posts (slug, title, summary, body, published_at)
			VALUES (${release.slug}, ${release.title}, ${release.summary}, ${release.body}, ${release.publishedAt})
			ON CONFLICT (slug) DO NOTHING
		`;
	});
	console.log('Blog schema and initial post are ready.');
} catch (error) {
	console.error('Blog migration failed.', error.code ?? error.name);
	process.exitCode = 1;
} finally {
	await sql.end();
}
