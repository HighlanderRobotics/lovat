<script lang="ts">
	import type { BreakdownDetailsReport } from '#lib/api/endpoints.ts';
	import { breakdowns } from '#lib/metrics.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { FormBreakdownDetail } from './formDetails.ts';
	let {
		path,
		rows = [],
		onreport,
		form,
		onformreport,
	}: {
		path?: string;
		rows?: BreakdownDetailsReport[];
		onreport?: (row: BreakdownDetailsReport) => void;
		form?: FormBreakdownDetail;
		onformreport?: (id: string) => void;
	} = $props();
	const definition = $derived(breakdowns.find((b) => b.path === path));
	let selected = $state<string>('');
	const options = $derived(
		form?.options ??
			definition?.segments.map((segment) => ({
				id: segment.path,
				label: segment.localizedNameSingular,
			})) ??
			[],
	);
	const active = $derived(
		options.some((option) => option.id === selected)
			? selected
			: (options[0]?.id ?? ''),
	);
	const labelOf = (id: string) =>
		options.find((option) => option.id === id)?.label ?? id;
	const entries = $derived(
		form
			? form.reports
					.filter((row) => row.segments.includes(active))
					.map((row) => ({
						event: form.name,
						label: row.label,
						details: row.segments.map(labelOf).join(', '),
						open: () => onformreport?.(row.id),
					}))
			: rows
					.filter((row) => row.segmentPath === active)
					.map((row) => ({
						event: row.match.localizedTournament,
						label: `${row.match.type === 0 ? 'Qualifier' : 'Elimination'} ${row.match.number} · ${row.scouterName ?? `Scouter from ${row.sourceTeam}`}`,
						details: rows
							.filter(
								(other) =>
									other.match.toMediumKey() === row.match.toMediumKey() &&
									other.scouterName === row.scouterName,
							)
							.map((other) => labelOf(other.segmentPath))
							.join(', '),
						open: () => onreport?.(row),
					})),
	);
	const events = $derived([...new Set(entries.map((row) => row.event))]);
</script>

<div class="breakdown-chips" role="group" aria-label="Breakdown segments">
	{#each options as segment (segment.id)}<button
			aria-pressed={active === segment.id}
			onclick={() => (selected = segment.id)}
			>{#if active === segment.id}<img
					src="/design-assets/e1d2e.svg"
					width="14"
					height="14"
					alt=""
				/>{/if}{segment.label}</button
		>{/each}
</div>
{#each events as event}<h2>{event}</h2>
	<div class="event-reports">
		{#each entries.filter((row) => row.event === event) as row}<button
				onclick={row.open}
				><span><strong>{row.label}</strong><small>{row.details}</small></span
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
