<script lang="ts">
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
		EmptyState,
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
		type FormQuestion,
	} from '#lib/features/forms/domain.ts';
	import SavedQuestionPreview from '#lib/features/questions/SavedQuestionPreview.svelte';
	import { questionIcons } from '#lib/features/questions/model.ts';
	import { tabFocus } from '#lib/shared/motion/tabFocus.ts';
	import TeamAssignments from '#lib/features/assignments/TeamAssignments.svelte';
	import {
		loadDraft,
		saveDraft,
		downloadText,
	} from '#lib/shared/workspace/storage.ts';
	let { session, route, onaction }: FeaturePageProps = $props();
	const store = $derived(session.forms),
		form = $derived(store.current),
		admin = $derived(session.user?.role === 'admin');
	let query = $state(''),
		error = $state(''),
		notice = $state(''),
		selected = $state<string[]>([]),
		confirmDelete = $state(false),
		confirmVoid = $state(false),
		photo = $state<string>(),
		previewQuestion = $state<FormQuestion>(),
		confirmQuestions = $state(false),
		assignmentDraft = $state<Record<string, string[]>>({}),
		shiftDraft = $state<FormShift[]>([]),
		shift = $state<FormShift>(),
		people = $state<string[]>([]),
		limit = $state(6),
		name = $state(''),
		description = $state(''),
		accept = $state(false);
	const isLibrary = $derived(
		['forms.list', 'forms.empty', 'forms.search'].includes(route),
	);
	const isTemplates = $derived(route === 'forms.templates');
	const isPreview = $derived(route === 'forms.template');
	const isResponse = $derived(route === 'forms.response.detail');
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
				.then((rows) => (people = rows.map((item) => item.name)))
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
		})),
	);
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
						? 'Response'
						: route === 'forms.settings'
							? 'Form Settings'
							: (form?.name ?? 'Form unavailable')}
	large={isLibrary}
	back={isLibrary ? undefined : back}
>
	{#snippet actions()}{#if isLibrary && admin}<IconButton
				variant="tertiary"
				label="Create form"
				onclick={() => open({ type: 'navigation.open', route: 'forms.create' })}
				>{#snippet icon()}<img
						src="/design-assets/6a11d.svg"
						width="20"
						height="20"
						alt=""
					/>{/snippet}</IconButton
			>{:else if form && !route.startsWith('forms.create') && !isTemplates && !isPreview}<IconButton
				variant="tertiary"
				label="Form settings"
				onclick={() =>
					open({ type: 'navigation.open', route: 'forms.settings' })}
				>{#snippet icon()}<span
						class="material-symbols-outlined"
						aria-hidden="true">settings</span
					>{/snippet}</IconButton
			>{/if}{/snippet}
	{#if error}<p role="alert" class="notice danger">
			{error}
		</p>{/if}{#if notice}<p role="status" class="notice">
			{notice}
		</p>{/if}{#if store.storageNotice}<p role="alert" class="notice">
			{store.storageNotice}
		</p>{/if}
	{#if isLibrary}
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
		{#each store.template?.questions ?? [] as question}<div
				class="question-card"
			>
				<img
					src={questionIcons[question.kind || 'Single select']}
					alt=""
					width="24"
					height="24"
				/><span
					><strong>{question.title}</strong><small
						>{question.kind}{question.kind === 'Rating'
							? ` ${question.minimum}–${question.maximum}`
							: ''}</small
					></span
				>
			</div>{/each}
	{:else if !form}<EmptyState
			title="Form unavailable"
			body="This form was removed or is not shared with your team."
		/>
	{:else if route === 'forms.settings'}
		<div class="fields">
			<TextField label="Name" bind:value={name} disabled={!admin} /><TextArea
				label="Description"
				bind:value={description}
				maxlength={280}
				disabled={!admin}
			/>
			<p class="notice">
				Target: {formTargets.find((t) => t.value === form.target)?.label}.
				Existing responses retain their original question versions.
			</p>
			<Switch
				label="Accept responses"
				bind:checked={accept}
				disabled={!admin}
			/>{#if form.local}<p class="notice">
					This draft is on this device. Publishing is not available yet.
				</p>{/if}{#if admin}<Button
					onclick={() =>
						run(() => {
							store.updateSettings(name, description, accept);
							notice = 'Settings saved';
						})}>Save settings</Button
				><Button
					variant="secondary"
					onclick={() =>
						run(() => {
							store.duplicate();
							notice =
								'Copied definition only. Responses and assignments were not copied.';
						})}>Duplicate form</Button
				><Button
					variant="secondary"
					onclick={() =>
						run(() => {
							store.publishTemplate();
							notice = 'Template published in this demo workspace';
						})}
					disabled={session.data.kind !== 'mock'}>Publish as template</Button
				><Button
					variant="secondary"
					onclick={() =>
						downloadText(`${form.name}.json`, JSON.stringify(form, null, 2))}
					>Export responses</Button
				><Button variant="danger" onclick={() => (confirmDelete = true)}
					>Delete form</Button
				>{/if}
		</div>
	{:else if isResponse && response}
		<h2>{response.team ?? response.alliance} {response.match ?? ''}</h2>
		<p class="notice">
			{response.scouter} ·
			<time datetime={response.receivedAt}
				>{new Date(response.receivedAt).toLocaleString()}</time
			>
			· Version {response.version}{response.voided ? ' · Voided' : ''}
		</p>
		{#each response.questions as question}<div class="question-card">
				<img
					src={questionIcons[question.kind || 'Single select']}
					alt=""
					width="24"
					height="24"
				/><span
					><strong>{question.title}</strong>
					{#if question.kind === 'Photo'}
						{#each Array.isArray(response.answers[question.id]) ? (response.answers[question.id] as string[]) : [] as url}
							{#if url.startsWith('/robot-photos/') || url.startsWith('/design-assets/')}<button
									class="response-photo"
									aria-label="Open response photo"
									onclick={() => (photo = url)}
									><img
										src={url}
										width="100"
										height="100"
										alt="Public demo robot"
									/></button
								>{:else}<p>Photo unavailable</p>{/if}
						{:else}<p>No photos attached</p>{/each}
					{:else}<p>
							{formatAnswer(response.answers[question.id], question)}
						</p>{/if}
					{#if question.kind === 'Rating'}<small
							>Scale {question.minimum}–{question.maximum}</small
						>{/if}</span
				>
			</div>{/each}{#if admin && !response.voided}<Button
				variant="danger"
				onclick={() => (confirmVoid = true)}>Void response</Button
			>{/if}
	{:else}
		<div
			class="form-tabs"
			use:tabFocus={{ key: 'form-native', active: activeTab, variant: 'tabs' }}
		>
			{#each ['Questions', 'Assignments', 'Responses'] as title}<button
					data-motion-tab={title}
					aria-pressed={activeTab === title}
					onclick={() =>
						tab(title as 'Questions' | 'Assignments' | 'Responses')}
					>{title}</button
				>{/each}
		</div>
		{#if activeTab === 'Questions'}
			{#each form.questions as question}<div class="question-card">
					{#if admin}<Checkbox
							label={`Select ${question.title}`}
							checked={selected.includes(question.id)}
							onchange={(e) =>
								(selected = (e.currentTarget as HTMLInputElement).checked
									? [...selected, question.id]
									: selected.filter((id) => id !== question.id))}
						/>{/if}<button
						class="question-link"
						onclick={() => {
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
								>{question.kind}{question.required
									? ' · Required'
									: ' · Optional'}</small
							></span
						></button
					>
				</div>{/each}
			{#if !form.questions.length}<EmptyState
					title="No questions yet"
					body={admin
						? 'Add a question to start this form.'
						: 'This form has no questions yet.'}
				/>{/if}{#if admin}<Button
					variant="secondary"
					onclick={() => {
						session.questions.savedQuestions = copy(form.questions);
						onaction({ type: 'questions.create' });
					}}>Add new question</Button
				>{#if selected.length}<Button
						variant="danger"
						onclick={() => (confirmQuestions = true)}
						>Delete {selected.length} questions</Button
					>{/if}{/if}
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
							>{response.team ?? response.alliance}
							{response.match ? `in ${response.match}` : ''}{response.voided
								? ' · Voided'
								: ''}</strong
						><small
							>{response.scouter} · Uploaded {new Date(
								response.receivedAt,
							).toLocaleString()}</small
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
		{:else if form.target === 'team'}
			<p class="notice">
				{assignmentTeams.filter((t) => t.assignee !== 'Unassigned').length} / {assignmentTeams.length}
				teams assigned · {form.responses.filter((r) => !r.voided).length} submitted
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
					onmove={(id, person) => {
						const number = id.replace('team:', '');
						assignmentDraft = {
							...assignmentDraft,
							[number]: person === 'Unassigned' ? [] : [person],
						};
					}}
					onadd={(name) => (people = [...people, name])}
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
		{:else}
			{#each shiftDraft as item}<div class="card">
					<strong
						>{item.name ||
							`${item.level === 'qualification' ? 'Quals' : 'Eliminations'} ${item.start}–${item.end}`}</strong
					>
					<div class="shift-grid">
						{#each form.target === 'alliance' ? ['red', 'blue'] : ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'] as station}<div
							>
								<strong>{station}</strong><small
									>{item.slots[station]?.join(', ') || 'Unassigned'}</small
								>
							</div>{/each}
					</div>
					{#if admin}<Button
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
					body="Assignments will appear in the six stations or two alliances for each match."
				/>{/if}{#if admin}<Button variant="secondary" onclick={newShift}
					>Add shift</Button
				><Button
					onclick={() =>
						run(() => {
							store.saveShifts(shiftDraft);
							notice = 'Shifts saved';
						})}>Save assignments</Button
				>{/if}
		{/if}
	{/if}
	{#snippet footer()}{#if route === 'forms.create' && admin}<Button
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
</Page>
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
	>{#if shift}<div class="fields">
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
			/>{#each form?.target === 'alliance' ? ['red', 'blue'] : ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'] as station}<fieldset
				>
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

<Dialog bind:open={confirmVoid} title="Void this response?"
	><p>
		The original answers remain available for historical review. This response
		will be marked void.
	</p>
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (confirmVoid = false)}>Cancel</Button
		><Button
			variant="danger"
			onclick={() =>
				run(() => {
					if (response) store.voidResponse(response.id);
					confirmVoid = false;
				})}>Void response</Button
		>{/snippet}</Dialog
>

<Dialog
	open={!!photo}
	onclose={() => (photo = undefined)}
	title="Response photo"
	>{#if photo}<img
			src={photo}
			alt="Public demo robot"
			style="display:block;width:100%;height:auto"
		/>{/if}{#snippet actions()}<Button onclick={() => (photo = undefined)}
			>Close photo</Button
		>{/snippet}</Dialog
>

{#if previewQuestion}<SavedQuestionPreview
		question={previewQuestion}
		onclose={() => (previewQuestion = undefined)}
	/>{/if}

<style>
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
		padding: 16px;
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
		gap: 4px;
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
		padding: 16px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		background: var(--mg-surface, #292929);
		margin: 12px 0;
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
		margin-bottom: 10px;
	}
	.form-tabs button {
		flex: 1;
		min-height: 44px;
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
		gap: 14px;
	}
	p {
		overflow-wrap: anywhere;
	}
</style>
