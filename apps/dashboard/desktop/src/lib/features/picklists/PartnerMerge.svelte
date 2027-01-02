<script lang="ts">
	import Glyph from '#lib/components/Glyph.svelte';
	import {
		Button,
		Dialog,
		Select,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { lovatAPI, raise } from '#lib/api/client.ts';
	type PartnerMergeProposal = {
		id: string;
		eventId: string;
		recipientTeam: number;
		name: string;
		teams: number[];
	};
	type PartnerMergeApproval = {
		revision: string;
		teams: number[];
		name: string;
	};

	let {
		eventId,
		teams,
		listName,
		ownTeam,
		onmerged,
	}: {
		eventId: string;
		teams: number[];
		listName: string;
		ownTeam: number;
		onmerged: () => void;
	} = $props();
	type Proposal = {
		id: string;
		senderTeam: number;
		recipientTeam: number;
		name: string;
		revision: string;
		teamCount: number;
		teams: number[];
		accepted: boolean;
	};
	let open = $state(false);
	let busy = $state(false);
	let error = $state('');
	let notice = $state('');
	let partner = $state('');
	let partners = $state<number[]>([]);
	let proposals = $state<Proposal[]>([]);
	let selected = $state<Proposal | null>(null);
	let mergedName = $state('');
	const comparison = $derived.by(() => {
		if (!selected) return [];
		const own = new Map(teams.map((team, i) => [team, i + 1]));
		const shared = new Map(selected.teams.map((team, i) => [team, i + 1]));
		return [...new Set([...teams, ...selected.teams])].map((team) => {
			const ownRank = own.get(team) ?? null;
			const partnerRank = shared.get(team) ?? null;
			return {
				team,
				ownRank,
				partnerRank,
				difference:
					ownRank === null || partnerRank === null
						? null
						: partnerRank - ownRank,
			};
		});
	});
	async function refresh() {
		busy = true;
		error = '';
		try {
			const response = await lovatAPI.resource(
				'GET',
				'/v1/manager/picklist-merges?eventId=' + encodeURIComponent(eventId),
			);
			if (!response.ok) raise(response, 'Partner proposals unavailable.');
			({ partners, proposals } = response.json<{
				partners: number[];
				proposals: Proposal[];
			}>());
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not load proposals.';
			partners = [];
			proposals = [];
		} finally {
			busy = false;
		}
	}
	async function offer() {
		if (busy || !partner || !teams.length) return;
		busy = true;
		error = '';
		const body: PartnerMergeProposal = {
			id: crypto.randomUUID(),
			eventId,
			recipientTeam: Number(partner),
			name: listName.slice(0, 100),
			teams: [...teams],
		};
		try {
			const response = await lovatAPI.resource(
				'PUT',
				'/v1/manager/picklist-merges/' + body.id,
				body,
			);
			if (!response.ok) raise(response, 'Could not send merge proposal.');
			notice =
				'Proposal sent. Your partner must approve with their own ranked list.';
			partner = '';
			await refresh();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not send proposal.';
		} finally {
			busy = false;
		}
	}
	async function accept() {
		if (!selected || !teams.length || !mergedName.trim() || busy) return;
		busy = true;
		error = '';
		const body: PartnerMergeApproval = {
			revision: selected.revision,
			teams: [...teams],
			name: mergedName.trim(),
		};
		try {
			const response = await lovatAPI.resource(
				'PUT',
				'/v1/manager/picklist-merges/from/' +
					selected.senderTeam +
					'/' +
					selected.id +
					'/accept',
				body,
			);
			if (!response.ok) raise(response, 'Could not merge picklists.');
			selected = null;
			notice = 'Merged copy saved to your team’s picklists.';
			await refresh();
			onmerged();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not approve merge.';
		} finally {
			busy = false;
		}
	}
</script>

<Button
	variant="secondary"
	onclick={() => {
		open = true;
		notice = '';
		selected = null;
		void refresh();
	}}>Partner merge</Button
>
<Dialog bind:open title="Partner picklist merge">
	<p>
		Only ranked team numbers are included. Notes, scouting reports, metrics, and
		weights are never shared. An accepted proposal creates a new picklist in the
		receiving team’s workspace; neither original list changes.
	</p>
	{#if error}<p role="alert">{error}</p>{/if}
	{#if notice}<p role="status">{notice}</p>{/if}
	{#if busy}<p>Loading…</p>{/if}
	<Select
		label="Scouting alliance partner"
		items={partners.map((team) => ({
			value: String(team),
			label: 'Team ' + team,
		}))}
		bind:value={() => partner, (value) => (partner = value ?? '')}
	/>
	<Button disabled={busy || !partner || !teams.length} onclick={offer}
		>Approve and send rank order</Button
	>
	<h3>Proposals</h3>
	{#each proposals as proposal (proposal.senderTeam + ':' + proposal.id)}
		<div class="proposal">
			<div>
				<strong>{proposal.name}</strong><small
					>Team {proposal.senderTeam}
					<Glyph name="arrow_right" size={14} />
					{proposal.recipientTeam} · {proposal.teamCount}
					ranked teams · {proposal.accepted
						? 'Accepted'
						: 'Awaiting recipient approval'}</small
				>
			</div>
			{#if proposal.recipientTeam === ownTeam && !proposal.accepted}
				<Button
					variant="secondary"
					disabled={busy || !teams.length}
					onclick={() => {
						selected = proposal;
						mergedName = ('Merged: ' + listName).slice(0, 100);
					}}>Review</Button
				>
			{/if}
		</div>
	{/each}
	{#if selected}
		<section>
			<p>
				Approve a normalized rank-average of your current list ({teams.length} teams)
				and Team {selected.senderTeam}’s proposed list. Only your team receives
				the merged copy. Missing ranks count as last.
			</p>
			<div class="comparison">
				<table aria-label="Partner rank disagreement">
					<thead
						><tr
							><th scope="col">Team</th><th scope="col">Your rank</th><th
								scope="col">Partner rank</th
							><th scope="col">Δ partner − yours</th></tr
						></thead
					>
					<tbody
						>{#each comparison as row (row.team)}
							<tr class:disagreement={row.difference !== 0}>
								<td>{row.team}</td><td>{row.ownRank ?? 'Not ranked'}</td><td
									>{row.partnerRank ?? 'Not ranked'}</td
								>
								<td
									>{row.difference === null
										? '—'
										: row.difference > 0
											? '+' + row.difference
											: row.difference}</td
								>
							</tr>
						{/each}</tbody
					>
				</table>
			</div>
			<TextField
				label="Merged picklist name"
				bind:value={mergedName}
				maxlength={100}
			/>
			<Button disabled={busy || !mergedName.trim()} onclick={accept}
				>Approve and create merged copy</Button
			>
			<Button variant="secondary" onclick={() => (selected = null)}
				>Cancel</Button
			>
		</section>
	{/if}
</Dialog>

<style>
	.comparison {
		max-height: 280px;
		overflow: auto;
	}
	.comparison table {
		border-collapse: collapse;
		width: 100%;
		text-align: left;
		font-size: 13px;
	}
	.comparison th,
	.comparison td {
		padding: 7px;
		border-bottom: 1px solid var(--mg-line-subtle);
	}
	.comparison .disagreement {
		color: var(--mg-fg-primary);
		font-weight: 600;
	}

	.proposal {
		display: flex;
		gap: 12px;
		align-items: center;
		justify-content: space-between;
		padding: 12px 0;
		border-bottom: 1px solid var(--mg-line-subtle);
	}
	.proposal small {
		display: block;
	}
	section {
		display: grid;
		gap: 8px;
	}
</style>
