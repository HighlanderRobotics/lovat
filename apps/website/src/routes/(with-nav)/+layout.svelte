<script>
	import Navbar from '#lib/Navbar.svelte';
	import { page } from '$app/state';
	let { children } = $props();
</script>

<Navbar hasBanner={page.url.pathname === '/'} />
<div class="main-content">
	{@render children()}
</div>
