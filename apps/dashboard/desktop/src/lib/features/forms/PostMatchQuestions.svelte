<script lang="ts">
	import { Button, Dialog } from '@highlanderrobotics/magnolia-svelte/v2';
	import { lovatAPI, raise } from '#lib/api/client.ts';
	import { QuestionsStore } from '#lib/features/questions/store.svelte.ts';
	import QuestionEditor from '#lib/features/questions/QuestionEditor.svelte';
	import type { FormQuestion } from './domain.ts';
	let { admin }: { admin: boolean } = $props();
	type Definition = { id: 'post-match'; questions: FormQuestion[] };
	type RecordRow = { revision: string; value: Definition };
	type Response = {
		uuid: string;
		teamNumber: number;
		tournamentKey: string;
		matchType: string;
		matchNumber: number;
		questions: FormQuestion[];
		answers: Record<string, string | number | string[]>;
	};
	const path = '/v1/manager/workspace/post-match';
	const runtime = new QuestionsStore();
	let open = $state(false),
		loaded = $state(false),
		busy = $state(false),
		error = $state('');
	let record = $state<RecordRow>(),
		editing = $state(false),
		phase = $state<'Type' | 'Options'>('Type');
	let tab = $state<'Questions' | 'Responses'>('Questions');
	let responses = $state<Response[]>([]),
		next = $state<number | null>(0);
	const questions = $derived(record?.value.questions ?? []);
	async function load() {
		open = true;
		tab = 'Questions';
		loaded = false;
		error = '';
		record = undefined;
		responses = [];
		try {
			const response = await lovatAPI.resource('GET', path);
			if (!response.ok) raise(response, 'Could not load custom questions.');
			record = response.json<{ items: RecordRow[] }>().items[0];
			loaded = true;
		} catch (cause) {
			error = (cause as Error).message;
		}
	}
	async function save(items: FormQuestion[]) {
		if (!admin || busy || !loaded || items.length > 5) return;
		busy = true;
		error = '';
		try {
			const response = await lovatAPI.resource(
				'PUT',
				path + '/post-match',
				{ id: 'post-match', questions: items },
				{
					'If-Match': JSON.stringify(record?.revision ?? 'new'),
					'Idempotency-Key': crypto.randomUUID(),
				},
			);
			if (!response.ok) raise(response, 'Could not save custom questions.');
			record = response.json<RecordRow>();
			editing = false;
		} catch (cause) {
			error = (cause as Error).message;
		} finally {
			busy = false;
		}
	}
	function edit(id?: string) {
		runtime.savedQuestions = JSON.parse(JSON.stringify(questions));
		if (id) runtime.editQuestion(id);
		else runtime.startQuestion();
		phase = id ? 'Options' : 'Type';
		editing = true;
	}
	async function readResponses(skip: number) {
		tab = 'Responses';
		busy = true;
		error = '';
		try {
			const response = await lovatAPI.resource(
				'GET',
				'/v1/manager/post-match-responses?take=25&skip=' + skip,
			);
			if (!response.ok) raise(response, 'Could not load responses.');
			const page = response.json<{
				items: Response[];
				nextSkip: number | null;
			}>();
			responses = skip ? [...responses, ...page.items] : page.items;
			next = page.nextSkip;
		} catch (cause) {
			error = (cause as Error).message;
		} finally {
			busy = false;
		}
	}
	function answer(q: FormQuestion, a: string | number | string[] | undefined) {
		if (a === undefined) return 'Not answered';
		if (Array.isArray(a))
			return a
				.map((id) => q.options.find((o) => o.id === id)?.label ?? id)
				.join(', ');
		return q.options.find((o) => o.id === a)?.label ?? String(a);
	}
</script>

<Button variant="secondary" onclick={() => void load()}
	>Post-match questions</Button
>
<Dialog
	{open}
	onclose={() => {
		open = false;
		editing = false;
	}}
	title="Post-match questions"
>
	<div class="post-match">
		<p>Only your team can view these questions and answers.</p>
		{#if error}<p role="alert">{error}</p>{/if}
		{#if editing}
			<div class="editor">
				<QuestionEditor
					{runtime}
					desktop
					formName="Post-match"
					{phase}
					allowPhotos={false}
					onphase={(value) => (phase = value)}
					onback={() => (editing = false)}
					onsave={() => void save(runtime.savedQuestions)}
				/>
			</div>
		{:else}
			<div class="actions">
				<Button variant="secondary" onclick={() => (tab = 'Questions')}
					>Questions</Button
				>
				<Button
					variant="secondary"
					disabled={busy}
					onclick={() => void readResponses(0)}>Responses</Button
				>
			</div>
			{#if tab === 'Questions'}
				{#if loaded}
					<p>{questions.length}/5 questions</p>
					{#each questions as q (q.id)}
						<div class="actions">
							<strong>{q.title}</strong><span>{q.kind}</span>
							{#if admin}<Button
									variant="secondary"
									disabled={busy}
									onclick={() => edit(q.id)}>Edit</Button
								>
								<Button
									variant="secondary"
									disabled={busy}
									onclick={() =>
										void save(questions.filter((item) => item.id !== q.id))}
									>Remove</Button
								>{/if}
						</div>
					{/each}
					{#if admin}<Button
							disabled={busy || questions.length >= 5}
							onclick={() => edit()}>Add question</Button
						>{/if}
				{:else}<Button variant="secondary" onclick={() => void load()}
						>Reload questions</Button
					>{/if}
			{:else}
				{#each responses as row (row.uuid)}
					<div class="response">
						<strong
							>Team {row.teamNumber} · {row.tournamentKey} · {row.matchType}
							{row.matchNumber}</strong
						>
						{#each row.questions as q (q.id)}<div>
								{q.title}: {answer(q, row.answers[q.id])}
							</div>{/each}
					</div>
				{:else}<p>No responses yet.</p>{/each}
				{#if next !== null && next > 0}<Button
						disabled={busy}
						variant="secondary"
						onclick={() => next !== null && void readResponses(next)}
						>Load more</Button
					>{/if}
			{/if}
		{/if}
	</div>
</Dialog>

<style>
	.post-match {
		display: grid;
		gap: 12px;
		max-height: 70vh;
		overflow: auto;
	}
	.actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
	}
	.actions strong {
		flex: 1;
	}
	.editor {
		position: relative;
		min-height: 55vh;
		min-width: min(600px, 75vw);
	}
	.response {
		display: grid;
		gap: 4px;
		padding: 12px;
		border: 1px solid #555;
		border-radius: 8px;
	}
</style>
