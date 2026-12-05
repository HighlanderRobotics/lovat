<script lang="ts">
	import EmptyState from './EmptyState.svelte';
	let { title, body }: { image?: string; title: string; body?: string } = $props();
</script>

<EmptyState {title} body={body ?? ''} />
