<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { toast } from '#lib/toast.svelte.ts';
	import { favoriteTeams, setTeamFavorite } from './favorites.svelte.ts';
	let { account, number }: { account: string; number: number } = $props();
	const favorite = $derived(favoriteTeams(account).includes(number));
</script>

<button
	type="button"
	aria-label="Favorite team"
	aria-pressed={favorite}
	onclick={() => {
		try {
			setTeamFavorite(account, number, !favorite);
		} catch {
			toast.error('Could not save favorite team.');
		}
	}}><Icon name="star" size={22} fill={favorite} /></button
>

<style>
	button {
		display: inline-grid;
		place-items: center;
		min-width: 36px;
		min-height: 36px;
		background: transparent;
		color: inherit;
		padding: 0;
		vertical-align: middle;
	}
	button[aria-pressed='true'] {
		color: var(--mg-fg-accent, #b59aff);
	}
</style>
