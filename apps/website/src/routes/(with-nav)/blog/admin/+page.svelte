<script lang="ts">
	import PostFields from '$lib/blog/PostFields.svelte';
	import SignIn from '$lib/blog/SignIn.svelte';
	import type { ActionData, PageData } from './$types';

	export let data: PageData;
	export let form: ActionData;
</script>

<svelte:head>
	<title>Manage Posts | Lovat Blog</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<a href="/blog">Back to the blog</a>
<h1>Manage posts</h1>

{#if data.isEditor}
	<SignIn destination="/blog" signedIn />
	{#if data.posts.length}
		<ul>
			{#each data.posts as post (post.slug)}
				<li>
					<a href={`/blog/admin/${post.slug}`}>{post.title}</a>
					<span class="blog-meta">{post.publishedAt ? 'Published' : 'Draft'}</span>
				</li>
			{/each}
		</ul>
	{/if}
	<section class="blog-panel">
		<h2>New post</h2>
		{#if form?.message}<p class="blog-error" role="alert">{form.message}</p>{/if}
		<form class="blog-form" method="POST" action="?/create">
			<label>
				URL slug
				<input
					name="slug"
					required
					maxlength="64"
					pattern="[a-z0-9]+(?:\x2d[a-z0-9]+)*"
					aria-describedby="slug-hint"
				/>
			</label>
			<p id="slug-hint" class="blog-meta">Use lowercase letters, numbers, and hyphens.</p>
			<PostFields {...form?.values} />
			<button class="blog-button" type="submit">Create post</button>
		</form>
	</section>
{:else if data.signInAvailable}
	<p>Sign in with an authorized Dashboard account to manage blog posts.</p>
	<SignIn destination="/blog/admin" />
{:else}
	<p>Blog editing is unavailable.</p>
{/if}

<style>
	ul {
		display: grid;
		gap: 0.5rem;
		padding-left: 1.2rem;
		margin: 1.5rem 0;
	}

	li span {
		margin-left: 0.5rem;
	}

	section {
		margin-top: 1.5rem;
	}
</style>
