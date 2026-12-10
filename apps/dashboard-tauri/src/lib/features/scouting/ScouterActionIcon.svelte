<script lang="ts">
	let { action }: { action: 'rename' | 'archive' | 'restore' } = $props();
</script>

<svg
	width="24"
	height="24"
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if action === 'rename'}
		<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
		<path d="M16 5l3 3m-9 6 1-4 7-7a2.12 2.12 0 0 1 3 3l-7 7z" />
	{:else}
		<rect width="20" height="5" x="2" y="3" rx="1" />
		{#if action === 'restore'}
			<path
				d="M4 8v11a2 2 0 0 0 2 2h2m12-13v11a2 2 0 0 1-2 2h-2M9 15l3-3 3 3m-3-3v9"
			/>
		{:else}
			<path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8m-10 4h4" />
		{/if}
	{/if}
</svg>
