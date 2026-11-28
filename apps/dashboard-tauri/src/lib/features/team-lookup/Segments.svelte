<script lang="ts">
	let {
		segments,
	}: { segments: { id: string; label: string; percent: number }[] } = $props();
	const shown = $derived(segments.filter((segment) => segment.percent > 0));
</script>

{#if shown.length}
	<div class="segments" aria-hidden="true">
		{#each shown as segment, i (segment.id)}
			<span
				style:--weight={segment.percent}
				style:background={`var(--segment-${i % 4})`}
			></span>
		{/each}
	</div>
	<ul>
		{#each shown as segment, i (segment.id)}
			<li>
				<span class="dot" style:background={`var(--segment-${i % 4})`}
				></span>{segment.label}<strong>{Math.round(segment.percent)}%</strong>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.segments {
		display: flex;
		gap: 3px;
		overflow: auto;
		border-radius: 6px;
	}
	.segments span {
		flex: var(--weight, 1) 1 0;
		min-width: 18px;
		height: 12px;
	}
	.segments,
	ul {
		--segment-0: #b59aff;
		--segment-1: #66c9b4;
		--segment-2: #dfab75;
		--segment-3: #8eaefc;
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 8px 0 0;
		display: grid;
		gap: 4px;
	}
	li {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	li strong {
		margin-left: auto;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #b59aff;
	}
</style>
