<script lang="ts">
	import FormAttachment from './FormAttachment.svelte';
	import { IconButton } from '@highlanderrobotics/magnolia-svelte/v2';

	let { photos, label }: { photos: readonly string[]; label: string } =
		$props();
	let index = $state(0);
	const active = $derived(index % Math.max(1, photos.length));
</script>

{#if photos.length}
	<div
		class="form-photo-preview"
		role="group"
		aria-roledescription="carousel"
		aria-label={label}
	>
		<FormAttachment class="photo" src={photos[active]} alt={label} />
		{#if photos.length > 1}
			<span class="sr-only" aria-live="polite"
				>Photo {active + 1} of {photos.length}</span
			>
			<div class="photo-arrow previous">
				<IconButton
					variant="tertiary"
					label="Previous photo"
					onclick={() => (index = (active + photos.length - 1) % photos.length)}
				>
					{#snippet icon()}<img
							src="/design-assets/d17d3.svg"
							class="previous-icon"
							alt=""
						/>{/snippet}
				</IconButton>
			</div>
			<div class="photo-arrow next">
				<IconButton
					variant="tertiary"
					label="Next photo"
					onclick={() => (index = (active + 1) % photos.length)}
				>
					{#snippet icon()}<img
							src="/design-assets/d17d3.svg"
							alt=""
						/>{/snippet}
				</IconButton>
			</div>
		{/if}
	</div>
{:else}
	<p>No photo</p>
{/if}

<style>
	.form-photo-preview {
		position: relative;
		width: 100%;
		aspect-ratio: 316 / 211;
		border-radius: 7px;
		overflow: hidden;
	}
	:global(.form-photo-preview .photo) {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.photo-arrow {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
	}
	.previous {
		inset-inline-start: 0;
	}
	.next {
		inset-inline-end: 0;
	}
	.previous-icon {
		transform: scaleX(-1);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	p {
		margin: 0;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
</style>
