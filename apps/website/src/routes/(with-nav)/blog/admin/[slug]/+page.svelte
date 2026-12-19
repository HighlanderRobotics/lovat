<script lang="ts">
	import PostFields from '$lib/blog/PostFields.svelte';
	import type { ActionData, PageData } from './$types';

	export let data: PageData;
	export let form: ActionData;
</script>

<svelte:head>
	<title>Edit Post | Lovat Blog</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<a href="/blog/admin">Manage posts</a>
<h1>Edit post</h1>
{#if data.post.publishedAt}
	<p><a href={`/blog/${data.post.slug}`}>View published post</a></p>
{:else}
	<p>This post is a draft.</p>
{/if}

{#if form?.message}<p class="blog-error" role="alert">{form.message}</p>{/if}
<form class="blog-form blog-panel" method="POST" action="?/save">
	<input type="hidden" name="revision" value={form?.revision ?? data.post.revision} />
	<PostFields
		title={form?.values?.title ?? data.post.title}
		summary={form?.values?.summary ?? data.post.summary}
		body={form?.values?.body ?? data.post.body}
		publish={form?.values?.publish ?? !!data.post.publishedAt}
	/>
	<button class="blog-button" type="submit">Save post</button>
</form>
