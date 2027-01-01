<script lang="ts">
	import { lovatAPI, raise } from '#lib/api/client.ts';
	let {
		src,
		alt,
		class: className = '',
		contain = false,
		onopen,
	}: {
		src: string;
		alt: string;
		class?: string;
		contain?: boolean;
		onopen?: (data: string) => void;
	} = $props();
	let result = $state<{ ref: string; data: string }>();
	let failure = $state(false);
	let retry = $state(0);
	const actual = $derived(
		src.startsWith('lovat-photo:')
			? result?.ref === src
				? result.data
				: undefined
			: src,
	);
	$effect(() => {
		const ref = src;
		retry;
		failure = false;
		if (!ref.startsWith('lovat-photo:')) return;
		let active = true;
		void (async () => {
			const response = await lovatAPI.resource(
				'GET',
				'/v1/manager/form-photos?ref=' + encodeURIComponent(ref),
			);
			if (!response.ok) raise(response, 'Photo unavailable');
			const data = response.json<{ data: string }>().data;
			if (!/^data:image\/(jpeg|png|webp);base64,/.test(data))
				throw new Error('Invalid photo');
			if (active) result = { ref, data };
		})().catch(() => {
			if (active) failure = true;
		});
		return () => {
			active = false;
		};
	});
</script>

{#if actual}
	{#if onopen}<button
			class="attachment-button"
			onclick={() => onopen?.(actual)}
			aria-label="Open response photo"
			><img src={actual} {alt} class={className} class:contain /></button
		>
	{:else}<img src={actual} {alt} class={className} class:contain />{/if}
{:else if failure}<button onclick={() => retry++}
		>Photo unavailable · Retry</button
	>
{:else}<span>Loading photo…</span>{/if}

<style>
	img {
		display: block;
		width: 100%;
		max-height: 320px;
		object-fit: cover;
		border-radius: 7px;
	}
	img.contain {
		object-fit: contain;
		max-height: 70vh;
	}
	.attachment-button {
		border: 0;
		background: none;
		padding: 0;
		cursor: pointer;
		width: 100%;
	}
</style>
