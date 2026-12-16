<script lang="ts">
	import {
		lookupData,
		publicTeamLogo,
	} from '#lib/features/team-lookup/public-results.ts';
	import { page } from '$app/state';
	import StrategyPanel from '#lib/features/strategy/StrategyPanel.svelte';
	import { nodes } from '#lib/design/behaviors.ts';
	import { getContext } from 'svelte';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	import { collapse } from '#lib/shared/motion/collapse.ts';
	import { viewBase } from '#lib/app/routing/routes.ts';
	import {
		DASHBOARD_SESSION,
		type DashboardSession,
	} from '#lib/app/session.svelte.ts';
	import {
		Button,
		TextField,
		TextArea,
		Checkbox,
		Radio,
		Switch,
		Slider,
		Dialog,
		Sheet,
		Select,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import SuccessToast from '#lib/shared/feedback/SuccessToast.svelte';
	import SubmissionNotice from '#lib/shared/forms/SubmissionNotice.svelte';
	import ApiKeysTable from '#lib/features/api-keys/ApiKeysTable.svelte';
	import TeamAssignments from '#lib/features/assignments/TeamAssignments.svelte';
	import ScouterPicker from '#lib/features/assignments/ScouterPicker.svelte';
	import HomeTeamSearch from '#lib/features/home/HomeTeamSearch.svelte';
	import SearchBar from '#lib/shared/components/SearchBar.svelte';
	import SwipeOption from '#lib/features/questions/SwipeOption.svelte';
	import FilterPills from '#lib/features/scouting/FilterPills.svelte';
	import NodeView from '#lib/design/DesignNode.svelte';
	import type { DesignNode } from '#lib/design/model.ts';
	import {
		questionSubtitle,
		questionIcons,
		type QuestionType,
	} from '#lib/features/questions/model.ts';
	import { textOf } from '#lib/design/model.ts';
	import { buttonLabel } from '#lib/design/presentation.ts';
	import {
		anchoredStyle,
		bodyFilter,
		type ScreenLayout,
	} from '#lib/design/layout.ts';
	let {
		node,
		activate,
		editable = true,
		choices,
		choose,
		radioSelected,
		heightDelta = 0,
		layout = {},
		reference = false,
		root = true,
		extraFilter,
		viewTree,
	}: {
		node: DesignNode | string;
		activate: (node: DesignNode) => boolean;
		editable?: boolean;
		choices: Record<string, string>;
		choose: (group: string, value: string) => void;
		radioSelected?: boolean;
		heightDelta?: number;
		layout?: ScreenLayout;
		reference?: boolean;
		root?: boolean;
		extraFilter?: string;
		viewTree?: DesignNode;
	} = $props();
	const runtime = getContext<DashboardSession>(DASHBOARD_SESSION);
	let dialogOpen = $state(true);
	const picklists = runtime.picklists;
	const viewContext = $derived(
		viewTree ?? (root && typeof node !== 'string' ? node : undefined),
	);
	const reviewTabActive = $derived(
		typeof node === 'string'
			? undefined
			: node.reviewTab === 'strategy'
				? runtime.strategy.tab
				: node.reviewTab === 'prediction'
					? runtime.scouting.matchPrediction
					: undefined,
	);
	function reviewText(current: DesignNode): string | undefined {
		switch (current.reviewText) {
			case 'api-key-token':
				return runtime.apikeys.createdKey || undefined;
			case 'contact-length':
				return `${runtime.values['contact.message']?.length ?? 0} / 280`;
			case 'picklist-title':
				return picklists.picklist?.name;
			case 'picklist-team-number':
				return String(picklists.picklistTeam);
			case 'picklist-team-name':
				return lookupData.teams.find(
					(team) => team.number === picklists.picklistTeam,
				)?.name;
			case 'picklist-team-rank': {
				const standing = lookupData.sources.find(
					(source) =>
						source.eventUrl && source.teamStandings?.[picklists.picklistTeam],
				)?.teamStandings?.[picklists.picklistTeam];
				return standing ? '#' + standing.rank : '—';
			}
			case 'picklist-team-record':
				return (
					lookupData.sources.find(
						(source) =>
							source.eventUrl && source.teamStandings?.[picklists.picklistTeam],
					)?.teamStandings?.[picklists.picklistTeam].record ?? '—'
				);
			case 'picklist-team-title':
				return `${picklists.picklist?.name ?? 'Picklist'} - ${picklists.picklistTeam}`;
			case 'picklist-submit':
				return picklists.editingPicklist ? 'Save changes' : 'Create Picklist';
			case 'match-title': {
				const match = page.url.searchParams.get('match');
				return match
					? textOf(current).replace(/QM\d+/, `QM${match}`)
					: undefined;
			}
			default: {
				if (
					current.reviewText?.startsWith('picklist-score:') &&
					picklists.picklist?.scores
				) {
					const score =
						picklists.picklist.scores[Number(current.reviewText.split(':')[1])];
					return score === undefined ? '—' : String(score);
				}
				if (current.reviewText?.startsWith('picklist-rank:')) {
					const rank = picklists.picklist?.teams.indexOf(
						Number(current.reviewText.split(':')[1]),
					);
					if (rank !== undefined && rank >= 0) return String(rank + 1);
				}
			}
		}
	}
	function picklistRow(
		template: DesignNode,
		item: (typeof picklists.picklists)[number],
	) {
		const row = structuredClone(template);
		const [name, byline] = nodes(row).filter((part) => part.tag === 'p');
		name.children = [item.name];
		byline.children = [item.byline];
		row.action = { type: 'picklists.open', id: item.id };
		row.actionLabel = item.name;
		row.searchable = false;
		return row;
	}
	let activeDrag: number | undefined;
	let suppressDragClick = false;
	function startDrag(event: PointerEvent) {
		if (
			typeof node === 'string' ||
			!node.reviewPicklistTeam ||
			runtime.currentRoute !== 'picklists.unlocked'
		)
			return;
		if (!(
			event.target instanceof Element &&
			event.target.closest('[data-design-name="lucide/grip-vertical"]')
		))
			return;
		activeDrag = event.pointerId;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}
	function endDrag(event: PointerEvent) {
		if (
			activeDrag !== event.pointerId ||
			typeof node === 'string' ||
			!node.reviewPicklistTeam
		)
			return;
		activeDrag = undefined;
		suppressDragClick = true;
		setTimeout(() => (suppressDragClick = false), 0);
		const target = document
			.elementFromPoint(event.clientX, event.clientY)
			?.closest('[data-review-team]');
		const team = Number(target?.getAttribute('data-review-team'));
		if (team && team !== node.reviewPicklistTeam)
			picklists.moveTeam(node.reviewPicklistTeam, team);
	}

	function apiText(node: DesignNode) {
		return !reference && node.searchScope === 'api-keys'
			? textOf(node).replace(
					/\b\d+(?= keys\b)/g,
					String(
						/Deleted/.test(textOf(node))
							? runtime.apikeys.apiLastAffected
							: runtime.count('api-keys') || runtime.apikeys.apiLastAffected,
					),
				)
			: textOf(node);
	}
	function isHidden(node: DesignNode) {
		if (reference) return false;
		if (
			node.reviewRoles &&
			!node.reviewRoles.includes(
				runtime.scouting.filters['lookup.roles'] ?? 'Scoring',
			)
		)
			return true;
		if (
			node.action?.type === 'forms.open' &&
			node.action.name &&
			runtime.forms.deleted[node.action.name]
		)
			return true;
		if (node.questionOptionalFor && runtime.required(node.questionOptionalFor))
			return true;
		if (
			node.optionHintKey &&
			!(runtime.questions.optionHints[node.optionHintKey] ?? textOf(node))
		)
			return true;
		if (node.promotionUser && runtime.members.promoted[node.promotionUser])
			return true;
		if (node.searchTrigger && runtime.searchOpen[node.searchScope ?? ''])
			return true;
		if (
			(node.hideForResponses && runtime.forms.formTab === 'Responses') ||
			(node.responseSummary && runtime.forms.formTab !== 'Responses')
		)
			return true;
		if (node.swipeKey && runtime.questions.deleted[node.swipeKey]) return true;
		if (
			node.matchLevel &&
			runtime.scouting.matchLevels.length &&
			!runtime.scouting.matchLevels.includes(node.matchLevel)
		)
			return true;
		if (node.filterItem) {
			const value = runtime.scouting.filters[node.filterItem.group] ?? 'All';
			const status = node.filterItem.status;
			if (
				![
					'All',
					'Assigned',
					'Submitted',
					'Unassigned',
					'Missing Submission',
				].includes(value) &&
				value !== status
			)
				return true;
			if (
				(value === 'Assigned' && status === 'Unassigned') ||
				(value === 'Submitted' && status !== 'Submitted') ||
				(value === 'Unassigned' && status !== 'Unassigned') ||
				(value === 'Missing Submission' && status === 'Submitted')
			)
				return true;
		}
		return !!(
			node.searchable &&
			runtime.values[`search:${node.searchScope}`] &&
			!textOf(node)
				.toLowerCase()
				.includes(runtime.values[`search:${node.searchScope}`].toLowerCase())
		);
	}
	const hidden = $derived(typeof node !== 'string' && isHidden(node));
	const anchor = $derived(
		typeof node === 'string'
			? undefined
			: node.dialogSurface ||
				  (node.inlineFlex && layout[node.id ?? '']?.kind === 'flow')
				? undefined
				: layout[node.id ?? ''],
	);
	const style = $derived(
		typeof node === 'string'
			? ''
			: anchoredStyle(
					node.style,
					anchor,
					heightDelta,
					reference,
					root,
					extraFilter,
				) +
					(hidden ? ';display:none' : '') +
					(typeof node !== 'string' &&
					/^Save (changes|assignments)$/.test(node.label ?? '') &&
					(runtime.questions.typeDirty ||
						runtime.questions.formDirty ||
						runtime.assignments.dirty)
						? ';opacity:1'
						: ''),
	);
	const interactiveNames =
		/^(Tab|Chip|SelectableCard|ListItem|TableRow|MenuItem|SheetAction|ComboOption|NavItem|TabBarItem|Avatar|Checkbox|Radio|Segment|Toggle|Destination)$/;
	const motionActive = $derived(
		typeof node === 'string' || !node.motionScope
			? ''
			: node.motionScope === 'navbar'
				? runtime.currentTab
				: node.motionScope === 'form'
					? (runtime.forms.formTab ?? 'Questions')
					: node.motionScope === 'question'
						? runtime.currentRoute === 'questions.type'
							? 'Type'
							: 'Options'
						: viewBase(runtime.currentRoute),
	);
	let selected = $state(false);
	function click(event: MouseEvent | KeyboardEvent, current: DesignNode) {
		if (suppressDragClick) {
			event.stopPropagation();
			return;
		}
		if (current.name === 'DialogBackdrop') {
			activate({ ...current, label: 'Cancel' });
			event.stopPropagation();
			return;
		}
		if (current.disabled) return;
		if (current.choiceGroup && current.id) {
			choose(current.choiceGroup, current.choiceValue ?? current.id);
			event.stopPropagation();
		} else if (activate(current)) event.stopPropagation();
		else if (
			['Checkbox', 'Radio', 'SelectableCard', 'Chip'].includes(current.name)
		) {
			selected = !selected;
			event.stopPropagation();
		}
	}
</script>

{#snippet renderNodes(items: (DesignNode | string)[])}
	{#each items as child}<NodeView
			node={child}
			viewTree={viewContext}
			{activate}
			{editable}
			{choices}
			{choose}
			{heightDelta}
			{layout}
			{reference}
			root={false}
			extraFilter={!reference &&
			anchor?.kind === 'body' &&
			typeof node !== 'string'
				? bodyFilter(node.style)
				: undefined}
			radioSelected={typeof node !== 'string' &&
			node.choiceGroup &&
			choices[node.choiceGroup]
				? choices[node.choiceGroup] === (node.choiceValue ?? node.id)
				: typeof node !== 'string' && node.typeValue
					? runtime.questions.questionType === node.typeValue
					: radioSelected}
		/>{/each}
{/snippet}

{#if typeof node === 'string'}{node}
{:else if !reference && node.reviewText && node.tag === 'p'}<p
		{style}
		data-figma-node={node.id}
	>
		{reviewText(node) ?? textOf(node)}
	</p>
{:else if !reference && node.reviewSheet}
	{@const options = node.children.find(
		(part): part is DesignNode =>
			typeof part !== 'string' && part.name === 'Options',
	)}
	<Sheet
		bind:open={dialogOpen}
		title={picklists.picklist?.name ?? 'Picklist settings'}
		onclose={() => {
			if (!dialogOpen)
				activate({
					tag: 'div',
					name: 'Back',
					backAction: true,
					style: '',
					children: [],
				});
		}}
	>
		{#if options}{@render renderNodes(options.children)}{/if}
	</Sheet>
{:else if !reference && node.reviewLookupSource}
	<Select
		label="Data source"
		items={[
			{ value: 'lovat', label: 'Lovat Match Scouting' },
			{ value: 'custom', label: 'DCMP Pit Scouting' },
		]}
		bind:value={
			() =>
				typeof node === 'string' ? null : (node.reviewLookupSource ?? null),
			(value) => {
				if (typeof node !== 'string' && value !== node.reviewLookupSource)
					activate({
						tag: 'div',
						name: 'Data source',
						style: '',
						children: [],
						action: {
							type: 'navigation.open',
							route:
								value === 'custom'
									? 'lookup.form-multiple'
									: 'lookup.data-metrics',
						},
					});
			}
		}
	/>
{:else if !reference && node.reviewMatchEmpty}
	{@const term = (
		runtime.values[`search:${runtime.scope(runtime.currentRoute)}`] ?? ''
	).trim()}
	{@const levels = runtime.scouting.matchLevels}
	{#if (term || (levels.length && !levels.includes('Quals'))) && !nodes(viewContext ?? { tag: 'div', name: '', style: '', children: [] }).some((part) => part.name.startsWith('Qualification ') && !isHidden(part))}
		<div class="review-empty-state">
			<h2>
				{term ? `No matches with ${term}` : 'No matches with these filters'}
			</h2>
			<p>Try searching for another team or refining your filters</p>
		</div>
	{/if}
{:else if !reference && node.reviewStrategy}
	<StrategyPanel strategy={runtime.strategy} />
{:else if !reference && node.reviewWeight}
	<div class="review-weight" {style} data-figma-node={node.id}>
		<Slider
			label={node.reviewWeight}
			min={0}
			max={6}
			value={picklists.weights[node.reviewWeight] ?? 3}
			formatValue={(value) => `${value}x`}
			onchange={(event) => {
				if (typeof node !== 'string' && node.reviewWeight)
					picklists.weights[node.reviewWeight] = Number(
						event.currentTarget.value,
					);
			}}
			style="width:100%"
		/>
	</div>
{:else if !reference && node.reviewPicklistList}
	{@const template = node.children.find(
		(item): item is DesignNode =>
			typeof item !== 'string' && item.name === 'ListItem',
	)}
	<div {style} data-figma-node={node.id}>
		{#if template}
			{#each picklists.picklists.filter((item) => item.name
					.toLowerCase()
					.includes((runtime.values['search:picklists'] ?? '')
							.trim()
							.toLowerCase())) as item (item.id)}
				<NodeView
					node={picklistRow(template, item)}
					{activate}
					{choices}
					{choose}
					root={false}
				/>
			{:else}<p class="review-no-results">
					{picklists.picklists.length
						? 'No matching picklists'
						: 'You don’t have any picklists'}
				</p>{/each}
		{/if}
	</div>
{:else if !reference && node.reviewContact && node.multiline}
	<div {style} data-figma-node={node.id}>
		<TextArea
			class="review-message"
			label="Message"
			placeholder="Enter your message"
			rows={3}
			maxlength={280}
			error={runtime.submission.errors['contact.message']}
			bind:value={runtime.values['contact.message']}
			oninput={() => runtime.submission.reset()}
		/>
	</div>
{:else if node.profileCopy}<p {style}>
		{node.profileCopy.replaceAll('Collin C', runtime.members.activeMember)}
	</p>
{:else if node.profileRole}<p {style}>
		{runtime.members.promoted[runtime.members.activeMember]
			? 'Scouting Lead'
			: 'Analyst'}
	</p>
{:else if node.memberRole && node.memberName && runtime.members.promoted[node.memberName]}<p
		{style}
	>
		Scouting Lead
	</p>
{:else if node.name === 'Toast' && !reference}
	<SuccessToast message={apiText(node)} />
{:else if node.name === 'DialogBackdrop' && !reference}
	<!-- The library dialog owns its backdrop. -->
{:else if node.dialogSurface && !reference}
	{@const preview = runtime.currentRoute.startsWith('questions.preview.')}
	{@const heading = node.children[0]}
	{@const hasHeading = typeof heading !== 'string' && heading?.tag === 'p'}
	{@const actionRow = node.children.find(
		(child) => typeof child !== 'string' && child.name === 'Actions',
	)}
	<Dialog
		bind:open={dialogOpen}
		title={runtime.currentRoute === 'forms.delete-confirm'
			? `Delete ${runtime.forms.settings.name}?`
			: hasHeading
				? textOf(heading).replaceAll('Collin C', runtime.members.activeMember)
				: preview
					? 'Preview question'
					: 'Details'}
		onclose={() => {
			if (!dialogOpen)
				activate({
					tag: 'div',
					name: 'Cancel',
					label: 'Cancel',
					style: '',
					children: [],
				});
		}}
	>
		{#snippet children()}
			<div class="dashboard-dialog-content">
				{@render renderNodes(
					node.children.filter(
						(child, i) => child !== actionRow && !(hasHeading && i === 0),
					),
				)}
				<SubmissionNotice
					submission={runtime.submission}
					onretry={() => runtime.retrySubmission?.()}
				/>
			</div>
		{/snippet}
		{#snippet actions()}
			{#if actionRow && typeof actionRow !== 'string'}{@render renderNodes(
					actionRow.children,
				)}{/if}
		{/snippet}
	</Dialog>
{:else if node.savedQuestions && !reference}
	<div class="saved-question-list" {style}>
		{#each runtime.questions.savedQuestions as question (question.id)}<button
				class="saved-question-card"
				onclick={() =>
					activate({
						tag: 'div',
						name: 'SavedQuestion',
						style: '',
						children: [],
						draftQuestionId: question.id,
					})}
				>{#if question.kind}<img
						src={questionIcons[question.kind as QuestionType]}
						alt=""
					/>{/if}<span
					><strong>{question.title}</strong><small
						>{questionSubtitle(question.kind, question.required)}</small
					></span
				></button
			>{/each}
	</div>
{:else if node.name === 'Text' && node.questionHeadingFor && !reference}
	<div {style} class="design-question-heading">
		{@render renderNodes(node.children)}
		{#if runtime.values[`hint:${node.questionHeadingFor}`]}<p
				class="design-question-hint"
			>
				{runtime.values[`hint:${node.questionHeadingFor}`]}
			</p>{/if}
		<p class="design-question-optional">
			{questionSubtitle(
				node.questionHeadingFor,
				runtime.required(node.questionHeadingFor),
			)}
		</p>
	</div>
{:else if node.apiTable && !reference}
	<div {style}>
		<ApiKeysTable
			records={runtime.apikeys.apiRecords ?? []}
			selected={runtime.apikeys.apiSelected}
			query={runtime.values['search:api-keys'] ?? ''}
			onselect={(id, checked) => runtime.apikeys.selectKey(id, checked)}
			onall={(checked) => runtime.apikeys.selectAllKeys(checked)}
		/>
	</div>
{:else if node.navIcon && !reference}
	<span
		style={style +
			`;background-color:${runtime.currentTab === node.navIcon ? '#b59aff' : '#b7b7b7'};mask-image:url('${node.src}');mask-size:100% 100%;mask-repeat:no-repeat`}
		aria-hidden="true"
	></span>
{:else if node.typeIcon && !reference}
	<span
		data-icon={node.typeIcon}
		style={style + ';display:block;width:24px;height:24px'}
		><span
			class="design-type-icon"
			style={`background-color:${radioSelected ? '#b59aff' : '#e6e6e6'};mask-image:url('${typeof node.children[0] !== 'string' ? node.children[0]?.src : ''}')`}
		></span></span
	>
{:else if node.name === 'Slider' && !reference}
	<div class="design-preview-slider">
		<Slider
			label="Rating"
			min={1}
			max={10}
			value={5}
			formatValue={(value) => String(value)}
			style="width:100%"
		/>
	</div>
{:else if node.name === 'Drop zone' && !reference}
	<label class="design-photo-drop" {style}
		><input
			type="file"
			accept="image/jpeg,image/png"
			multiple
			onchange={(event) => {
				if (typeof node !== 'string')
					runtime.values[`photos:${node.id}`] = Array.from(
						event.currentTarget.files ?? [],
					)
						.map((file) => file.name)
						.join(', ');
			}}
		/>{@render renderNodes(node.children)}{runtime.values[
			`photos:${node.id}`
		] ?? ''}</label
	>
{:else if node.teamAssignments && !reference}
	<div {style}>
		<TeamAssignments
			teams={runtime.assignments.assignmentItems}
			people={runtime.assignments.selectedScouters}
			onmove={(id, assignee) => runtime.assignments.moveTeam(id, assignee)}
			onadd={(name) => {
				if (!runtime.assignments.selectedScouters.includes(name))
					runtime.assignments.selectedScouters = [
						...runtime.assignments.selectedScouters,
						name,
					];
			}}
		/>
	</div>
{:else if node.scouterSelect && !reference}
	<ScouterPicker
		selected={runtime.assignments.selectedScouters}
		onchange={(selected) => (runtime.assignments.selectedScouters = selected)}
	/>
{:else if node.homeSearchRows && runtime.searchOpen[node.searchScope ?? ''] && !reference}
	{@const scope = node.searchScope ?? ''}
	<div
		style={style + ';overflow:visible'}
		data-layout-role="header"
		data-design-name="TopBar"
	>
		<HomeTeamSearch
			rows={node.homeSearchRows}
			onclose={() => (runtime.searchOpen[scope] = false)}
			onselect={(row) => activate(row.node)}
		>
			{#snippet rowContent(row)}
				<NodeView
					node={{ ...row.node, passive: true, searchable: false }}
					{activate}
					{choices}
					{choose}
					root={false}
				/>
			{/snippet}
		</HomeTeamSearch>
	</div>
{:else if node.searchBar && runtime.searchOpen[node.searchScope ?? ''] && !reference}
	<div {style} data-layout-role="header" data-design-name="TopBar">
		<SearchBar
			placeholder={node.searchPlaceholder ?? 'Search'}
			bind:value={runtime.values[`search:${node.searchScope}`]}
			onclose={() => {
				if (typeof node !== 'string') {
					runtime.searchOpen[node.searchScope ?? ''] = false;
					runtime.values[`search:${node.searchScope}`] = '';
				}
			}}
		/>
	</div>
{:else if node.profileBar && !reference}
	<div
		class="design-profile-bar"
		data-design-name="TopBar"
		data-layout-role="header"
		data-figma-node={node.id}
		style={style +
			';display:flex;flex-direction:row;align-items:center;justify-content:space-between;padding:0 4px'}
	>
		<Button
			variant="tertiary"
			class="design-profile-action"
			aria-label="Back"
			onclick={() => activate({ ...(node as DesignNode), backAction: true })}
			><img src="/design-assets/0ccbb.svg" alt="" /></Button
		>
		{#if node.profileEdit}<Button
				variant="tertiary"
				class="design-profile-action"
				aria-label="Edit profile"
				onclick={() => activate((node as DesignNode).profileEdit!)}
				><img src={node.profileEditIcon} alt="" /></Button
			>{:else}<span style="width:44px"></span>{/if}
	</div>
{:else if node.swipeKey && hidden}
	<!-- A deleted option releases its row space. -->
{:else if node.swipeKey && !reference}
	<div {style} data-swipe-option={node.swipeKey}>
		<SwipeOption
			label={runtime.questions.optionLabels[node.swipeKey] ??
				node.swipeLabel ??
				'Option'}
			ondelete={() => {
				if (typeof node !== 'string' && node.swipeKey) {
					runtime.questions.deleted[node.swipeKey] = true;
					runtime.questions.formDirty = true;
				}
			}}>{@render renderNodes(node.children)}</SwipeOption
		>
	</div>
{:else if node.filterSelect && !reference}
	<FilterPills
		selected={runtime.scouting.matchLevels}
		onchange={(values) => (runtime.scouting.matchLevels = values)}
	/>
{:else if node.choice && !reference}
	<div
		{style}
		class="design-choice-row"
		class:preview-option-row={!!node.previewOption}
		class:compact={!textOf(node)}
		data-choice-kind={node.choice.kind}
		onclick={(event) => event.stopPropagation()}
		onkeydown={(event) => event.stopPropagation()}
		role="presentation"
		data-design-name={node.name}
		data-figma-node={node.id}
	>
		{#if node.choice.kind === 'checkbox'}
			<Checkbox
				label={node.previewOption
					? (runtime.questions.optionLabels[node.previewOption.key] ??
						node.previewOption.label)
					: node.choice.label}
				checked={runtime.checked(node.choice)}
				onchange={(event) =>
					runtime.setChecked(
						(node as DesignNode).choice!,
						(event.currentTarget as HTMLInputElement).checked,
					)}
			/>
		{:else if node.choice.kind === 'radio'}
			<Radio
				label={node.previewOption
					? (runtime.questions.optionLabels[node.previewOption.key] ??
						node.previewOption.label)
					: node.choice.label}
				value={node.choice.key}
				name={node.choice.group}
				group={runtime.groups[node.choice.group] ?? null}
				onchange={() => {
					if (typeof node !== 'string' && node.choice)
						runtime.groups[node.choice.group] = node.choice.key;
				}}
			/>
		{:else}
			<Switch
				label={node.previewOption
					? (runtime.questions.optionLabels[node.previewOption.key] ??
						node.previewOption.label)
					: node.choice.label}
				checked={runtime.checked(node.choice)}
				onchange={(event) =>
					runtime.setChecked(
						(node as DesignNode).choice!,
						(event.currentTarget as HTMLInputElement).checked,
					)}
			/>
		{/if}
		{#if node.previewOption && (runtime.questions.optionHints[node.previewOption.key] ?? node.previewOption.hint)}<p
				class="preview-option-hint"
			>
				{runtime.questions.optionHints[node.previewOption.key] ??
					node.previewOption.hint}
			</p>{/if}
	</div>
{:else if node.tag === 'img'}
	<img
		src={!reference && node.reviewText === 'picklist-team-logo'
			? publicTeamLogo(picklists.picklistTeam)
			: radioSelected === undefined ||
				  !node.src?.match(/(4a61c|a8497|83187|0343f)\.svg$/)
				? node.src
				: radioSelected
					? '/design-assets/83187.svg'
					: '/design-assets/4a61c.svg'}
		alt=""
		{style}
		data-figma-node={node.id}
		data-layout-role={anchor?.kind}
	/>
{:else if node.control === 'button'}
	<Button
		class={node.leftAction
			? 'design-button design-left-action'
			: 'design-button'}
		variant={node.variant}
		{style}
		aria-label={reviewText(node) ?? (buttonLabel(node, runtime) || 'Add')}
		disabled={runtime.submission.status === 'pending' ||
			node.disabled ||
			(node.label === 'Assign' &&
				!runtime.assignments.selectedScouters.length) ||
			(node.typeSave && !runtime.questions.typeDirty) ||
			(/^Promote \d+ Analysts?$/.test(node.label ?? '') &&
				runtime.count(node.searchScope ?? '') === 0)}
		data-figma-node={node.id}
		data-layout-role={anchor?.kind}
		onclick={(event) => {
			if (activate(node as DesignNode)) event.stopPropagation();
		}}
	>
		{#if !reference && node.reviewText}{reviewText(
				node,
			)}{:else if !reference && buttonLabel(node, runtime) !== node.label}{buttonLabel(
				node,
				runtime,
			)}{:else}{@render renderNodes(node.children)}{/if}
	</Button>
{:else if node.control === 'input' && node.multiline && editable}
	<div
		class="design-textarea-host"
		class:description={node.label === 'Description'}
	>
		<TextArea
			label={node.label ?? 'Notes'}
			value={node.inputKey ? runtime.values[node.inputKey] : node.value}
			placeholder={node.placeholder ?? 'Hint'}
			rows={4}
			style="width:100%"
			oninput={(event) => {
				if (typeof node !== 'string' && node.inputKey)
					runtime.values[node.inputKey] = event.currentTarget.value;
			}}
		/>
	</div>
{:else if !reference && node.control === 'input' && (node.reviewContact || node.inputKey === 'search:picklists' || node.inputKey === 'picklists.name')}
	<div {style} data-figma-node={node.id}>
		{#if node.inputKey === 'search:picklists'}{@render renderNodes(
				node.children.filter(
					(part) => typeof part !== 'string' && part.name === 'Icon slot',
				),
			)}{/if}
		<TextField
			class="design-field-input"
			label={node.label ?? 'Value'}
			placeholder={node.placeholder ?? node.label}
			error={runtime.submission.errors[node.inputKey ?? '']}
			bind:value={runtime.values[node.inputKey ?? '']}
			oninput={() => runtime.submission.reset()}
		/>
	</div>
{:else if node.control === 'input' && editable}
	<TextField
		class="design-field-input"
		label={node.label ?? 'Value'}
		style={reference
			? style
			: 'flex:1 1 0%;min-width:0;width:100%;position:relative'}
		data-figma-node={node.id}
		data-layout-role={anchor?.kind}
		type={node.inputType || 'text'}
		aria-label={node.label}
		error={node.inputKey ? runtime.submission.errors[node.inputKey] : undefined}
		placeholder={node.placeholder ?? node.label}
		value={node.inputKey ? runtime.values[node.inputKey] : node.value}
		oninput={(event) => {
			if (typeof node !== 'string' && node.inputKey) {
				runtime.values[node.inputKey] = (
					event.currentTarget as HTMLInputElement
				).value;
				runtime.submission.reset();
				if (node.inputKey.startsWith('field:'))
					runtime.questions.formDirty = true;
			}
		}}
	/>
{:else}
	{@const active =
		!node.disabled &&
		!node.passive &&
		(node.name === 'DialogBackdrop' ||
			!!node.actionLabel ||
			node.action?.type === 'lookup.team' ||
			!!node.formTabValue ||
			!!node.collapseKey ||
			!!node.filter ||
			!!node.step ||
			!!node.backAction ||
			interactiveNames.test(node.name) ||
			/^lucide\//.test(node.name) ||
			node.name === 'Icon' ||
			node.name === 'Action' ||
			node.name.startsWith('Qualification ') ||
			['Lovat', 'Teams', 'Matches'].includes(textOf(node)))}
	<svelte:element
		this={node.tag}
		use:tabFocus={!reference && node.motionGroup
			? {
					key: node.motionScope!,
					active: motionActive,
					variant: node.motionGroup,
				}
			: undefined}
		use:collapse={!reference && node.collapseGroup
			? !!runtime.collapsed[node.collapseGroup]
			: undefined}
		data-motion-tab={!reference ? node.motionValue : undefined}
		data-review-team={node.reviewPicklistTeam}
		onpointerdown={node.reviewPicklistTeam ? startDrag : undefined}
		onpointerup={node.reviewPicklistTeam ? endDrag : undefined}
		onpointercancel={node.reviewPicklistTeam
			? () => (activeDrag = undefined)
			: undefined}
		data-dialog-surface={(!reference && node.dialogSurface) || undefined}
		data-type-card={(!reference && node.typeValue) || undefined}
		aria-current={node.navLabel && runtime.currentTab === node.navLabel
			? 'page'
			: undefined}
		inert={node.inert || undefined}
		aria-disabled={runtime.submission.status === 'pending' ||
			node.disabled ||
			undefined}
		style={style +
			(node.reviewPicklistTeam && !reference
				? `;order:${picklists.picklist?.teams.indexOf(node.reviewPicklistTeam) ?? 0}`
				: '') +
			(reviewTabActive
				? `;background:${reviewTabActive === textOf(node) ? '#424242' : 'transparent'}`
				: '') +
			(node.navLabel
				? `;color:${runtime.currentTab === node.navLabel ? '#b59aff' : '#b7b7b7'}`
				: '') +
			(node.formTabValue
				? `;background:${runtime.forms.formTab === node.formTabValue ? '#3c3c3c' : 'transparent'}`
				: '') +
			(node.typeValue
				? runtime.questions.questionType === node.typeValue
					? ';background-image:none;background-color:#34323c;outline:1px solid #b59aff;outline-offset:-1px'
					: ';background-image:none;background-color:#262626;outline:1px solid #424242;outline-offset:-1px'
				: '') +
			(node.choiceGroup && choices[node.choiceGroup]
				? choices[node.choiceGroup] === (node.choiceValue ?? node.id)
					? ';background-image:none;background-color:#34323c;outline:1px solid #b59aff;outline-offset:-1px'
					: ';background-image:none;background-color:#262626;outline:1px solid #424242;outline-offset:-1px'
				: '')}
		data-figma-node={node.id}
		data-layout-role={anchor?.kind}
		data-design-name={node.name}
		data-filter-active={node.filter
			? (runtime.scouting.filters[node.filter.group] ?? 'All') ===
				node.filter.value
			: undefined}
		data-collapse-open={node.collapseKey
			? !runtime.collapsed[node.collapseKey]
			: undefined}
		data-stepper={node.stepperKey}
		data-toast={node.name === 'Toast' || undefined}
		data-mock-selected={selected || undefined}
		aria-expanded={node.collapseKey
			? !runtime.collapsed[node.collapseKey]
			: undefined}
		aria-pressed={reviewTabActive
			? reviewTabActive === textOf(node)
			: node.motionValue && !node.navLabel
				? node.motionValue === motionActive
				: node.filter
					? (runtime.scouting.filters[node.filter.group] ?? 'All') ===
						node.filter.value
					: undefined}
		aria-modal={node.dialogSurface || undefined}
		role={node.dialogSurface
			? 'dialog'
			: node.typeValue
				? 'radio'
				: node.choiceGroup
					? 'radio'
					: active
						? 'button'
						: undefined}
		tabindex={active ? 0 : undefined}
		aria-checked={node.typeValue
			? runtime.questions.questionType === node.typeValue
			: node.choiceGroup
				? (choices[node.choiceGroup] ?? node.choiceDefault) ===
					(node.choiceValue ?? node.id)
				: undefined}
		aria-label={node.dialogSurface
			? apiText(node)
			: active
				? node.actionLabel ||
					(node.backAction ? 'Back' : textOf(node)) ||
					node.name.replace('lucide/', '')
				: undefined}
		onclick={active
			? (event: MouseEvent) => click(event, node as DesignNode)
			: undefined}
		oncontextmenu={node.name === 'SelectableCard'
			? (event: MouseEvent) => {
					if (node.name === 'SelectableCard' && node.questionCard) {
						event.preventDefault();
						activate({
							...node,
							action: undefined,
							name: 'Question selection',
						} as DesignNode);
					}
				}
			: undefined}
		onkeydown={active
			? (event: KeyboardEvent) => {
					if (
						event.altKey &&
						['ArrowUp', 'ArrowDown'].includes(event.key) &&
						typeof node !== 'string' &&
						node.reviewPicklistTeam &&
						picklists.picklist?.unlocked
					) {
						event.preventDefault();
						const index = picklists.picklist.teams.indexOf(
							node.reviewPicklistTeam,
						);
						const target =
							picklists.picklist.teams[
								index + (event.key === 'ArrowUp' ? -1 : 1)
							];
						if (target) picklists.moveTeam(node.reviewPicklistTeam, target);
					} else if (event.key === 'Enter' || event.key === ' ') {
						event.preventDefault();
						click(event, node as DesignNode);
					}
				}
			: undefined}
	>
		{#if !reference && node.searchScope === 'api-keys' && node.children.length === 1 && typeof node.children[0] === 'string' && /\b\d+ keys\b/.test(node.children[0])}{apiText(
				node,
			)}{:else if node.optionHintKey}{runtime.questions.optionHints[
				node.optionHintKey
			] ?? textOf(node)}{:else if node.optionTextKey}{runtime.questions
				.optionLabels[node.optionTextKey] ??
				textOf(node)}{:else if node.numberKey}{runtime.questions.numbers[
				node.numberKey
			]}{:else if node.summaryScope && runtime.settings.summaries[node.summaryScope]}{runtime
				.settings.summaries[node.summaryScope]}{:else}{@render renderNodes(
				node.children,
			)}{/if}
	</svelte:element>
{/if}
