<script lang="ts">
	import {
		Button,
		Dialog,
		Select,
		TextArea,
		NumberField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type {
		ReportReviewField,
		ReportReviewSnapshot,
	} from '@lovat/contracts';
	import { loadReportReview, saveReportReview } from './api.ts';
	import {
		fields,
		fieldLabel,
		enumLabel,
		displayReviewValue,
		availableEvents,
		originalValue,
		reviewCommand,
		options,
	} from './model.ts';
	let {
		reportId,
		contextKey,
		close,
	}: { reportId: string; contextKey: string; close: () => void } = $props();
	let data = $state<ReportReviewSnapshot>();
	let loading = $state(false),
		olderLoading = $state(false),
		saving = $state(false),
		error = $state(''),
		notice = $state('');
	let field = $state<ReportReviewField>('disposition'),
		eventId = $state(''),
		text = $state(''),
		numeric = $state<number | undefined>(),
		choice = $state(''),
		reason = $state(''),
		evidence = $state('');
	let attempted = $state<{ signature: string; key: string }>();
	let generation = 0;
	const eventField = $derived(
		field === 'eventTime' || field === 'eventQuantity',
	);
	const enumOptions = $derived(
		field === 'autoClimb' || field === 'endgameClimb' || field === 'disposition'
			? options[field]
			: [],
	);
	const events = $derived(availableEvents(data, field));
	const command = $derived(
		data
			? reviewCommand(
					data,
					field,
					eventId,
					eventField ? numeric : enumOptions.length ? choice : text,
					reason,
					evidence,
				)
			: null,
	);
	const original = $derived(originalValue(data, field, eventId));
	function resetField() {
		eventId = '';
		text = '';
		numeric = undefined;
		choice = '';
	}
	async function reload(clearDraft = false) {
		const request = ++generation;
		const id = reportId;
		data = undefined;
		loading = true;
		olderLoading = false;
		error = '';
		if (clearDraft) {
			resetField();
			reason = evidence = '';
			attempted = undefined;
			notice = '';
			saving = false;
		}
		try {
			const result = await loadReportReview(id);
			if (request === generation && reportId === id) data = result;
		} catch (cause) {
			if (request === generation)
				error =
					cause instanceof Error ? cause.message : 'Could not load review.';
		} finally {
			if (request === generation) loading = false;
		}
	}
	$effect(() => {
		reportId;
		contextKey;
		untrack(() => void reload(true));
		return () => {
			generation++;
		};
	});
	async function save() {
		if (!data || !command || saving) return;
		const expected = data.revision;
		const id = reportId;
		const request = generation;
		const value = command;
		const signature = JSON.stringify([id, expected, value]);
		const pending =
			attempted?.signature === signature
				? attempted
				: { signature, key: crypto.randomUUID() };
		attempted = pending;
		saving = true;
		error = '';
		notice = '';
		try {
			await saveReportReview(id, expected, value, pending.key);
			if (request !== generation) return;
			attempted = undefined;
			resetField();
			reason = evidence = '';
			saving = false;
			notice = 'Review recorded. Raw report and metrics are unchanged.';
			await reload(false);
		} catch (cause) {
			if (request === generation)
				error =
					cause instanceof Error ? cause.message : 'Could not save review.';
		} finally {
			if (request === generation && reportId === id) saving = false;
		}
	}
	async function loadOlder() {
		if (!data || data.nextSkip === null || olderLoading || saving) return;
		const request = generation,
			current = data,
			skip = data.nextSkip;
		olderLoading = true;
		error = '';
		try {
			const result = await loadReportReview(reportId, skip);
			if (request !== generation) return;
			if (result.revision !== current.revision)
				throw new Error('Review history changed. Reload before continuing.');
			data = {
				...current,
				history: [...current.history, ...result.history],
				nextSkip: result.nextSkip,
			};
		} catch (cause) {
			if (request === generation)
				error =
					cause instanceof Error
						? cause.message
						: 'Could not load older reviews.';
		} finally {
			if (request === generation) olderLoading = false;
		}
	}
</script>

<Dialog open title="Report review" onclose={close}>
	<div class="review-scroll">
		<p class="muted">
			Only scouting leads can review reports from their own team within selected
			sources. Corrections are separate audit annotations; they do not overwrite
			submitted observations, alter predictions, or certify accuracy.
		</p>
		{#if loading}<p role="status">Loading review evidence…</p>
		{:else if data}
			<div class="evidence">
				<div>
					<small>Raw reliability</small><strong
						>{enumLabel(data.reliability)}</strong
					>
				</div>
				<div><small>Report flags</small><strong>{data.flagCount}</strong></div>
				<div><small>Source</small><strong>Team {data.sourceTeam}</strong></div>
			</div>
			<h3>Record a correction or review</h3>
			<Select
				label="Field"
				items={fields}
				disabled={saving}
				bind:value={
					() => field,
					(next) => {
						if (next && fields.some((row) => row.value === next)) {
							field = next as ReportReviewField;
							resetField();
						}
					}
				}
			/>
			{#if eventField}
				<Select
					label="Capture event"
					disabled={saving}
					items={events.map((row) => ({
						value: row.id,
						label:
							row.timeSeconds.toFixed(1) +
							's · ' +
							row.action.replaceAll('_', ' ') +
							' · ' +
							row.position.replaceAll('_', ' '),
					}))}
					bind:value={
						() => eventId || undefined,
						(next) => {
							eventId = next ?? '';
							numeric = undefined;
						}
					}
				/>
				{#if data.eventsOmitted}<p class="muted">
						Showing the first 500 captured events.
					</p>{/if}
				<NumberField
					label={field === 'eventTime'
						? 'Proposed time (seconds)'
						: 'Proposed quantity'}
					min={0}
					max={field === 'eventTime' ? 300 : 100000}
					step={field === 'eventTime' ? 0.1 : 1}
					disabled={saving}
					bind:value={numeric}
				/>
			{:else if enumOptions.length}
				<Select
					label={field === 'disposition' ? 'Review decision' : 'Proposed value'}
					items={enumOptions.map((option) => ({
						value: option,
						label: enumLabel(option),
					}))}
					disabled={saving}
					bind:value={
						() => choice || undefined, (next) => (choice = next ?? '')
					}
				/>
			{:else}<TextArea
					label="Proposed text"
					bind:value={text}
					disabled={saving}
					maxlength={5000}
				/>{/if}
			{#if field !== 'disposition'}
				<div class="captured">
					<strong>Raw value (unchanged)</strong>
					<p>{displayReviewValue(field, original)}</p>
				</div>
			{/if}
			<TextArea
				label="Reason (required)"
				bind:value={reason}
				disabled={saving}
				maxlength={2000}
			/>
			<TextArea
				label="Evidence / match reference (optional)"
				bind:value={evidence}
				disabled={saving}
				maxlength={2000}
			/>
			<Button disabled={saving || !command} onclick={save}
				>{saving ? 'Saving…' : 'Record review'}</Button
			>
			<h3>Audit history</h3>
			{#each data.history as entry (entry.revision)}
				<article class="history-entry">
					<div class="history-heading">
						<strong>{fieldLabel(entry.field)}</strong><small
							>{new Date(entry.reviewedAt).toLocaleString()}</small
						>
					</div>
					<small
						>{entry.reviewer}{entry.eventAction
							? ' · ' + entry.eventAction.replaceAll('_', ' ')
							: ''}</small
					>
					{#if entry.field !== 'disposition'}
						<div class="change">
							<div>
								<small>Raw at review</small>
								<p>{displayReviewValue(entry.field, entry.originalValue)}</p>
							</div>
							<div>
								<small>Proposed</small>
								<p>{displayReviewValue(entry.field, entry.value)}</p>
							</div>
						</div>
					{:else}<p>{displayReviewValue(entry.field, entry.value)}</p>{/if}
					<p><strong>Reason:</strong> {entry.reason}</p>
					{#if entry.evidence}<p>
							<strong>Evidence:</strong>
							{entry.evidence}
						</p>{/if}
				</article>
			{:else}<p class="muted">No previous reviews.</p>{/each}
			{#if data.nextSkip !== null}<Button
					variant="secondary"
					disabled={olderLoading || saving}
					onclick={loadOlder}
					>{olderLoading ? 'Loading…' : 'Load older reviews'}</Button
				>{/if}
		{/if}
		{#if notice}<p role="status">{notice}</p>{/if}
		{#if error}<p role="alert">{error}</p>
			<Button
				variant="secondary"
				disabled={loading || saving}
				onclick={() => reload(false)}>Reload review</Button
			>{/if}
	</div>
	{#snippet actions()}<Button variant="secondary" onclick={close}>Close</Button
		>{/snippet}
</Dialog>

<style>
	.review-scroll {
		display: grid;
		gap: 10px;
		max-height: 64dvh;
		overflow: auto;
		padding: 3px 4px 5px;
	}
	.muted,
	small {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
		line-height: 1.5;
	}
	h3 {
		font:
			500 16px/24px Heebo,
			sans-serif;
		margin: 5px 0 0;
	}
	p {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.evidence {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 5px;
	}
	.evidence > div,
	.captured,
	.history-entry {
		border: 1px solid var(--mg-line-subtle, #414141);
		border-radius: 7px;
		background: var(--mg-overlay, #262626);
		padding: 8px;
		display: grid;
		gap: 4px;
	}
	.evidence strong {
		font-size: 14px;
		overflow-wrap: anywhere;
	}
	.captured {
		font-size: 13px;
	}
	.history-entry {
		font-size: 13px;
	}
	.history-heading {
		display: flex;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 5px;
	}
	.change {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}
	.change > div {
		min-width: 0;
		border-left: 2px solid var(--mg-line-subtle, #414141);
		padding-left: 5px;
	}
</style>
