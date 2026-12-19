<script lang="ts">
	import { blogDate } from '$lib/blog/dates';
	import type { PageData } from './$types';

	export let data: PageData;
</script>

<svelte:head>
	<title>Blog | Lovat</title>
	<meta name="description" content="Release announcements, scouting guides, and news from Lovat." />
</svelte:head>

<header>
	<h1>Lovat Blog</h1>
	<p>Release announcements and scouting updates from the Lovat team.</p>
	{#if data.isEditor}
		<a href="/blog/admin">Manage posts</a>
	{/if}
</header>

{#each data.posts as post (post.slug)}
	<article class="blog-panel">
		<time class="blog-meta" datetime={post.publishedAt}>{blogDate(post.publishedAt)}</time>
		<h2><a href={`/blog/${post.slug}`}>{post.title}</a></h2>
		<p>{post.summary}</p>
	</article>
{:else}
	<p>No posts have been published yet.</p>
{/each}

<style>
	header {
		margin-bottom: 2.5rem;
	}

	article + article {
		margin-top: 1rem;
	}

	article h2 {
		margin: 0.45rem 0;
		font-size: clamp(1.55rem, 4vw, 2.15rem);
	}
</style>
