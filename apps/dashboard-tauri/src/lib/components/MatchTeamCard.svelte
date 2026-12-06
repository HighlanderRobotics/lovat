<script lang="ts">
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import { numToStringRounded as fixed } from '#lib/metrics.ts';
	import type { TeamSummary } from '#lib/data/model.ts';
	import type { Snippet } from 'svelte';
	let {
		team,
		value = null,
		subtitle,
		role = null,
		expanded = false,
		wholeNumber = false,
		onclick,
		children,
	}: {
		team: TeamSummary;
		value?: number | string | null;
		subtitle?: string;
		role?: number | null;
		expanded?: boolean;
		wholeNumber?: boolean;
		onclick?: () => void;
		children?: Snippet;
	} = $props();
	const roleAsset = $derived(
		role === 0 || role === 1
			? 'a2a18'
			: role === 2
				? '75eef'
				: role === 3
					? '20a2a'
					: null,
	);
</script>

<article class="match-team-card" use:teamColor={team.number}>
	<button
		class="team-main"
		{onclick}
		aria-expanded={children ? expanded : undefined}
	>
		<span class="avatar"
			>{#if team.branding.logo}<img
					src={team.branding.logo}
					width="24"
					height="24"
					alt=""
				/>{/if}</span
		>
		<span class="identity"
			><strong
				>{team.number}{#if roleAsset}<img
						src={`/design-assets/${roleAsset}.svg`}
						width="18"
						height="18"
						alt=""
					/>{/if}</strong
			><small>{subtitle ?? team.name}</small></span
		>
		{#if value !== null}<span class="value"
				>{typeof value === 'number'
					? wholeNumber
						? Math.round(value)
						: fixed(value)
					: value}</span
			>{/if}{#if children}<img
				class:expanded
				src="/design-assets/27b7f.svg"
				width="16"
				height="16"
				alt=""
			/>{/if}
	</button>{#if children && expanded}<div class="reports">
			{@render children()}
		</div>{/if}
</article>

<style>
	.match-team-card {
		width: 100%;
		overflow: hidden;
		border: 1px solid #424242;
		border-radius: 7px;
		background: #292929;
	}
	.team-main {
		display: flex;
		align-items: center;
		gap: 7px;
		width: 100%;
		padding: 7px;
		min-height: 52px;
		background: transparent;
		color: #e0e0e0;
		text-align: left;
	}
	.avatar {
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		border-radius: 4px;
		background: var(--team-primary, #292929);
		flex-shrink: 0;
	}
	.avatar img {
		object-fit: contain;
	}
	.identity {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.identity strong {
		display: flex;
		align-items: center;
		gap: 2px;
		font:
			500 16px/18px Heebo,
			sans-serif;
	}
	small {
		font:
			400 10px/15px Heebo,
			sans-serif;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.value {
		font:
			500 24px/32px Heebo,
			sans-serif;
		white-space: nowrap;
	}
	.team-main > img {
		transition: transform 160ms ease;
	}
	.team-main > img.expanded {
		transform: rotate(90deg);
	}
	.reports {
		padding: 0 7px 7px;
	}
</style>
