<script lang="ts">
	import type { BreakdownDetailsReport } from '#lib/api/endpoints.ts';
	import { breakdowns } from '#lib/metrics.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	let {
		path,
		rows,
		onreport,
	}: {
		path: string;
		rows: BreakdownDetailsReport[];
		onreport: (row: BreakdownDetailsReport) => void;
	} = $props();
	const definition = $derived(breakdowns.find((b) => b.path === path));
	let selected = $state<string>('');
	const active = $derived(selected || definition?.segments[0]?.path || '');
	const filtered = $derived(rows.filter((row) => row.segmentPath === active));
	const events = $derived([
		...new Set(filtered.map((row) => row.match.localizedTournament)),
	]);
	const labels = (row: BreakdownDetailsReport) =>
		rows
			.filter(
				(other) =>
					other.match.toMediumKey() === row.match.toMediumKey() &&
					other.scouterName === row.scouterName,
			)
			.map(
				(other) =>
					definition?.segments.find((s) => s.path === other.segmentPath)
						?.localizedNameSingular ?? other.segmentPath,
			)
			.join(', ');
</script>

<div class="breakdown-chips" role="group" aria-label="Breakdown segments">
	{#each definition?.segments ?? [] as segment}<button
			aria-pressed={active === segment.path}
			onclick={() => (selected = segment.path)}
			>{#if active === segment.path}<img
					src="/design-assets/e1d2e.svg"
					width="14"
					height="14"
					alt=""
				/>{/if}{segment.localizedNameSingular}</button
		>{/each}
</div>
{#each events as event}<h2>{event}</h2>
	<div class="event-reports">
		{#each filtered.filter((row) => row.match.localizedTournament === event) as row}<button
				onclick={() => onreport(row)}
				><span
					><strong
						>{row.match.type === 0 ? 'Qualifier' : 'Elimination'}
						{row.match.number} · {row.scouterName ??
							`Scouter from ${row.sourceTeam}`}</strong
					><small>{labels(row)}</small></span
				><img
					src="/design-assets/ee233.svg"
					width="16"
					height="16"
					alt=""
				/></button
			>{/each}
	</div>{:else}<EmptyState title="No reports for this segment" />{/each}

<style>
	.breakdown-chips {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		margin-bottom: 20px;
	}
	.breakdown-chips button {
		display: flex;
		align-items: center;
		gap: 3px;
		height: 36px;
		padding: 0 12px;
		background: #ffffff14;
		color: #e6e6e6;
		border: 1px solid #ffffff14;
		border-radius: 8px;
		font:
			500 13px/16px Roboto,
			sans-serif;
	}
	.breakdown-chips [aria-pressed='true'] {
		background: #40356a;
		color: #d7ccff;
	}
	h2 {
		font:
			500 20px/32px Heebo,
			sans-serif;
		margin: 14px 0 10px;
	}
	.event-reports {
		display: grid;
		gap: 10px;
	}
	.event-reports button {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		width: 100%;
		min-height: 65px;
		background: #292929;
		border: 1px solid #424242;
		border-radius: 7px;
		color: #e0e0e0;
		text-align: left;
	}
	.event-reports span {
		display: grid;
		flex: 1;
	}
	.event-reports strong {
		font:
			500 16px/24px Heebo,
			sans-serif;
	}
	.event-reports small {
		font:
			400 14px/21px Heebo,
			sans-serif;
		color: #b8b8b8;
	}
</style>
