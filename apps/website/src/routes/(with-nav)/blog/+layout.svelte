<main class="blog">
	<slot />
</main>

<style>
	.blog {
		max-width: 58rem;
		margin: 0 auto;
		padding: clamp(2rem, 6vw, 5rem) 1.5rem 5rem;
		overflow-wrap: anywhere;
	}

	.blog :global(h1) {
		font-size: clamp(2.5rem, 6vw, 4.5rem);
		line-height: 1.06;
		margin: 0 0 1rem;
	}

	.blog :global(p) {
		line-height: 1.65;
	}

	.blog :global(a) {
		color: var(--victory-purple);
		text-underline-offset: 0.2em;
	}

	.blog :global(.blog-meta) {
		font-size: 0.95rem;
		color: var(--body);
	}

	.blog :global(.blog-panel) {
		padding: clamp(1rem, 4vw, 2rem);
		border: 1px solid var(--outline, #726983);
		border-radius: 1rem;
		background: var(--secondary-container);
	}

	.blog :global(.blog-form) {
		display: grid;
		gap: 0.9rem;
		justify-items: start;
		margin: 1rem 0 0;
	}

	.blog :global(.blog-form label:not(.checkbox)) {
		width: 100%;
		display: grid;
		gap: 0.35rem;
	}

	.blog :global(.blog-form input:not([type='checkbox'])),
	.blog :global(.blog-form textarea) {
		width: 100%;
		box-sizing: border-box;
		font: inherit;
		line-height: 1.5;
		border: 1px solid var(--outline, #726983);
		border-radius: 0.5rem;
		padding: 0.65rem 0.75rem;
		background: var(--background);
		color: var(--on-background);
	}

	.blog :global(.blog-form textarea) {
		resize: vertical;
	}

	.blog :global(.blog-button) {
		cursor: pointer;
		font: inherit;
		font-weight: 600;
		border: 1px solid var(--victory-purple);
		border-radius: 0.5rem;
		padding: 0.55rem 0.85rem;
		color: var(--victory-purple);
		background: var(--background);
	}

	.blog :global(.blog-button:hover) {
		box-shadow: inset 0 0 0 1px var(--victory-purple);
	}

	.blog :global(.blog-error) {
		margin: 0.75rem 0;
		padding-left: 0.75rem;
		border-left: 3px solid var(--victory-purple);
	}
</style>
