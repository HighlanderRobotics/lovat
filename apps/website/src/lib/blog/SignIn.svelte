<script lang="ts">
	export let destination: string;
	export let signedIn = false;
</script>

<form method="POST" action="/blog/auth">
	<input type="hidden" name="destination" value={destination} />
	<button class="blog-button" type="submit" name="intent" value={signedIn ? 'sign-out' : 'sign-in'}>
		{signedIn ? 'Sign out of the blog' : 'Sign in with Lovat Dashboard'}
	</button>
</form>
