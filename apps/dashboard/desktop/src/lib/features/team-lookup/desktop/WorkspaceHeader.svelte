<script lang="ts">
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import { dedupeTournamentYear } from '#lib/tournamentLabels.ts';
	import FavoriteTeamButton from '../FavoriteTeamButton.svelte';
	import SegmentedChoice from '#lib/shared/components/SegmentedChoice.svelte';
	let {
		number,
		displayNumber,
		name,
		logo,
		account,
		favorite = true,
		rank,
		record,
		event,
		active,
		onsection,
		forms = [],
	}: {
		number: number;
		displayNumber?: string | number;
		name?: string;
		logo?: string;
		account: string;
		favorite?: boolean;
		rank?: number | null;
		record?: string | null;
		event?: string;
		active: string;
		onsection: (section: string) => void;
		forms?: readonly { id: string; label: string }[];
	} = $props();
	const sections = $derived([
		...['Overview', 'Metrics', 'Breakdowns', 'Notes', 'Matches'].map(
			(value) => ({ value, label: value }),
		),
		...forms.map((form) => ({ value: 'form:' + form.id, label: form.label })),
	]);
</script>

<div class="workspace-header">
	<div class="identity">
		<div class="team">
			<TeamLogo {number} src={logo} size={52} imageSize={46} />
			<div class="name">
				<h2>
					{displayNumber ?? number}{#if favorite}<FavoriteTeamButton
							{number}
							{account}
						/>{/if}
				</h2>
				<p>{name ?? 'Team'}</p>
			</div>
		</div>
		<div class="context">
			{#if event}<div class="event">
					<strong>{dedupeTournamentYear(event)}</strong>
				</div>{/if}
			{#if rank != null || record}
				<div class="standing">
					<span>Rank</span><strong>{rank == null ? '—' : '#' + rank}</strong>
				</div>
				<div class="standing">
					<span>Record</span><strong>{record ?? '—'}</strong>
				</div>
			{/if}
		</div>
	</div>
	<div class="toolbar">
		<SegmentedChoice
			label="Team Lookup sections"
			items={sections}
			bind:value={() => active, onsection}
		/>
	</div>
</div>

<style>
	.workspace-header {
		position: sticky;
		top: 0;
		z-index: 7;
		background: var(--mg-base, #171717);
		padding: 4px 0 12px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	.identity {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 24px;
		padding: 6px 0 16px;
	}
	.team {
		display: flex;
		align-items: center;
		gap: 14px;
		min-width: 0;
	}
	.name {
		min-width: 0;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 4px;
		font:
			500 28px/34px Heebo,
			Roboto,
			sans-serif;
		margin: 0;
	}
	p {
		font:
			400 16px/21px Roboto,
			sans-serif;
		margin: 0;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		overflow-wrap: anywhere;
	}
	.context {
		display: flex;
		align-items: center;
		gap: 22px;
		min-width: 0;
	}
	.context > div {
		display: grid;
		gap: 4px;
		min-width: 0;
	}
	.context span {
		font-size: 12px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
	}
	.context strong {
		font-size: 15px;
		font-weight: 500;
		color: inherit;
		text-decoration: none;
	}
	.standing {
		padding-left: 20px;
		border-left: 1px solid var(--mg-line-subtle, #424242);
		white-space: nowrap;
	}
	.standing strong {
		font:
			500 22px/26px Roboto,
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		overflow-x: auto;
		flex-wrap: nowrap;
	}
	@media (max-width: 1100px) {
		.context {
			gap: 10px;
		}
		.standing {
			padding-left: 10px;
		}
		.event {
			max-width: 200px;
		}
		.identity {
			gap: 12px;
		}
	}
	@media (max-width: 780px) {
		.identity {
			align-items: flex-start;
			flex-wrap: wrap;
		}
		.context {
			flex-wrap: wrap;
		}
		.event {
			max-width: none;
		}
	}
</style>
