<script lang="ts">
	import type { TeamSummary } from '#lib/data/model.ts';
	let { team }: { team: TeamSummary } = $props();
	let failed = $state(false);
	$effect(() => {
		team.branding.logo;
		failed = false;
	});
</script>

<span
	class="logo"
	style:background={team.branding.color ?? 'var(--mg-surface, #292929)'}
>
	{#if team.branding.logo && !failed}<img
			src={team.branding.logo}
			width="30"
			height="30"
			alt=""
			onerror={() => (failed = true)}
		/>{/if}
</span>
<span class="name">{team.number} - {team.name}</span>

<style>
	.logo {
		width: 38px;
		height: 38px;
		flex-shrink: 0;
		display: grid;
		place-items: center;
		border-radius: 8px;
	}
	.name {
		min-width: 0;
		font:
			500 15px/20px Roboto,
			sans-serif;
		overflow-wrap: anywhere;
	}
	img {
		object-fit: contain;
	}
</style>
