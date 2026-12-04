<script lang="ts">
	import { blogDate } from '$lib/blog/dates';
	import SignIn from '$lib/blog/SignIn.svelte';
	import { dashboardUrl } from '$lib/siteUrls';
	import type { ActionData, PageData } from './$types';

	export let data: PageData;
	export let form: ActionData;
	$: postUrl = `/blog/${data.post.slug}`;
</script>

<svelte:head>
	<title>{data.post.title} | Lovat Blog</title>
	<meta name="description" content={data.post.summary} />
</svelte:head>

<a href="/blog">All posts</a>
{#if data.isEditor}
	<a class="edit" href={`/blog/admin/${data.post.slug}`}>Edit post</a>
{/if}

<article>
	<header>
		<time class="blog-meta post-date" datetime={data.post.publishedAt}>
			{blogDate(data.post.publishedAt)}
		</time>
		<h1>{data.post.title}</h1>
		<p class="summary">{data.post.summary}</p>
	</header>

	<div class="post-copy">
		{#each data.post.body.split(/\n\s*\n/) as paragraph}
			<p>{paragraph}</p>
		{/each}
	</div>

	{#if data.post.slug === 'lovat-2026'}
		<ul>
			<li><a href="/download">Get Lovat Collection</a></li>
			<li><a href={dashboardUrl()}>Open Lovat Dashboard</a></li>
			<li><a href="/training/start">Practice scouting REBUILT</a></li>
			<li>
				<a href="https://www.chiefdelphi.com/t/lovat-2026-is-here/514682">
					Original release announcement
				</a>
			</li>
		</ul>
	{/if}
</article>

<section id="comments" class="blog-panel" aria-labelledby="comments-heading">
	<h2 id="comments-heading">Comments</h2>
	{#if data.signedIn}
		<p>Your display name and comment will be public.</p>
		<form class="blog-form" method="POST" action="?/comment#comments">
			<label>
				Display name
				<input
					name="displayName"
					required
					maxlength="40"
					value={form?.comment?.displayName ?? ''}
				/>
			</label>
			<label>
				Comment
				<textarea name="body" rows="4" required maxlength="2000"
					>{form?.comment?.body ?? ''}</textarea
				>
			</label>
			<button class="blog-button" type="submit">Post comment</button>
		</form>
		<div class="sign-out"><SignIn destination={postUrl} signedIn /></div>
	{:else if data.signInAvailable}
		<p>Use your Lovat Dashboard account to join the discussion.</p>
		<SignIn destination={postUrl} />
	{:else}
		<p>Comment sign-in is unavailable.</p>
	{/if}
	{#if form?.message}
		<p class="blog-error" role="alert">{form.message}</p>
	{/if}

	{#each data.comments as comment (comment.id)}
		<article class="comment">
			<p class="byline">
				<strong>{comment.displayName}</strong>
				<time class="blog-meta" datetime={comment.postedAt}>{blogDate(comment.postedAt)}</time>
			</p>
			<p class="comment-copy">{comment.body}</p>
			{#if comment.isAuthor || data.isEditor}
				<form method="POST" action="?/remove#comments">
					<input type="hidden" name="id" value={comment.id} />
					<button class="blog-button" type="submit">Remove comment</button>
				</form>
			{/if}
		</article>
	{:else}
		<p class="empty">No comments on this page.</p>
	{/each}
	{#if data.hasOlderPage || data.next}
		<nav class="comment-pages" aria-label="Comment pages">
			{#if data.hasOlderPage}<a href={`${postUrl}#comments`}>Latest comments</a>{/if}
			{#if data.next}<a href={`?before=${data.next}#comments`}>Older comments</a>{/if}
		</nav>
	{/if}
</section>

<style>
	.edit {
		margin-left: 1rem;
	}

	header {
		margin: 2rem 0;
	}

	.post-date {
		display: block;
		margin-bottom: 0.4rem;
	}

	.summary {
		font-size: 1.2rem;
		color: var(--body);
	}

	.post-copy p {
		margin: 0 0 1rem;
		white-space: pre-line;
	}

	ul {
		padding-left: 1.2rem;
		line-height: 1.8;
	}

	#comments {
		scroll-margin-top: 5rem;
		margin-top: 3rem;
	}

	#comments h2 {
		margin-bottom: 0.5rem;
	}

	.sign-out,
	.empty {
		margin-top: 1rem;
	}

	.comment {
		border-top: 1px solid var(--outline, #726983);
		margin-top: 1.5rem;
		padding-top: 1rem;
	}

	.byline,
	.comment-pages {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}

	.comment-copy {
		margin: 0.45rem 0 0.75rem;
		white-space: pre-wrap;
	}
</style>
