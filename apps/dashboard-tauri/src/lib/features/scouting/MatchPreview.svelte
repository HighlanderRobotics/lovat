<script lang="ts">
	import type { MatchScheduleMatch } from '#lib/api/endpoints.ts';
	import { MatchType } from '#lib/models/match.ts';
	let {
		match,
		onteam,
		onopen,
	}: {
		match: MatchScheduleMatch;
		onteam: (team: number) => void;
		onopen: () => void;
	} = $props();
</script>

<article class="match-preview" aria-label="Match card">
	<button class="match-header" onclick={onopen}
		><span
			>{match.identity.type === MatchType.qualifier
				? 'Qualification'
				: 'Elimination'}
			{match.identity.number}</span
		>{#if match.isScouted}<span class="badge">SCOUTED</span>{/if}<img
			src="/design-assets/49229.svg"
			width="24"
			height="24"
			alt=""
		/></button
	>
	{#each ['blue', 'red'] as alliance}<div
			class="alliance {alliance}"
			aria-label={`${alliance} alliance`}
		>
			{#each alliance === 'blue' ? match.blue : match.red as slot, i}<div
					class="station"
					style:align-items={['flex-start', 'center', 'flex-end'][i]}
				>
					<button class="number" onclick={() => onteam(slot.teamNumber)}
						>{slot.teamNumber}</button
					>
					{#each slot.scouters as scouter}<span class="scouter"
							>{#if scouter.isScouted}<img
									src={`/design-assets/${alliance === 'blue' ? 'd1c24' : '3036c'}.svg`}
									width="18"
									height="18"
									alt="Submitted"
								/>{/if}{scouter.name}</span
						>{:else}<span class="scouter">Unassigned</span>{/each}
					{#if slot.externalReportCount}<span class="external"
							>{slot.externalReportCount} external report{slot.externalReportCount ===
							1
								? ''
								: 's'}</span
						>{/if}
				</div>{/each}
		</div>{/each}
</article>

<style>
	.match-preview {
		border-radius: 7px;
		overflow: hidden;
		background: #292929;
		color: #e0e0e0;
		width: 341px;
		max-width: 100%;
	}
	.match-header {
		display: flex;
		align-items: center;
		gap: 7px;
		width: 100%;
		height: 44px;
		padding: 10px 8px 10px 10px;
		background: transparent;
		color: inherit;
		font:
			500 14px/21px Heebo,
			sans-serif;
		text-align: left;
	}
	.match-header > img {
		margin-left: auto;
	}
	.badge {
		padding: 4px 7px;
		border-radius: 5px;
		background: #424242;
		font:
			500 10px/14px Heebo,
			sans-serif;
		letter-spacing: 0.4px;
	}
	.alliance {
		display: flex;
		padding: 10px;
		min-height: 75px;
	}
	.blue {
		background: #364077;
		--secondary: #9ba6e5;
	}
	.red {
		background: #793f3e;
		--secondary: #e4a29f;
	}
	.station {
		display: flex;
		flex: 1;
		min-width: 0;
		flex-direction: column;
		gap: 1px;
	}
	.number {
		font:
			400 18px/21px Roboto,
			sans-serif;
		padding: 0;
		min-height: 21px;
		color: #e0e0e0;
		background: transparent;
	}
	.scouter,
	.external {
		display: flex;
		align-items: center;
		font:
			400 12px/15px Roboto,
			sans-serif;
		color: var(--secondary);
		overflow-wrap: anywhere;
	}
	.scouter {
		min-height: 18px;
		gap: 1px;
	}
</style>
