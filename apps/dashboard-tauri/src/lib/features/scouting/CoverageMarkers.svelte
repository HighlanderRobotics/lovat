<script lang="ts">
	let {
		scouters,
		blue = false,
	}: { scouters: { name: string; isScouted: boolean }[]; blue?: boolean } =
		$props();
</script>

<span class="markers" class:blue>
	{#each scouters.slice(0, 2) as scouter}<img
			class:done={scouter.isScouted}
			src={scouter.isScouted
				? '/design-assets/4aa19.svg'
				: '/design-assets/3fcc5.svg'}
			width="12"
			height="12"
			alt=""
		/>{/each}
	{#if scouters.length > 2}<span class="more">+{scouters.length - 2}</span
		>{:else if !scouters.length}<span aria-hidden="true">—</span>{/if}
</span>

<style>
	.markers {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 1px;
		--station-color: #793f3e;
		white-space: nowrap;
		vertical-align: middle;
	}
	.markers.blue {
		--station-color: #364077;
	}
	img {
		display: block;
		flex-shrink: 0;
		border-radius: 50%;
	}
	img.done {
		background: var(--station-color);
	}
	.more {
		font:
			500 9px/12px Heebo,
			sans-serif;
	}
</style>
