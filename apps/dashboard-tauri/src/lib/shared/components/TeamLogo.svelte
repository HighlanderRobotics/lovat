<script lang="ts">
	let {
		number,
		src,
		color,
		size = 38,
		imageSize = 30,
	}: {
		number: number;
		src?: string;
		color?: string;
		size?: number;
		imageSize?: number;
	} = $props();
	let failed = $state('');
	const showImage = $derived(!!src && src !== failed);
</script>

<span
	class="logo"
	style:width={`${size}px`}
	style:height={`${size}px`}
	style:font-size={`${Math.floor(size * 0.29)}px`}
	style:background={showImage ? (color ?? '#292929') : undefined}
	aria-hidden="true"
>
	{#if showImage}<img
			{src}
			width={imageSize}
			height={imageSize}
			alt=""
			onerror={() => (failed = src ?? '')}
		/>
	{:else}{number}{/if}
</span>

<style>
	.logo {
		display: inline-grid;
		place-items: center;
		flex: none;
		border-radius: 4px;
		background: #505050;
		color: #f0f0f0;
		font-family: Roboto, sans-serif;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	img {
		object-fit: contain;
	}
</style>
