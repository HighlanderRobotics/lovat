<script lang="ts">
	import { teamGradientColor } from '#lib/teamColors.ts';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import { Button, IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { FormTab } from '#lib/features/forms/actions.ts';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	import { collapse } from '#lib/shared/motion/collapse.ts';
	import {
		coverageFilters,
		coverageStatus,
		matchesCoverageFilter,
		teamCoverage,
		type CoverageFilter,
	} from '#lib/data/coverage.ts';

	let { session, onaction }: FeaturePageProps = $props();
	const store = $derived(session.assignments);
	const teams = $derived(store.assignmentItems);
	const coverage = $derived(teamCoverage(teams));
	let filter = $state<CoverageFilter>('All');
	const shown = $derived(
		teams.filter((team) => matchesCoverageFilter(team, filter)),
	);
	const tabs: FormTab[] = ['Questions', 'Assignments', 'Responses'];
	const percent = (part: number) =>
		coverage.total ? (part / coverage.total) * 100 : 0;
	const statusIcon = {
		submitted: { src: '/design-assets/0026c.svg', label: 'Submitted' },
		assigned: { src: '/design-assets/a82d2.svg', label: 'Assigned' },
		unassigned: {
			src: '/design-assets/team-unassigned.svg',
			label: 'Unassigned',
		},
	};
	const emptyCopy: Record<CoverageFilter, string> = {
		All: 'This form has no teams to scout yet.',
		Assigned: 'No teams are waiting on an assigned scouter.',
		Submitted: 'No teams have been scouted yet.',
		Unassigned: 'Every team has a scouter.',
	};
</script>

<section class="coverage-page">
	<header>
		<IconButton
			variant="tertiary"
			label="Back"
			onclick={() => onaction({ type: 'navigation.back' })}
		>
			{#snippet icon()}<img src="/design-assets/0ccbb.svg" alt="" />{/snippet}
		</IconButton>
		<h1>{store.formName ?? session.forms.formId}</h1>
		<IconButton
			variant="tertiary"
			label="Form settings"
			onclick={() =>
				onaction({ type: 'navigation.open', route: 'forms.settings' })}
		>
			{#snippet icon()}<img src="/design-assets/f1391.svg" alt="" />{/snippet}
		</IconButton>
	</header>

	<div
		class="form-tabs"
		use:tabFocus={{ key: 'form', active: 'Assignments', variant: 'tabs' }}
		data-motion-scope="form"
	>
		{#each tabs as tab}<button
				data-motion-tab={tab}
				aria-pressed={tab === 'Assignments'}
				onclick={() => onaction({ type: 'forms.tab', tab })}>{tab}</button
			>{/each}
	</div>

	<div class="coverage-body" data-layout-role="body">
		<button
			class="section-heading"
			aria-expanded={!session.collapsed['coverage.summary']}
			onclick={() => onaction({ type: 'ui.collapse', key: 'coverage.summary' })}
			>Coverage<img
				src="/design-assets/427e3.svg"
				alt=""
				class:closed={session.collapsed['coverage.summary']}
			/></button
		>
		<div
			class="coverage-card"
			use:collapse={!!session.collapsed['coverage.summary']}
			role="group"
			aria-label={`${coverage.submitted}/${coverage.total} teams scouted ${coverage.assigned}/${coverage.total} teams assigned`}
		>
			<div class="bars" aria-hidden="true">
				<span class="track"
					><span
						class="fill scouted"
						style:width={`${percent(coverage.submitted)}%`}
					></span></span
				>
				<span class="track"
					><span
						class="fill assigned"
						style:width={`${percent(coverage.assigned)}%`}
					></span></span
				>
			</div>
			<p>
				<span>{coverage.submitted}/{coverage.total} teams scouted</span>
				<span>{coverage.assigned}/{coverage.total} teams assigned</span>
			</p>
		</div>

		<button
			class="section-heading"
			aria-expanded={!session.collapsed['coverage.schedule']}
			onclick={() =>
				onaction({ type: 'ui.collapse', key: 'coverage.schedule' })}
			>Schedule<img
				src="/design-assets/427e3.svg"
				alt=""
				class:closed={session.collapsed['coverage.schedule']}
			/></button
		>
		<div
			class="schedule"
			use:collapse={!!session.collapsed['coverage.schedule']}
		>
			<div class="filters" role="group" aria-label="Filter teams">
				{#each coverageFilters as value}<button
						class="chip"
						aria-pressed={filter === value}
						onclick={() => (filter = value)}
						>{#if filter === value}<img
								src="/design-assets/e1d2e.svg"
								alt=""
							/>{/if}{value}</button
					>{/each}
			</div>
			{#if shown.length}
				<ul class="teams">
					{#each shown as team (team.id)}
						{@const status = coverageStatus(team)}
						{@const brand = team.branding}
						<li
							style:--team-tint={brand?.logo && brand.tint
								? teamGradientColor(brand.tint)
								: 'transparent'}
						>
							<button
								class="team"
								use:teamColor={Number(team.number)}
								onclick={() =>
									onaction({ type: 'lookup.team', team: Number(team.number) })}
							>
								<span
									class="logo"
									class:photo={!brand?.logo}
									style:background-color={brand?.logo
										? (brand.color ?? '#404040')
										: '#404040'}
									>{#if team.logo}<img src={team.logo} alt="" />{/if}</span
								>
								<span class="identity">
									<span class="number"
										>{team.number}<img
											src={statusIcon[status].src}
											alt={statusIcon[status].label}
										/></span
									>
									<span class="name">{team.name}</span>
								</span>
								<span class="assignee">{team.assignee}</span>
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="empty">{emptyCopy[filter]}</p>
			{/if}
		</div>
	</div>

	<footer>
		<Button
			variant="primary"
			disabled={!store.formId}
			onclick={() => onaction({ type: 'assignments.manage' })}
			>Manage assignments</Button
		>
	</footer>
</section>

<style>
	.coverage-page {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: #1f1f1f;
		color: #e6e6e6;
	}
	header {
		display: grid;
		grid-template-columns: 44px 1fr 44px;
		align-items: center;
		padding: 12px 4px 4px;
	}
	h1 {
		margin: 0;
		text-align: center;
		font-size: 17px;
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.form-tabs {
		display: flex;
		gap: 4px;
		margin: 4px 26px 8px;
	}
	.form-tabs button {
		flex: 1;
		background: transparent;
		color: #b7b7b7;
		padding: 8px 4px;
		border-radius: 8px;
		font:
			400 15px/20px Roboto,
			sans-serif;
	}
	.form-tabs button[aria-pressed='true'] {
		color: #e6e6e6;
		font-weight: 500;
	}
	.coverage-body {
		flex: 1;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 4px 26px 96px;
	}
	.section-heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		background: transparent;
		color: inherit;
		padding: 8px 10px;
		font:
			500 15px/20px Roboto,
			sans-serif;
	}
	.section-heading img {
		width: 20px;
		height: 20px;
		transition: transform 170ms ease;
	}
	.section-heading img.closed {
		transform: rotate(-90deg);
	}
	.coverage-card {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 15px 16px;
		background: #262626;
		border-radius: 12px;
		outline: 1px solid #424242;
		outline-offset: -1px;
	}
	.bars {
		flex: 1 1 auto;
		min-width: 80px;
		display: grid;
		gap: 15px;
		padding-block: 7px;
	}
	.track {
		display: block;
		height: 4px;
		border-radius: 999px;
		overflow: clip;
		background: rgba(255, 255, 255, 0.12);
	}
	.fill {
		display: block;
		height: 100%;
		border-radius: 999px;
		transition: width 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.fill.scouted {
		background: #b59aff;
	}
	.fill.assigned {
		background: #9e9e9e;
	}
	.coverage-card p {
		margin: 0;
		flex-shrink: 0;
		white-space: nowrap;
		display: grid;
		gap: 2px;
		color: #b7b7b7;
		font-size: 13px;
		line-height: 18px;
	}
	.schedule {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.filters {
		display: flex;
		gap: 6px;
		overflow-x: auto;
		margin-inline: -26px;
		padding: 2px 26px;
		scrollbar-width: none;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
		min-height: 36px;
		padding: 0 10px;
		border-radius: 8px;
		background: #292929;
		outline: 1px solid #424242;
		outline-offset: -1px;
		color: #e6e6e6;
		font: inherit;
		font-size: 14px;
	}
	.chip[aria-pressed='true'] {
		background: #3a2f5c;
		outline-color: #615279;
		color: #d9ccff;
	}
	.chip img {
		width: 16px;
		height: 16px;
	}
	.teams {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 10px;
	}
	.teams li {
		border-radius: 7px;
		outline: 1px solid #404040;
		outline-offset: -1px;
		background:
			linear-gradient(90deg, var(--team-tint) 0%, transparent 100%), #292929;
	}
	.team {
		display: flex;
		align-items: stretch;
		gap: 7px;
		width: 100%;
		padding: 7px;
		background: transparent;
		color: inherit;
		text-align: start;
	}
	.logo {
		display: grid;
		place-items: center;
		width: 38px;
		min-height: 38px;
		border-radius: 4px;
		flex-shrink: 0;
		overflow: clip;
	}
	.logo img {
		width: 24px;
		height: 24px;
		object-fit: cover;
	}
	.logo.photo img {
		width: 100%;
		height: 100%;
	}
	.identity {
		flex: 1;
		min-width: 0;
		display: grid;
		align-content: center;
	}
	.number {
		display: flex;
		align-items: center;
		gap: 6px;
		font:
			500 16px/20px Heebo,
			sans-serif;
	}
	.number img {
		width: 14px;
		height: 14px;
	}
	.name {
		font-size: 11px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.assignee {
		align-self: center;
		font-size: 13px;
		white-space: nowrap;
	}
	.empty {
		margin: 12px 4px;
		color: #9e9e9e;
	}
	footer {
		position: absolute;
		inset: auto 0 0;
		padding: 12px 26px calc(12px + env(safe-area-inset-bottom));
		background: linear-gradient(transparent, #1f1f1f 30%);
	}
	footer :global(button) {
		width: 100%;
	}
</style>
