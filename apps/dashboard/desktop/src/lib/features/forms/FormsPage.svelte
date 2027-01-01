<script lang="ts">
	import { formResponseInEvent } from '@lovat/forms';
	import FormAttachment from '#lib/features/team-lookup/FormAttachment.svelte';
	import { answerPhotos } from '#lib/features/team-lookup/answerPhotos.ts';
	import PostMatchQuestions from './PostMatchQuestions.svelte';
	import FormDesktopFrame from './desktop/FormDesktopFrame.svelte';
	import FormDesktopSplit from './desktop/FormDesktopSplit.svelte';
	import FormDesktopFacts from './desktop/FormDesktopFacts.svelte';
	import DesktopFormsLibrary from './desktop/DesktopFormsLibrary.svelte';
	import DesktopFormResponses from './desktop/DesktopFormResponses.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { page } from '$app/state';
	import {
		Button,
		Dialog,
		TextField,
		NumberField,
		TextArea,
		SearchField,
		Radio,
		Switch,
		Checkbox,
		Select,
		IconButton,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { getScouts } from '#lib/api/endpoints.ts';
	import { untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import {
		formTargets,
		validateShifts,
		copy,
		type FormShift,
		type FormDefinition,
		type FormResponse,
		type FormQuestion,
	} from '#lib/features/forms/domain.ts';
	import PreviewDialog from '#lib/features/questions/PreviewDialog.svelte';
	import FormPreviewContent from './FormPreviewContent.svelte';
	import SavedQuestionPreview from '#lib/features/questions/SavedQuestionPreview.svelte';
	import { questionIcons } from '#lib/features/questions/model.ts';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	import DesktopTeamAssignments from '#lib/features/assignments/desktop/DesktopTeamAssignments.svelte';
	import DesktopShiftSchedule from '#lib/features/assignments/desktop/DesktopShiftSchedule.svelte';
	import TeamAssignments from '#lib/features/assignments/TeamAssignments.svelte';
	import FormMatchAssignments from './FormMatchAssignments.svelte';
	import {
		loadDraft,
		saveDraft,
		downloadText,
	} from '#lib/shared/workspace/storage.ts';
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const store = $derived(session.forms),
		form = $derived(store.current),
		admin = $derived(session.user?.role === 'admin');
	let coverageOpen = $state(true),
		scheduleOpen = $state(true),
		coverageFilter = $state('All');
	let holdTimer: ReturnType<typeof setTimeout>;
	let ignoreQuestionClick = false;
	let query = $state(''),
		error = $state(''),
		notice = $state(''),
		selected = $state<string[]>([]),
		confirmDelete = $state(false),
		photo = $state<string>(),
		previewQuestion = $state<FormQuestion>(),
		previewForm = $state(false),
		confirmQuestions = $state(false),
		assignmentDraft = $state<Record<string, string[]>>({}),
		shiftDraft = $state<FormShift[]>([]),
		shift = $state<FormShift>(),
		availableScouters = $state<{ id: string; name: string }[]>([]),
		limit = $state(6),
		name = $state(''),
		description = $state(''),
		accept = $state(false);
	const people = $derived(
		(form?.target === 'team'
			? availableScouters.filter((person) =>
					(form.eligibleScouterIds ?? []).includes(person.id),
				)
			: availableScouters
		).map((person) => person.name),
	);
	const isLibrary = $derived(
		['forms.list', 'forms.empty', 'forms.search'].includes(route),
	);
	const isTemplates = $derived(route === 'forms.templates');
	const isPreview = $derived(route === 'forms.template');
	const isResponse = $derived(route === 'forms.response.detail');
	let managingShifts = $state(false);
	const manageShifts = $derived(
		managingShifts ||
			(desktop && route.startsWith('assignments.') && route.includes('shift')),
	);
	const targetLabel = $derived(
		formTargets.find((target) => target.value === form?.target)?.label ?? '—',
	);
	let scheduleError = $state('');
	let scheduleRetry = $state(0);
	const needsSchedule = $derived(
		route.startsWith('forms.responses') ||
			route === 'forms.response.detail' ||
			route === 'forms.assignments.match' ||
			route === 'forms.assignments.alliance' ||
			manageShifts,
	);
	const hasSchedule = $derived(
		!!session.event && session.schedule?.eventId === session.event.id,
	);
	const loadingSchedule = $derived(
		needsSchedule && !!session.event && !hasSchedule && !scheduleError,
	);
	function displayResponseDate(value: string) {
		return new Date(value).toLocaleString(undefined, {
			month: 'numeric',
			day: 'numeric',
			year: '2-digit',
			hour: 'numeric',
			minute: '2-digit',
		});
	}
	function responseTitle(response: {
		team: number | null;
		alliance: 'red' | 'blue' | null;
		match: string | null;
	}) {
		if (!response.alliance) return response.team ?? '';
		const match = session.schedule?.matches.find(
			(entry) => entry.key === response.match || entry.label === response.match,
		);
		const teams = match?.[response.alliance] ?? [];
		const color = response.alliance === 'red' ? 'Red' : 'Blue';
		return teams.length ? color + ' (' + teams.join(',') + ')' : color;
	}
	$effect(() => {
		scheduleRetry;
		const eventId = session.event?.id;
		if (!needsSchedule || !eventId || hasSchedule) return;
		let current = true;
		untrack(() => {
			scheduleError = '';
			void session.loadSchedule().catch((cause) => {
				if (current)
					scheduleError =
						cause instanceof Error ? cause.message : 'Schedule unavailable.';
			});
		});
		return () => {
			current = false;
		};
	});

	const activeTab = $derived(
		route.includes('responses') || isResponse
			? 'Responses'
			: route.includes('assignments') || route.startsWith('assignments.')
				? 'Assignments'
				: 'Questions',
	);
	const responses = $derived(
		(form?.responses ?? [])
			.filter((item) =>
				`${item.team ?? item.alliance ?? ''} ${item.match ?? ''} ${item.scouter}`
					.toLowerCase()
					.includes(query.toLowerCase()),
			)
			.slice()
			.sort(
				(a, b) =>
					b.receivedAt.localeCompare(a.receivedAt) || a.id.localeCompare(b.id),
			),
	);
	const response = $derived(
		form?.responses.find((item) => item.id === store.responseId),
	);
	const rows = $derived(
		store.definitions.filter((item) =>
			`${item.name} ${item.owner}`.toLowerCase().includes(query.toLowerCase()),
		),
	);
	const templates = $derived(
		store.templates.filter(
			(item) =>
				item.name.toLowerCase().includes(query.toLowerCase()) &&
				(!store.draft.target || item.target === store.draft.target),
		),
	);
	const back = () => onaction({ type: 'navigation.back' });
	function open(
		target: Parameters<typeof onaction>[0] & { type: 'navigation.open' },
	) {
		query = '';
		error = '';
		onaction({
			...target,
			params: {
				...(form &&
				![
					'forms.list',
					'forms.create',
					'forms.templates',
					'forms.template',
				].includes(target.route)
					? { form: form.id }
					: {}),
				...target.params,
			},
		});
	}
	function createForm() {
		run(() => {
			if (store.draft.source === 'template' && !store.draft.templateId) {
				open({ type: 'navigation.open', route: 'forms.templates' });
				return;
			}
			const created = store.createDefinition(
				session.user?.name ?? 'Me',
				session.data.kind === 'api',
			);
			choose(created.id);
		});
	}
	function createQuestion(form: FormDefinition) {
		session.questions.savedQuestions = copy(form.questions);
		onaction({ type: 'questions.create' });
	}
	function openResponse(id: string) {
		store.responseId = id;
		open({ type: 'navigation.open', route: 'forms.response.detail' });
	}
	function desktopResponseLabel(response: FormResponse) {
		const team = session.roster?.find(
			(entry) => entry.number === response.team,
		);
		const target = team
			? team.number + ' · ' + team.name
			: String(responseTitle(response));
		return response.match ? target + ' · ' + response.match : target;
	}
	const desktopTitle = $derived(
		isLibrary
			? 'Forms'
			: route === 'forms.create'
				? 'Create form'
				: isTemplates
					? 'Find a template'
					: isPreview
						? (store.template?.name ?? 'Template')
						: isResponse
							? 'Response detail'
							: route === 'forms.settings'
								? 'Form settings'
								: activeTab === 'Responses'
									? form?.target
										? form.target[0]!.toUpperCase() +
											form.target.slice(1) +
											' responses'
										: 'Responses'
									: activeTab === 'Assignments'
										? manageShifts
											? 'Manage shifts'
											: form?.target
												? form.target[0]!.toUpperCase() +
													form.target.slice(1) +
													' assignments'
												: 'Assignments'
										: (form?.name ?? 'Form unavailable') + ' · Questions',
	);
	function run(fn: () => void) {
		error = '';
		notice = '';
		try {
			fn();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save.';
		}
	}
	function choose(id: string) {
		store.openDefinition(id);
		session.questions.savedQuestions = copy(store.current?.questions ?? []);
		open({ type: 'navigation.open', route: 'forms.questions' });
	}
	function tab(value: 'Questions' | 'Assignments' | 'Responses') {
		store.formTab = value;
		open({
			type: 'navigation.open',
			route:
				value === 'Questions'
					? 'forms.questions'
					: value === 'Responses'
						? `forms.responses.${store.formKind}`
						: `forms.assignments.${store.formKind}`,
			replace: true,
		});
	}
	$effect(() => {
		const id = (page.shallow?.url ?? page.url).searchParams.get('form');
		if (id)
			untrack(() => {
				store.openDefinition(id);
				store.formId = id;
			});
	});
	$effect(() => {
		const id = form?.id;
		untrack(() => {
			if (id && form) {
				name = form.name;
				description = form.description;
				accept = form.acceptResponses;
				assignmentDraft = loadDraft(
					store.partition,
					`form:${id}:assignments`,
					copy(form.assignments),
				);
				shiftDraft = loadDraft(
					store.partition,
					`form:${id}:shifts`,
					copy(form.shifts),
				);
				selected = [];
			}
		});
	});
	$effect(() => {
		const kind = session.data.kind;
		untrack(() => {
			void (kind === 'mock' ? session.data.listScouters() : getScouts())
				.then((rows) => (availableScouters = rows))
				.catch(() => (error = 'Could not load available scouters.'));
		});
	});
	$effect(() => {
		const id = form?.id;
		const assignments = assignmentDraft;
		const shifts = shiftDraft;
		if (id && admin)
			untrack(() => {
				saveDraft(store.partition, `form:${id}:assignments`, assignments);
				saveDraft(store.partition, `form:${id}:shifts`, shifts);
			});
	});
	function newShift() {
		const last = Math.max(
			0,
			...shiftDraft
				.filter((item) => item.level === 'qualification')
				.map((item) => item.end),
		);
		shift = {
			id: crypto.randomUUID(),
			name: '',
			level: 'qualification',
			start: last + 1,
			end: last + 12,
			slots: {},
		};
	}
	function saveQuestions() {
		run(() => {
			store.commitQuestions(
				(form?.questions ?? []).filter((q) => !selected.includes(q.id)),
			);
			selected = [];
			confirmQuestions = false;
		});
	}
	const assignmentTeams = $derived(
		(session.roster ?? []).map((team) => ({
			id: `team:${team.number}`,
			number: String(team.number),
			name: team.name,
			logo: team.branding.logo,
			assignee: assignmentDraft[String(team.number)]?.[0] ?? 'Unassigned',
			submitted: form?.responses.some(
				(response) => response.team === team.number && !response.voided,
			),
		})),
	);
	function moveTeam(id: string, person: string) {
		const number = id.replace('team:', '');
		assignmentDraft = {
			...assignmentDraft,
			[number]: person === 'Unassigned' ? [] : [person],
		};
	}
	function addEligible(name: string) {
		const person = availableScouters.find((entry) => entry.name === name);
		if (person && form)
			store.setEligibleScouters([
				...(form.eligibleScouterIds ?? []),
				person.id,
			]);
	}
	function saveDesktopAssignments() {
		run(() => {
			if (form?.target === 'team' && !manageShifts)
				store.saveAssignments(assignmentDraft);
			else {
				store.saveShifts(shiftDraft);
				managingShifts = false;
				if (route.startsWith('assignments.') && form)
					open({
						type: 'navigation.open',
						route: ('forms.assignments.' + form.target) as
							| 'forms.assignments.team'
							| 'forms.assignments.match'
							| 'forms.assignments.alliance',
					});
			}
			notice = 'Assignments saved';
		});
	}
	function shiftStations(alliance: boolean) {
		if (alliance) return desktop ? ['blue', 'red'] : ['red', 'blue'];
		return desktop
			? ['B1', 'R1', 'B2', 'R2', 'B3', 'R3']
			: ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'];
	}
	function duplicateShift(item: FormShift) {
		const duplicate = copy(item);
		const last = Math.max(
			...shiftDraft
				.filter((shift) => shift.level === item.level)
				.map((shift) => shift.end),
			item.end,
		);
		duplicate.id = crypto.randomUUID();
		duplicate.start = last + 1;
		duplicate.end = last + 1 + item.end - item.start;
		shift = duplicate;
	}
	function autoAssign() {
		run(() => {
			if (!people.length) throw new Error('Choose eligible scouters first.');
			const draft = copy(assignmentDraft);
			for (const team of assignmentTeams) {
				if (draft[team.number]?.length) continue;
				const eligible = people
					.map((name) => ({
						name,
						count: Object.values(draft).filter((list) => list.includes(name))
							.length,
					}))
					.filter((p) => p.count < limit)
					.sort((a, b) => a.count - b.count || a.name.localeCompare(b.name));
				if (eligible.length) draft[team.number] = [eligible[0].name];
			}
			assignmentDraft = draft;
			notice = `${assignmentTeams.filter((team) => !draft[team.number]?.length).length} teams remain unassigned. Save to apply.`;
		});
	}
	function formatAnswer(answer: unknown, question?: FormQuestion) {
		return Array.isArray(answer)
			? answer.length
				? answer
						.map(
							(value) =>
								question?.options.find((option) => option.id === value)
									?.label ?? value,
						)
						.join(', ')
				: 'No selections'
			: answer === null || answer === undefined
				? 'Not answered'
				: (question?.options.find((option) => option.id === answer)?.label ??
					String(answer));
	}
</script>

{#snippet formTabs()}
	<div
		class="form-tabs"
		use:tabFocus={{ key: 'form-native', active: activeTab, variant: 'tabs' }}
	>
		{#each ['Questions', 'Assignments', 'Responses'] as title}<button
				data-motion-tab={title}
				aria-pressed={activeTab === title}
				onclick={() => tab(title as 'Questions' | 'Assignments' | 'Responses')}
				>{title}</button
			>{/each}
	</div>
{/snippet}

{#snippet questionCards(form: FormDefinition)}
	{#each form.questions as question}<div class="question-card">
			{#if admin && selected.length}<Checkbox
					label={`Select ${question.title}`}
					checked={selected.includes(question.id)}
					onchange={(e) =>
						(selected = (e.currentTarget as HTMLInputElement).checked
							? [...selected, question.id]
							: selected.filter((id) => id !== question.id))}
				/>{/if}<button
				class="question-link"
				title="Hold or press Shift+Space to select this question"
				oncontextmenu={(event) => {
					if (admin) {
						event.preventDefault();
						selected = [question.id];
					}
				}}
				onpointerdown={() => {
					if (admin)
						holdTimer = setTimeout(() => {
							selected = [question.id];
							ignoreQuestionClick = true;
						}, 500);
				}}
				onpointerup={() => clearTimeout(holdTimer)}
				onpointercancel={() => clearTimeout(holdTimer)}
				onkeydown={(event) => {
					if (admin && event.shiftKey && event.code === 'Space') {
						event.preventDefault();
						selected = [question.id];
					}
				}}
				onclick={() => {
					if (ignoreQuestionClick) {
						ignoreQuestionClick = false;
						return;
					}
					if (selected.length) {
						selected = selected.includes(question.id)
							? selected.filter((id) => id !== question.id)
							: [...selected, question.id];
						return;
					}
					if (!admin) {
						previewQuestion = question;
						return;
					}
					session.questions.savedQuestions = copy(form.questions);
					onaction({ type: 'questions.edit', id: question.id });
				}}
				><img
					src={questionIcons[question.kind || 'Single select']}
					alt=""
					width="24"
					height="24"
				/><span
					><strong>{question.title}</strong><small
						>{question.kind}{desktop
							? ''
							: question.required
								? ' · Required'
								: ' · Optional'}</small
					></span
				>{#if desktop}<small
						class="question-status"
						class:required={question.required}
					>
						{question.required ? 'Required' : 'Optional'}<img
							src="/design-assets/111c6.svg"
							width="12"
							height="12"
							alt=""
						/>
					</small>{/if}</button
			>
		</div>{/each}
	{#if !form.questions.length}<EmptyState
			title="No questions yet"
			body={admin
				? 'Add a question to start this form.'
				: 'This form has no questions yet.'}
		/>{/if}{#if selected.length}<Button
			variant="danger"
			onclick={() => (confirmQuestions = true)}
			>Delete {selected.length} questions</Button
		>{/if}
{/snippet}

{#snippet responseCards(response: FormResponse)}
	{#each response.questions as question}{@const answer =
			response.answers[question.id]}
		<div
			class="response-card"
			class:missing={answer === null || answer === undefined}
		>
			<div class="response-heading">
				<img
					src={questionIcons[question.kind || 'Single select']}
					width="24"
					height="24"
					alt=""
				/><strong>{question.title}</strong
				>{#if question.kind === 'Rating' || question.kind === 'Single select'}<span
						>{formatAnswer(answer, question)}{question.kind === 'Rating'
							? `/${question.maximum}`
							: ''}</span
					>{/if}
			</div>
			{#if question.kind === 'Short Answer Text'}<p data-copyable>
					{formatAnswer(answer, question)}
				</p>{:else if question.kind === 'Multiple Select'}<div
					class="response-chips"
				>
					{#each Array.isArray(answer) ? answer : [] as item}<span
							>{question.options.find((option) => option.id === item)?.label ??
								item}</span
						>{/each}
				</div>{:else if question.kind === 'Photo'}{#each answerPhotos(answer ?? null) as url}<FormAttachment
						src={url}
						alt="Response attachment"
						onopen={(data) => (photo = data)}
					/>{/each}{/if}
		</div>{/each}
{/snippet}

{#snippet mobileActions()}{#if isLibrary && admin}<IconButton
			variant="tertiary"
			label="Create form"
			onclick={() => open({ type: 'navigation.open', route: 'forms.create' })}
			>{#snippet icon()}<img
					src="/design-assets/6a11d.svg"
					width="20"
					height="20"
					alt=""
				/>{/snippet}</IconButton
		>{:else if route === 'forms.settings' && form && admin}<IconButton
			variant="tertiary"
			label="Duplicate form"
			onclick={() =>
				run(() => {
					store.duplicate();
					notice =
						'Copied definition only. Responses and assignments were not copied.';
				})}
			>{#snippet icon()}<img
					src="/design-assets/27a90.svg"
					width="24"
					height="24"
					alt=""
				/>{/snippet}</IconButton
		>{:else if form && !route.startsWith('forms.create') && !isTemplates && !isPreview}
		{#if !isLibrary && activeTab === 'Questions'}
			<IconButton
				variant="tertiary"
				label="Preview form"
				title="Preview form"
				onclick={() => (previewForm = true)}
			>
				{#snippet icon()}<img
						src="/design-assets/87068.svg"
						width="20"
						height="20"
						alt=""
					/>{/snippet}
			</IconButton>
		{/if}
		<IconButton
			variant="tertiary"
			label="Form settings"
			onclick={() => open({ type: 'navigation.open', route: 'forms.settings' })}
			>{#snippet icon()}<span
					class="material-symbols-outlined"
					aria-hidden="true">settings</span
				>{/snippet}</IconButton
		>{/if}{/snippet}
{#snippet formFooter()}{#if route === 'forms.assignments.team' && admin}<Button
			onclick={() =>
				open({ type: 'navigation.open', route: 'assignments.teams' })}
			>Manage assignments</Button
		>
	{:else if admin && (route === 'forms.assignments.match' || route === 'forms.assignments.alliance') && !manageShifts}<Button
			onclick={() => (managingShifts = true)}>Manage assignments</Button
		>{:else if route === 'forms.settings' && form && admin}<Button
			variant="secondary"
			onclick={() =>
				downloadText(`${form.name}.json`, JSON.stringify(form, null, 2))}
			>Export form data</Button
		><Button
			variant="secondary"
			disabled={session.data.kind !== 'mock'}
			onclick={() =>
				run(() => {
					store.publishTemplate();
					notice = 'Template published in this demo workspace';
				})}
			><img
				src="/design-assets/6fef1.svg"
				width="24"
				height="24"
				alt=""
			/>Publish form as a template</Button
		><Button variant="danger" onclick={() => (confirmDelete = true)}
			><img
				src="/design-assets/534ef.svg"
				width="24"
				height="24"
				alt=""
			/>Delete form</Button
		>{:else if form && activeTab === 'Questions' && route !== 'forms.settings' && !isLibrary && !isTemplates && !isPreview && route !== 'forms.create' && admin}<Button
			onclick={() => {
				session.questions.savedQuestions = copy(form.questions);
				onaction({ type: 'questions.create' });
			}}>Add new question</Button
		>{:else if route === 'forms.create' && admin}<Button
			onclick={() =>
				run(() => {
					if (store.draft.source === 'template' && !store.draft.templateId) {
						open({ type: 'navigation.open', route: 'forms.templates' });
						return;
					}
					const created = store.createDefinition(
						session.user?.name ?? 'Me',
						session.data.kind === 'api',
					);
					choose(created.id);
				})}>Create form</Button
		>{:else if isPreview && admin}<Button
			onclick={() => {
				if (store.template) {
					store.draft.templateId = store.template.id;
					store.draft.target = store.template.target;
					store.draft.name ||= store.template.name;
					open({ type: 'navigation.open', route: 'forms.create' });
				}
			}}>Use template</Button
		>{/if}{/snippet}
{#snippet formContents()}
	{#if error}<p role="alert" class="notice danger">
			{error}
		</p>{/if}{#if notice}<p role="status" class="notice">
			{notice}
		</p>{/if}{#if store.storageNotice}<p role="alert" class="notice">
			{store.storageNotice}
		</p>
		{#if admin && store.storageNotice !== 'Saving…'}<Button
				variant="secondary"
				onclick={() => store.retrySync()}>Retry saving</Button
			>{/if}{/if}
	{#if desktop && isLibrary}
		<PostMatchQuestions {admin} />
		<DesktopFormsLibrary forms={rows} bind:query onopen={choose} />
	{:else if desktop && route === 'forms.create' && admin}
		<FormDesktopSplit title="Form details" sideTitle="Template preview">
			<div class="desktop-fields">
				<TextField
					label="Form name"
					placeholder="Form name"
					bind:value={store.draft.name}
				/>
				<Select
					label="Target"
					items={formTargets.map(({ value, label }) => ({ value, label }))}
					bind:value={
						() => store.draft.target,
						(value) => {
							if (value !== 'team' && value !== 'match' && value !== 'alliance')
								return;
							store.draft.target = value;
							if (
								store.templates.find(
									(entry) => entry.id === store.draft.templateId,
								)?.target !== value
							) {
								store.draft.templateId = null;
								store.draft.source = 'own';
							}
						}
					}
				/>
				<TextArea
					label="Description"
					placeholder="Enter a description"
					rows={3}
					characterLimit={280}
					bind:value={
						() => store.draft.description ?? '',
						(value) => (store.draft.description = value)
					}
				/>
			</div>
			<div class="desktop-submit">
				<Button onclick={createForm}>Create form</Button>
			</div>
			{#snippet side()}
				{@const template = store.templates.find(
					(entry) => entry.id === store.draft.templateId,
				)}
				<FormDesktopFacts
					facts={[
						{ label: 'Selected', value: template?.name ?? 'None' },
						{ label: 'Questions', value: template?.questions.length ?? 0 },
						{
							label: 'Assignments',
							value:
								formTargets.find(
									(target) => target.value === store.draft.target,
								)?.label ?? '—',
						},
					]}
				/>
				<Button
					variant="secondary"
					onclick={() => {
						store.draft.source = 'template';
						open({ type: 'navigation.open', route: 'forms.templates' });
					}}>Find template</Button
				>
				{#if template || store.draft.source === 'template'}
					<Button
						variant="tertiary"
						onclick={() => {
							store.draft.source = 'own';
							store.draft.templateId = null;
						}}>Start from scratch</Button
					>
				{/if}
			{/snippet}
		</FormDesktopSplit>
	{:else if desktop && form && isResponse && response}
		{@render formTabs()}
		<FormDesktopSplit title="Submitted answers" sideTitle="Response context">
			<div class="desktop-answer-rows">{@render responseCards(response)}</div>
			{#snippet side()}
				<FormDesktopFacts
					facts={[
						{ label: 'Form', value: form.name },
						{ label: 'Target', value: targetLabel },
						{ label: 'Selected', value: desktopResponseLabel(response) },
						{ label: 'Scouter', value: response.scouter },
						{
							label: 'Received',
							value: displayResponseDate(response.receivedAt),
						},
					]}
				/>
			{/snippet}
		</FormDesktopSplit>
	{:else if desktop && form && activeTab === 'Responses' && route.startsWith('forms.responses')}
		{@render formTabs()}
		<DesktopFormResponses
			formName={form.name}
			target={targetLabel}
			{responses}
			describe={desktopResponseLabel}
			bind:query
			onopen={openResponse}
		/>
	{:else if desktop && form && route === 'forms.settings'}
		<FormDesktopSplit title="Form settings" sideTitle="Form summary">
			<div class="desktop-fields">
				<TextField label="Name" bind:value={name} disabled={!admin} />
				<TextArea
					label="Description"
					bind:value={description}
					characterLimit={280}
					rows={3}
					disabled={!admin}
				/>
				<TextField label="Target" value={targetLabel} disabled />
				<Switch
					label="Accept responses"
					bind:checked={accept}
					disabled={!admin}
				/>
			</div>
			{#if admin}
				<div class="desktop-submit">
					<Button
						onclick={() =>
							run(() => {
								store.updateSettings(name, description, accept);
								notice = 'Settings saved';
							})}>Save settings</Button
					>
				</div>
			{/if}
			{#snippet side()}
				<FormDesktopFacts
					facts={[
						{ label: 'Form', value: form.name },
						{ label: 'Questions', value: form.questions.length },
						{
							label: 'Responses',
							value: form.responses.filter((r) => !r.voided).length,
						},
					]}
				/>
			{/snippet}
		</FormDesktopSplit>
	{:else if desktop && form && activeTab === 'Assignments' && manageShifts}
		{@render formTabs()}
		<DesktopShiftSchedule
			shifts={shiftDraft}
			scouters={people}
			alliance={form.target === 'alliance'}
			editable={admin}
			onadd={newShift}
			onedit={(id) => {
				const item = shiftDraft.find((entry) => entry.id === id);
				if (item) shift = copy(item);
			}}
			onduplicate={(id) => {
				const item = shiftDraft.find((entry) => entry.id === id);
				if (item) duplicateShift(item);
			}}
			onremove={(id) => {
				shiftDraft = shiftDraft.filter((item) => item.id !== id);
			}}
		/>
	{:else if desktop && form?.target === 'team' && activeTab === 'Assignments'}
		{@render formTabs()}
		<DesktopTeamAssignments
			teams={assignmentTeams}
			scouters={people}
			editable={admin && route !== 'forms.assignments.team'}
			available={availableScouters.map((person) => person.name)}
			onmove={moveTeam}
			onadd={addEligible}
			onmanage={admin && route === 'forms.assignments.team'
				? () => open({ type: 'navigation.open', route: 'assignments.teams' })
				: undefined}
			onauto={admin && route !== 'forms.assignments.team'
				? autoAssign
				: undefined}
		/>
	{:else if desktop && form && route.startsWith('forms.questions')}
		{@render formTabs()}
		<FormDesktopSplit title="Questions" sideTitle="Form summary">
			{@render questionCards(form)}
			{#snippet side()}
				<FormDesktopFacts
					facts={[
						{ label: 'Target', value: targetLabel },
						{ label: 'Questions', value: form.questions.length },
						{
							label: 'Responses',
							value: form.responses.filter((r) => !r.voided).length,
						},
					]}
				/>
				<Button variant="secondary" onclick={() => (previewForm = true)}
					>Preview form</Button
				>
			{/snippet}
		</FormDesktopSplit>
	{:else if isLibrary}
		<PostMatchQuestions {admin} />
		<SearchField
			label="Search forms"
			placeholder="Search forms"
			bind:value={query}
		/>
		{#each rows as item}<button class="list-row" onclick={() => choose(item.id)}
				><span class="text"
					><strong>{item.name}</strong><small
						>Created by {item.owner} · {item.responses.filter((r) => !r.voided)
							.length} responses{item.local ? ' · On this device' : ''}</small
					></span
				><img
					src="/design-assets/111c6.svg"
					width="16"
					height="16"
					alt=""
				/></button
			>{/each}
		{#if !rows.length}<EmptyState
				title={query ? 'No matching forms' : 'No forms yet'}
				body={query
					? 'Try another name.'
					: admin
						? 'Create a form to organize your scouting.'
						: 'Forms shared with your team will appear here.'}
			/>{/if}
	{:else if route === 'forms.create'}
		{#if admin}<div class="fields">
				<TextField
					label="Name"
					placeholder="Name"
					bind:value={store.draft.name}
				/>
				<fieldset>
					<legend>Source</legend
					>{#each [{ value: 'own', label: 'Create your own', hint: 'Make your own form from scratch' }, { value: 'template', label: 'Find a template', hint: 'Search our collection of templates' }] as source}<label
							class="choice"
							class:chosen={store.draft.source === source.value}
							><Radio
								name="creation-source"
								label=""
								aria-label={source.label}
								value={source.value}
								group={store.draft.source}
								onchange={() => {
									store.draft.source = source.value as 'own' | 'template';
									if (source.value === 'own') store.draft.templateId = null;
								}}
							/><span
								><strong>{source.label}</strong><small>{source.hint}</small
								></span
							></label
						>{/each}
				</fieldset>
				<fieldset>
					<legend>Target</legend>{#each formTargets as target}<label
							class="choice"
							class:chosen={store.draft.target === target.value}
							><Radio
								name="form-target"
								label=""
								aria-label={target.label}
								value={target.value}
								group={store.draft.target}
								onchange={() => {
									if (
										store.draft.templateId &&
										store.templates.find((t) => t.id === store.draft.templateId)
											?.target !== target.value
									)
										store.draft.templateId = null;
									store.draft.target = target.value;
								}}
							/><span
								><strong>{target.label}</strong><small>{target.hint}</small
								></span
							></label
						>{/each}
				</fieldset>
				{#if store.draft.templateId}<p class="notice">
						Template selected: {store.templates.find(
							(t) => t.id === store.draft.templateId,
						)?.name}
					</p>{/if}
			</div>{:else}<EmptyState
				title="Read-only access"
				body="Only an Admin can create forms."
			/>{/if}
	{:else if isTemplates}
		<SearchField
			label="Search templates"
			placeholder="Search templates"
			bind:value={query}
		/>{#each templates as template}<button
				class="list-row"
				onclick={() => {
					store.templateId = template.id;
					open({ type: 'navigation.open', route: 'forms.template' });
				}}
				><span class="text"
					><strong>{template.name}</strong><small
						>{template.creator} · {formTargets.find(
							(t) => t.value === template.target,
						)?.label}</small
					></span
				><img
					src="/design-assets/111c6.svg"
					width="16"
					height="16"
					alt=""
				/></button
			>{/each}{#if !templates.length}<EmptyState
				title="No templates found"
				body="Try another target or create your own form."
			/>{/if}
	{:else if isPreview}
		{#if store.template}
			<FormPreviewContent questions={store.template.questions} />
		{/if}
	{:else if !form}<EmptyState
			title="Form unavailable"
			body="This form was removed or is not shared with your team."
		/>
	{:else if route === 'forms.settings'}
		<div class="form-settings-fields">
			<TextField
				label="Name"
				bind:value={name}
				disabled={!admin}
				onblur={() => {
					if (admin) run(() => store.updateSettings(name, description, accept));
				}}
			/>
			<TextArea
				label="Description"
				bind:value={description}
				characterLimit={280}
				rows={7}
				disabled={!admin}
				onblur={() => {
					if (admin) run(() => store.updateSettings(name, description, accept));
				}}
			/>
			<fieldset class="target-tabs" disabled>
				<legend>Target</legend
				>{#each ['team', 'match', 'alliance'] as target}<button
						class:chosen={form.target === target}
						disabled>{target[0].toUpperCase() + target.slice(1)}</button
					>{/each}
			</fieldset>
			<Switch
				label="Accept responses"
				bind:checked={accept}
				disabled={!admin}
				onchange={(event) => {
					accept = event.currentTarget.checked;
					run(() => store.updateSettings(name, description, accept));
				}}
			/>
			{#if form.local}<p class="notice">
					This draft is on this device. Publishing is not available yet.
				</p>{/if}
		</div>
	{:else if isResponse && response}
		{@render responseCards(response)}
	{:else}
		{@render formTabs()}
		{#if activeTab === 'Questions'}
			{@render questionCards(form)}
		{:else if activeTab === 'Responses'}
			<SearchField
				label="Search responses"
				placeholder="Search responses"
				bind:value={query}
			/>{#each responses as response}<button
					class="list-row"
					onclick={() => {
						store.responseId = response.id;
						open({ type: 'navigation.open', route: 'forms.response.detail' });
					}}
					><span class="text"
						><strong
							>{responseTitle(response)}
							{response.match ? `in ${response.match}` : ''}{response.voided
								? ' · Voided'
								: ''}</strong
						><small
							>{response.scouter} · Uploaded {displayResponseDate(
								response.receivedAt,
							)}</small
						></span
					><img
						src="/design-assets/111c6.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>{/each}{#if !responses.length}<EmptyState
					title="No responses"
					body="Received responses matching your filters appear here."
				/>{/if}
		{:else if form.target === 'team' && route === 'forms.assignments.team'}
			{@const submitted = new Set(
				form.responses
					.filter(
						(response) =>
							!response.voided &&
							formResponseInEvent(response, session.event?.id) &&
							response.match === null &&
							response.alliance === null,
					)
					.map((response) => response.team),
			)}
			{@const assigned = assignmentTeams.filter(
				(team) => team.assignee !== 'Unassigned',
			).length}
			<button
				class="coverage-section"
				aria-expanded={coverageOpen}
				onclick={() => (coverageOpen = !coverageOpen)}
				>Coverage<img
					src="/design-assets/427e3.svg"
					width="20"
					height="20"
					alt=""
				/></button
			>
			{#if coverageOpen}<div class="coverage-summary">
					<span class="coverage-tracks"
						><span
							><i
								style:width={`${assignmentTeams.length ? (submitted.size / assignmentTeams.length) * 100 : 0}%`}
							></i></span
						><span
							><i
								style:width={`${assignmentTeams.length ? (assigned / assignmentTeams.length) * 100 : 0}%`}
							></i></span
						></span
					><small
						>{submitted.size}/{assignmentTeams.length} teams scouted<br
						/>{assigned}/{assignmentTeams.length} teams assigned</small
					>
				</div>{/if}
			<button
				class="coverage-section"
				aria-expanded={scheduleOpen}
				onclick={() => (scheduleOpen = !scheduleOpen)}
				>Schedule<img
					src="/design-assets/427e3.svg"
					width="20"
					height="20"
					alt=""
				/></button
			>
			{#if scheduleOpen}<div class="coverage-filters">
					{#each ['All', 'Assigned', 'Submitted', 'Unassigned'] as filter}<button
							aria-pressed={coverageFilter === filter}
							onclick={() => (coverageFilter = filter)}
							>{#if coverageFilter === filter}<img
									src="/design-assets/e1d2e.svg"
									width="16"
									height="16"
									alt=""
								/>{/if}{filter}</button
						>{/each}
				</div>
				{#each assignmentTeams.filter((team) => coverageFilter === 'All' || (coverageFilter === 'Submitted' ? submitted.has(Number(team.number)) : coverageFilter === 'Assigned' ? team.assignee !== 'Unassigned' : team.assignee === 'Unassigned')) as team}{@const brand =
						session.roster?.find(
							(entry) => entry.number === Number(team.number),
						)?.branding}<button
						class="assignment-summary"
						onclick={() => {
							open({ type: 'navigation.open', route: 'assignments.teams' });
						}}
						>{#if brand?.logo}<img
								src={brand.logo}
								width="38"
								height="38"
								alt=""
							/>{/if}<span
							><strong
								>{team.number}
								<img
									src={submitted.has(Number(team.number))
										? '/design-assets/0026c.svg'
										: team.assignee !== 'Unassigned'
											? '/design-assets/a82d2.svg'
											: '/design-assets/team-unassigned.svg'}
									width="16"
									height="16"
									alt=""
								/></strong
							><small>{team.name}</small></span
						><small class="assignee">{team.assignee}</small></button
					>{/each}{/if}
		{:else if form.target === 'team'}
			<p class="notice">
				{assignmentTeams.filter((t) => t.assignee !== 'Unassigned').length} / {assignmentTeams.length}
				teams assigned · {form.responses.filter(
					(r) => !r.voided && formResponseInEvent(r, session.event?.id),
				).length} submitted
			</p>
			{#if admin}<NumberField
					label="Maximum teams per scouter"
					value={limit}
					oninput={(e) => (limit = Number(e.currentTarget.value))}
				/><Button variant="secondary" onclick={autoAssign}
					>Auto assignment</Button
				><TeamAssignments
					teams={assignmentTeams}
					{people}
					available={availableScouters.map((person) => person.name)}
					onmove={(id, person) => {
						const number = id.replace('team:', '');
						assignmentDraft = {
							...assignmentDraft,
							[number]: person === 'Unassigned' ? [] : [person],
						};
					}}
					onadd={(name) => {
						const person = availableScouters.find(
							(person) => person.name === name,
						);
						if (person && form)
							store.setEligibleScouters([
								...(form.eligibleScouterIds ?? []),
								person.id,
							]);
					}}
				/><Button
					onclick={() =>
						run(() => {
							store.saveAssignments(assignmentDraft);
							notice = 'Assignments saved';
						})}>Save assignments</Button
				>{:else}{#each assignmentTeams as team}<div class="list-row">
						<span class="text"
							><strong>{team.number} - {team.name}</strong><small
								>{team.assignee}</small
							></span
						>
					</div>{/each}{/if}
		{:else if !manageShifts}
			{#if scheduleError && session.event && !hasSchedule}
				<p role="alert">{scheduleError}</p>
				<Button variant="secondary" onclick={() => scheduleRetry++}
					>Retry</Button
				>
			{:else}
				<FormMatchAssignments
					{form}
					matches={hasSchedule ? (session.schedule?.matches ?? []) : []}
					loading={loadingSchedule}
					{desktop}
				/>
			{/if}
		{:else}
			{#each shiftDraft as item}<div class="card">
					<strong
						>{item.name ||
							`${item.level === 'qualification' ? 'Quals' : 'Eliminations'} ${item.start}–${item.end}`}</strong
					>
					<div class="shift-grid">
						{#each shiftStations(form.target === 'alliance') as station}<div>
								<strong>{station}</strong><small
									>{item.slots[station]?.join(', ') || 'Unassigned'}</small
								>
							</div>{/each}
					</div>
					{#if admin && manageShifts}<Button
							variant="tertiary"
							onclick={() => (shift = copy(item))}>Edit shift</Button
						><Button
							variant="tertiary"
							onclick={() => {
								const duplicate = copy(item);
								const last = Math.max(
									...shiftDraft
										.filter((s) => s.level === item.level)
										.map((s) => s.end),
								);
								duplicate.id = crypto.randomUUID();
								duplicate.start = last + 1;
								duplicate.end = last + 1 + item.end - item.start;
								shift = duplicate;
							}}>Duplicate</Button
						><Button
							variant="danger"
							onclick={() =>
								(shiftDraft = shiftDraft.filter((s) => s.id !== item.id))}
							>Delete shift</Button
						>{/if}
				</div>{/each}
			{#if !shiftDraft.length}<EmptyState
					title="No shifts yet"
				/>{/if}{#if admin && manageShifts}<Button
					variant="secondary"
					onclick={newShift}>Add shift</Button
				><Button
					onclick={() =>
						run(() => {
							store.saveShifts(shiftDraft);
							managingShifts = false;
							notice = 'Shifts saved';
						})}>Save assignments</Button
				>{/if}
		{/if}
	{/if}
{/snippet}

{#if desktop}
	<FormDesktopFrame
		title={desktopTitle}
		section={isLibrary
			? undefined
			: activeTab === 'Responses'
				? 'Form responses'
				: activeTab === 'Assignments'
					? 'Assignments'
					: 'Forms & questions'}
		subtitle={!isLibrary &&
		!route.startsWith('forms.questions') &&
		route !== 'forms.create'
			? form?.name
			: undefined}
		back={isLibrary ? undefined : back}
	>
		{#snippet actions()}
			{#if isLibrary}
				<Button
					variant="secondary"
					onclick={() =>
						open({ type: 'navigation.open', route: 'forms.templates' })}
					>Templates</Button
				>
				{#if admin}<Button
						onclick={() =>
							open({ type: 'navigation.open', route: 'forms.create' })}
						>Create form</Button
					>{/if}
			{:else if form && route.startsWith('forms.questions')}
				<IconButton
					variant="tertiary"
					label="Form settings"
					onclick={() =>
						open({ type: 'navigation.open', route: 'forms.settings' })}
				>
					{#snippet icon()}<span
							class="material-symbols-outlined"
							aria-hidden="true">settings</span
						>{/snippet}
				</IconButton>
				{#if admin}<Button onclick={() => createQuestion(form)}
						>Add question</Button
					>{/if}
			{:else if form && admin && activeTab === 'Assignments'}
				{#if manageShifts || (form.target === 'team' && route !== 'forms.assignments.team')}
					<Button onclick={saveDesktopAssignments}>Save assignments</Button>
				{:else if form.target !== 'team'}
					<Button variant="secondary" onclick={() => (managingShifts = true)}
						>Manage assignments</Button
					>
				{/if}
			{:else if route === 'forms.settings'}
				{@render mobileActions()}
			{/if}
		{/snippet}
		<div class="desktop-forms-content">
			{@render formContents()}
			{#if !isLibrary && !route.startsWith('forms.questions') && route !== 'forms.create' && activeTab !== 'Assignments'}
				<div class="desktop-footer">{@render formFooter()}</div>
			{/if}
		</div>
	</FormDesktopFrame>
{:else}
	<Page
		title={isLibrary
			? 'Forms'
			: route === 'forms.create'
				? 'Create a form'
				: isTemplates
					? 'Find a template'
					: isPreview
						? `${store.template?.name ?? 'Template'} - ${store.template?.creator ?? ''}`
						: isResponse
							? (form?.name ?? 'Response')
							: route === 'forms.settings'
								? (form?.name ?? 'Form Settings')
								: (form?.name ?? 'Form unavailable')}
		large={isLibrary}
		library={isLibrary}
		docked={isLibrary}
		contentInset={route === 'forms.create' ? 20 : 0}
		back={isLibrary ? undefined : back}
	>
		{#snippet actions()}{@render mobileActions()}{/snippet}
		{@render formContents()}
		{#snippet footer()}{@render formFooter()}{/snippet}
	</Page>
{/if}
<Dialog bind:open={confirmDelete} title="Delete form?"
	><p>This removes this form and its local responses. This cannot be undone.</p>
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (confirmDelete = false)}>Cancel</Button
		><Button
			variant="danger"
			onclick={() =>
				run(() => {
					store.remove();
					confirmDelete = false;
					open({ type: 'navigation.open', route: 'forms.list' });
				})}>Delete form</Button
		>{/snippet}</Dialog
>
<Dialog bind:open={confirmQuestions} title="Delete selected questions?"
	><p>
		Remove {selected.length} questions? Existing responses keep their original definition.
	</p>
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (confirmQuestions = false)}>Cancel</Button
		><Button variant="danger" onclick={saveQuestions}>Delete questions</Button
		>{/snippet}</Dialog
>
<Dialog open={!!shift} onclose={() => (shift = undefined)} title="Edit shift"
	>{#if shift}<div class="fields" class:desktop-shift-editor={desktop}>
			<TextField label="Shift name" bind:value={shift.name} /><NumberField
				label="Start match"
				value={shift.start}
				oninput={(e) => {
					if (shift) shift.start = Number(e.currentTarget.value);
				}}
			/><NumberField
				label="End match"
				value={shift.end}
				oninput={(e) => {
					if (shift) shift.end = Number(e.currentTarget.value);
				}}
			/><Select
				label="Competition level"
				items={[
					{ value: 'qualification', label: 'Qualifications' },
					{ value: 'elimination', label: 'Eliminations' },
				]}
				bind:value={
					() => shift?.level ?? null,
					(value) => {
						if (shift) shift.level = value as 'qualification' | 'elimination';
					}
				}
			/>{#each shiftStations(form?.target === 'alliance') as station}<fieldset>
					<legend>{station}</legend>{#each people as person}<Checkbox
							label={person}
							checked={shift.slots[station]?.includes(person) ?? false}
							onchange={(e) => {
								if (shift)
									shift.slots[station] = (e.currentTarget as HTMLInputElement)
										.checked
										? [...(shift.slots[station] ?? []), person]
										: (shift.slots[station] ?? []).filter((p) => p !== person);
							}}
						/>{/each}
				</fieldset>{/each}
		</div>{/if}{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (shift = undefined)}>Cancel</Button
		><Button
			onclick={() => {
				if (shift)
					run(() => {
						const next = [
							...shiftDraft.filter((item) => item.id !== shift!.id),
							copy(shift!),
						];
						const issue = validateShifts(next, form?.target ?? 'match');
						if (issue) throw new Error(issue);
						shiftDraft = next;
						shift = undefined;
						notice = 'Shift saved';
					});
			}}>Save shift</Button
		>{/snippet}</Dialog
>

<Dialog
	open={!!photo}
	onclose={() => (photo = undefined)}
	title="Response photo"
	>{#if photo}<img
			src={photo}
			data-photo
			alt="Public demo robot"
			style="display:block;width:100%;height:auto"
		/>{/if}{#snippet actions()}<Button onclick={() => (photo = undefined)}
			>Close photo</Button
		>{/snippet}</Dialog
>

{#if previewForm && form}
	<PreviewDialog title="Form preview" onclose={() => (previewForm = false)}>
		<FormPreviewContent
			name={form.name}
			description={form.description}
			questions={form.questions}
		/>
	</PreviewDialog>
{/if}

{#if previewQuestion}<SavedQuestionPreview
		question={previewQuestion}
		onclose={() => (previewQuestion = undefined)}
	/>{/if}

<style>
	.desktop-forms-content .form-tabs {
		gap: 4px;
		margin-bottom: 16px;
		width: max-content;
	}
	.desktop-forms-content .form-tabs button {
		flex: none;
		padding: 7px 14px;
	}
	.desktop-forms-content .question-card {
		margin-bottom: 8px;
	}
	.question-status {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 10px;
		white-space: nowrap;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.question-status.required {
		color: var(--mg-primary, #b59aff);
	}
	.desktop-fields {
		display: grid;
		gap: 14px;
		max-width: 490px;
	}
	.desktop-submit {
		display: flex;
		justify-content: flex-end;
		margin-top: 14px;
	}
	.desktop-footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 14px;
	}
	.desktop-answer-rows .response-card {
		margin: 0;
		padding: 12px 0;
		border: 0;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 0;
		background: transparent;
	}
	.desktop-answer-rows .response-card:last-child {
		border: 0;
	}
	.desktop-shift-editor {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
	}
	.desktop-shift-editor fieldset {
		min-width: 0;
	}
	.question-link img,
	.response-heading img {
		filter: brightness(0) invert(0.92);
	}
	.response-card {
		padding: 14px 16px;
		border: 1px solid #424242;
		border-radius: 12px;
		margin: 10px 0;
		background: #262626;
	}
	.response-card.missing {
		opacity: 0.5;
	}
	.response-heading {
		display: flex;
		gap: 12px;
		align-items: center;
		min-height: 24px;
	}
	.response-heading strong {
		flex: 1;
		font:
			500 15px/22px Roboto,
			sans-serif;
	}
	.response-heading > span {
		font:
			500 18px/26px Heebo,
			sans-serif;
	}
	.response-card p {
		margin: 8px 0 0 36px;
		color: #b8b8b8;
		font:
			400 14px/20px Roboto,
			sans-serif;
	}
	.response-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 8px;
	}
	.response-chips span {
		padding: 8px 12px;
		border: 1px solid #4a4a4a;
		border-radius: 7px;
		background: #333;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}

	.coverage-section {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		min-height: 45px;
		padding: 12px;
		margin: 6px 0;
		background: transparent;
		color: inherit;
		text-align: start;
		font:
			500 15px/22px Roboto,
			sans-serif;
	}
	.coverage-summary {
		display: flex;
		align-items: center;
		gap: 12px;
		border: 1px solid #424242;
		border-radius: 12px;
		padding: 14px;
		background: #262626;
	}
	.coverage-tracks {
		display: grid;
		gap: 15px;
		flex: 1;
	}
	.coverage-tracks > span {
		height: 4px;
		border-radius: 2px;
		background: #424242;
		overflow: hidden;
	}
	.coverage-tracks i {
		display: block;
		height: 100%;
		background: #b59aff;
		border-radius: 2px;
	}
	.coverage-tracks > span + span i {
		background: #b8b8b8;
	}
	.coverage-summary small {
		font:
			400 13px/18px Roboto,
			sans-serif;
		white-space: nowrap;
	}
	.coverage-filters {
		display: flex;
		gap: 8px;
		margin: 8px 4px 18px;
	}
	.coverage-filters button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		padding: 8px 12px;
		min-height: 36px;
		background: #333;
		border: 1px solid #424242;
		border-radius: 8px;
		color: inherit;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	.coverage-filters button[aria-pressed='true'] {
		background: #40356a;
		color: #e6dcff;
	}
	.assignment-summary {
		display: flex;
		align-items: center;
		gap: 7px;
		width: 100%;
		min-height: 52px;
		padding: 6px;
		margin: 10px 0;
		background: #292929;
		border: 1px solid #424242;
		border-radius: 7px;
		color: inherit;
		text-align: start;
	}
	.assignment-summary > span {
		flex: 1;
		display: grid;
	}
	.assignment-summary strong {
		font:
			500 16px/24px Heebo,
			sans-serif;
	}
	.assignment-summary small {
		font:
			400 10px/15px Heebo,
			sans-serif;
	}
	.assignment-summary .assignee {
		font:
			400 12px/18px Roboto,
			sans-serif;
		padding-right: 10px;
	}

	.form-settings-fields {
		display: grid;
		gap: 10px;
		padding-top: 5px;
	}
	.form-settings-fields :global(.mg2-field) {
		gap: 4px;
	}
	.form-settings-fields :global(textarea) {
		min-height: 174px;
		max-height: 174px;
		resize: none;
	}
	.target-tabs {
		display: flex;
		gap: 6px;
		padding-top: 10px;
	}
	.target-tabs button {
		flex: 1;
		height: 36px;
		background: transparent;
		color: #b7b7b7;
		font:
			400 15px/22px Roboto,
			sans-serif;
		border-radius: 8px;
		opacity: 1;
	}
	.target-tabs button.chosen {
		background: #292929;
		color: #848484;
	}

	.choice :global(.mg2-choice-field) {
		flex-shrink: 0;
		width: 20px;
	}
	.choice :global(.mg2-choice) {
		padding: 0;
		min-height: 22px;
		width: 20px;
		gap: 0;
		align-items: center;
	}
	.fields :global(.mg2-field) {
		gap: 10px;
	}

	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 10px;
	}
	legend {
		font:
			500 13px/18px Roboto,
			sans-serif;
		margin-bottom: 10px;
	}
	.choice {
		display: flex;
		gap: 12px;
		padding: 15px 16px 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		background: var(--mg-surface, #292929);
	}
	.choice.chosen {
		border-color: var(--mg-primary, #b59aff);
		background: var(--mg-selected, #35313e);
	}
	.choice span,
	.question-card span {
		display: grid;
		gap: 2px;
		min-width: 0;
	}
	.choice strong,
	.question-card strong {
		font:
			500 15px/22px Roboto,
			sans-serif;
	}
	.question-card {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 15px 16px 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		background: #262626;
		margin: 0 0 10px;
	}
	.question-link {
		display: flex;
		align-items: center;
		gap: 12px;
		flex: 1;
		min-width: 0;
		padding: 0;
		background: transparent;
		color: inherit;
		text-align: start;
	}
	.question-link:disabled {
		opacity: 1;
	}
	.form-tabs {
		display: flex;
		position: relative;
		margin-bottom: 20px;
	}
	.form-tabs button {
		flex: 1;
		min-height: 36px;
		position: relative;
		z-index: 1;
		background: transparent;
		color: inherit;
		font:
			400 15px/20px Roboto,
			sans-serif;
	}
	.shift-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 6px;
		margin: 12px 0;
	}
	.shift-grid > div {
		display: grid;
		gap: 4px;
		padding: 8px;
		background: var(--mg-base, #1f1f1f);
		border-radius: 6px;
	}
	.fields {
		display: grid;
		gap: 20px;
	}
	p {
		overflow-wrap: anywhere;
	}
</style>
