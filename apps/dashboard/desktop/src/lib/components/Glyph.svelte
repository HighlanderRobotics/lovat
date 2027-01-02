<script lang="ts">
	let {
		name,
		size = 24,
		fill = false,
	}: { name: string; size?: number; fill?: boolean } = $props();
</script>

<!-- Same 24px rounded outline geometry as the Dashboard rail's exported icons. -->
<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'filter_list'}
		<path d="M4 7h16M7 12h10M10 17h4" />
	{:else if name === 'view_column'}
		<rect x="3" y="4" width="18" height="16" rx="2" /><path
			d="M9 4v16M15 4v16"
		/>
	{:else if name === 'refresh'}
		<path
			d="M20 7v5h-5M4 17v-5h5M5.3 8.6a7.5 7.5 0 0 1 12.2-2.5L20 9M4 15l2.5 2.9a7.5 7.5 0 0 0 12.2-2.5"
		/>
	{:else if name === 'more_horiz'}
		<circle cx="5" cy="12" r="1" fill="currentColor" /><circle
			cx="12"
			cy="12"
			r="1"
			fill="currentColor"
		/><circle cx="19" cy="12" r="1" fill="currentColor" />
	{:else if name === 'star'}
		<path
			fill={fill ? 'currentColor' : 'none'}
			d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"
		/>
	{:else if name === 'flag'}
		<path d="M5 21V4" /><path
			fill={fill ? 'currentColor' : 'none'}
			d="M5 5c5-3 9 3 14 0v11c-5 3-9-3-14 0"
		/>
	{:else if name === 'compare_arrows'}
		<path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4" />
	{:else if name === 'check_circle'}
		<circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" />
	{:else if name === 'drag_indicator'}
		{#each [7, 12, 17] as y}<circle
				cx="9"
				cy={y}
				r="1"
				fill="currentColor"
			/><circle cx="15" cy={y} r="1" fill="currentColor" />{/each}
	{:else if name === 'edit'}
		<path d="m14 5 5 5M4 20l4.5-1L20 7.5a2.1 2.1 0 0 0-3-3L5.5 16 4 20Z" />
	{:else if name === 'keyboard_arrow_up'}
		<path d="m6 15 6-6 6 6" />
	{:else if name === 'keyboard_arrow_down'}
		<path d="m6 9 6 6 6-6" />
	{:else if name === 'bar_chart'}
		<path d="M3 3v18h18M8 16v-5M13 16V7M18 16V4" />
	{:else if name === 'settings'}
		<path
			d="M12 2h2l.7 3 2 .8 2.7-1.6 1.4 1.4-1.6 2.7.8 2 3 .7v2l-3 .7-.8 2 1.6 2.7-1.4 1.4-2.7-1.6-2 .8-.7 3h-2l-.7-3-2-.8-2.7 1.6-1.4-1.4 1.6-2.7-.8-2-3-.7v-2l3-.7.8-2-1.6-2.7 1.4-1.4 2.7 1.6 2-.8.7-3Z"
			transform="translate(-1 0)"
		/><circle cx="11" cy="12" r="3" />
	{:else if name === 'arrow_up'}
		<path d="M12 19V5m-6 6 6-6 6 6" />
	{:else if name === 'arrow_down'}
		<path d="M12 5v14m-6-6 6 6 6-6" />
	{:else if name === 'arrow_up_down'}
		<path d="M7 20V4m-4 4 4-4 4 4M17 4v16m-4-4 4 4 4-4" />
	{:else if name === 'arrow_right'}
		<path d="M4 12h16m-6-6 6 6-6 6" />
	{:else if name === 'chevron_right'}
		<path d="m9 6 6 6-6 6" />
	{:else if name === 'chevron_left'}
		<path d="m15 6-6 6 6 6" />
	{:else if name === 'close'}
		<path d="m6 6 12 12M18 6 6 18" />
	{/if}
</svg>

<style>
	svg {
		display: inline-block;
		vertical-align: middle;
		flex-shrink: 0;
	}
</style>
