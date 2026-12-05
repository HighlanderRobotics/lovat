<script lang="ts">
	import type { MatchScheduleMatch } from '#lib/api/endpoints.ts';
	import { MatchType } from '#lib/models/match.ts';
	let {
		match,
		onteam,
	}: { match: MatchScheduleMatch; onteam: (team: number) => void } = $props();
</script>

<article class="match-preview" aria-label="Match preview">
	<header>
		<strong
			>{match.identity.type === MatchType.qualifier
				? 'Qualification'
				: 'Elimination'}
			{match.identity.number}</strong
		><span>{match.isFinished ? 'Completed' : 'Scheduled'}</span>
	</header>
	{#each ['blue', 'red'] as alliance}<div
			class="alliance {alliance}"
			aria-label={`${alliance} alliance`}
		>
			{#each alliance === 'blue' ? match.blue : match.red as slot}<div>
					<button onclick={() => onteam(slot.teamNumber)}
						>{slot.teamNumber}</button
					><small
						>{slot.scouters.map((s) => s.name).join(', ') ||
							'Unassigned'}</small
					>
				</div>{/each}
		</div>{/each}
</article>

<style>
	.match-preview {
		border-radius: 7px;
		overflow: hidden;
		background: #292929;
	}
	header {
		display: flex;
		gap: 8px;
		align-items: center;
		padding: 10px;
		font:
			500 14px/20px Heebo,
			sans-serif;
	}
	header span {
		font:
			400 10px/16px Roboto,
			sans-serif;
		background: #ffffff14;
		padding: 2px 5px;
		border-radius: 4px;
	}
	.alliance {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
		padding: 8px 10px;
	}
	.blue {
		background: #364077;
	}
	.red {
		background: #793f3e;
	}
	button {
		color: #e6e6e6;
		background: transparent;
		font:
			500 18px/24px Heebo,
			sans-serif;
		padding: 0;
	}
	small {
		display: block;
		font:
			400 11px/16px Roboto,
			sans-serif;
		overflow-wrap: anywhere;
	}
</style>
