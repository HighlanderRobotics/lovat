CREATE TABLE IF NOT EXISTS blog_posts (
	slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 64),
	title text NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
	summary text NOT NULL CHECK (length(summary) BETWEEN 1 AND 240),
	body text NOT NULL CHECK (length(body) BETWEEN 1 AND 20000),
	published_at timestamptz,
	revision integer NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS blog_posts_published
	ON blog_posts (published_at DESC, slug) WHERE published_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS blog_comments (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	post_slug text NOT NULL REFERENCES blog_posts (slug),
	account_key text NOT NULL,
	display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 40),
	body text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
	posted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS blog_comments_thread ON blog_comments (post_slug, posted_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS blog_comments_account ON blog_comments (account_key, posted_at DESC);

CREATE TABLE IF NOT EXISTS blog_sessions (
	token_hash text PRIMARY KEY,
	account_key text NOT NULL,
	expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS blog_sessions_expiration ON blog_sessions (expires_at);
