<script lang="ts">
	import {
		Button,
		Checkbox,
		TextField,
		TextArea,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { DashboardSession } from '#lib/app/session.svelte.ts';
	import type { MatchSummary } from '#lib/data/model.ts';
	import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
	import { localEventPartition } from '#lib/features/scouting/watch-groups/model.ts';
	import {
		allianceFor,
		briefingLines,
		emptyBriefing,
		normalizeBriefing,
		readinessChecklist,
		type Briefing,
	} from './model.ts';
	import PartnerReadiness from './PartnerReadiness.svelte';
	import SharedStrategySnapshot from '#lib/shared/workspace/SharedStrategySnapshot.svelte';

	let {
		session,
		match,
		onlookup,
		onreport,
	}: {
		session: DashboardSession;
		match: MatchSummary;
		onlookup: (team: number) => void;
		onreport: (report: string, team: number) => void;
	} = $props();
	const scope = $derived(
		localEventPartition(session.data.kind, session.user, session.event?.id),
	);
	const key = $derived(scope ? JSON.stringify([scope, match.key]) : null);
	const alliance = $derived(allianceFor(match, session.user?.team ?? 0));
	const names = $derived(
		new Map((session.roster ?? []).map((team) => [team.number, team.name])),
	);
	const fields = [
		{
			key: 'priority',
			label: 'RP priorities',
			hint: 'Describe season-specific RP objectives',
		},
		{ key: 'deadline', label: 'Finalize / huddle by', hint: 'e.g. before Q40' },
		{
			key: 'autonomous',
			label: 'Autonomous plan',
			hint: 'Starting positions and timing',
		},
		{
			key: 'teleop',
			label: 'Teleop plan',
			hint: 'Scoring, support, and defense roles',
		},
		{
			key: 'endgame',
			label: 'Endgame plan',
			hint: 'Sequence and contingencies',
		},
		{
			key: 'contingency',
			label: 'Contingency plan',
			hint: 'If a robot cannot execute the assigned role',
		},
		{
			key: 'opposition',
			label: 'Opposing alliance',
			hint: 'Expected strategies and response',
		},
	] as const;
	let draft = $state<Briefing>(emptyBriefing());
	let loadedKey = $state<string | null>(null);
	let notice = $state('');
	let evidence: HTMLElement;
	const ready = $derived(!!key && loadedKey === key && alliance.length > 0);
	$effect(() => {
		const current = key;
		const participants = alliance;
		untrack(() => {
			loadedKey = current;
			draft = current
				? normalizeBriefing(
						loadDraft(current, 'match-brief', null),
						participants,
					)
				: emptyBriefing();
			notice = '';
		});
	});
	function save(value: Briefing) {
		if (!ready || !key) return;
		draft = normalizeBriefing(value, alliance);
		notice = saveDraft(key, 'match-brief', draft) ?? '';
	}
	function updateField(field: (typeof fields)[number]['key'], value: string) {
		save({ ...draft, [field]: value, confirmed: false });
	}
	function updateRole(team: number, value: string) {
		save({
			...draft,
			roles: { ...draft.roles, [team]: value },
			confirmed: false,
		});
	}
	function updateCheck(index: number, checked: boolean) {
		save({
			...draft,
			checks: checked
				? [...draft.checks, index]
				: draft.checks.filter((n) => n !== index),
			confirmed: false,
		});
	}
	function print() {
		if (!ready) return;
		const printable = document.createElement('section');
		printable.id = 'lovat-brief-print';
		const heading = document.createElement('h1');
		heading.textContent =
			(session.event?.name ?? '') + ' · ' + match.label + ' match brief';
		const subtitle = document.createElement('p');
		subtitle.textContent =
			'Private device-local briefing · Red: ' +
			match.red.join(', ') +
			' · Blue: ' +
			match.blue.join(', ');
		const body = document.createElement('p');
		body.textContent = briefingLines(draft, alliance, names).join('\n');
		printable.append(heading, subtitle, body);
		if (evidence) {
			const evidenceText = document.createElement('p');
			evidenceText.textContent = evidence.innerText;
			printable.append(evidenceText);
		}
		const rule = document.createElement('style');
		rule.textContent =
			'@media screen {#lovat-brief-print{display:none}} @media print {html,body{height:auto!important;overflow:visible!important;background:#fff!important}body>*:not(#lovat-brief-print){display:none!important}#lovat-brief-print{display:block!important;position:static!important;color:#111!important;background:#fff!important;padding:16px;font:14px/1.5 sans-serif;}#lovat-brief-print p{white-space:pre-wrap;overflow-wrap:anywhere}}';
		printable.append(rule);
		document.body.append(printable);
		const clean = () => {
			printable.remove();
			window.removeEventListener('afterprint', clean);
		};
		window.addEventListener('afterprint', clean, { once: true });
		try {
			window.print();
		} finally {
			// Fallback for embedded webviews which do not dispatch afterprint.
			setTimeout(clean, 60_000);
		}
	}
</script>

<section class="brief" aria-label="Match planning brief">
	{#if ready}
		<div class="brief-heading">
			<div>
				<h2>Match briefing</h2>
				<small
					>Personal draft on this device · {draft.confirmed
						? 'Marked ready'
						: 'Draft'}</small
				>
			</div>
			{#if key && session.event && session.data.kind === 'api'}
				{#key key}<SharedStrategySnapshot
						kind="match-briefs"
						id={session.event.id + ':' + match.key}
						label="brief"
						value={{
							id: session.event.id + ':' + match.key,
							eventId: session.event.id,
							matchKey: match.key,
							brief: draft,
						}}
						editable={session.user?.role === 'admin'}
						oncopy={(value) =>
							save(
								normalizeBriefing(
									(value as { brief?: unknown })?.brief,
									alliance,
								),
							)}
					/>{/key}
			{/if}
			<Button variant="secondary" onclick={print}>Print brief</Button>
		</div>
		<div class="briefing-grid">
			<div class="panel">
				<h3>Plan</h3>
				{#each fields as field (field.key)}
					{#if field.key === 'deadline'}<TextField
							label={field.label}
							placeholder={field.hint}
							maxlength={2000}
							bind:value={
								() => draft[field.key], (value) => updateField(field.key, value)
							}
						/>
					{:else}<TextArea
							label={field.label}
							placeholder={field.hint}
							rows={2}
							maxlength={2000}
							bind:value={
								() => draft[field.key], (value) => updateField(field.key, value)
							}
						/>{/if}
				{/each}
			</div>
			<div class="panel">
				<h3>Alliance assignments</h3>
				{#each alliance as team (team)}
					<TextArea
						label={team + ' · ' + (names.get(team) ?? 'Team')}
						placeholder="Robot role"
						rows={2}
						maxlength={2000}
						bind:value={
							() => draft.roles[team] ?? '', (value) => updateRole(team, value)
						}
					/>
				{/each}
				<h3>Huddle checklist</h3>
				{#each readinessChecklist as item, index (item)}
					<Checkbox
						label={item}
						checked={draft.checks.includes(index)}
						onchange={(e) =>
							updateCheck(index, (e.currentTarget as HTMLInputElement).checked)}
					/>
				{/each}
				<Button
					variant="secondary"
					disabled={draft.checks.length !== readinessChecklist.length}
					onclick={() => save({ ...draft, confirmed: !draft.confirmed })}
					>{draft.confirmed ? 'Return to draft' : 'Mark huddle ready'}</Button
				>
				<small
					>This is a personal checklist, not partner confirmation or a
					synchronized strategy plan.</small
				>
			</div>
		</div>
		{#if notice}<p role="alert">{notice}</p>{/if}
	{/if}
	<div bind:this={evidence} class="panel">
		<PartnerReadiness {session} {match} {onlookup} {onreport} />
	</div>
</section>

<style>
	.brief {
		display: grid;
		gap: 14px;
	}
	.brief-heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
	}
	h2,
	h3 {
		margin: 0;
	}
	h2 {
		font-size: 19px;
	}
	h3 {
		font-size: 16px;
		font-weight: 500;
	}
	small {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
	}
	.briefing-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}
	.panel {
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		padding: 14px;
		display: grid;
		align-content: start;
		gap: 12px;
		background: var(--mg-surface, #252525);
	}
	@media (max-width: 730px) {
		.briefing-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
