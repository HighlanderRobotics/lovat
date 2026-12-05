import { publicRobotPhoto } from '#lib/features/team-lookup/public-results.ts';
import type { DashboardDataSource } from '#lib/data/source.ts';
import type { UserSummary } from '#lib/data/model.ts';
import { WorkspaceSync } from '#lib/shared/workspace/sync.ts';
import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
import {
	copy,
	sampleQuestions,
	validateDefinition,
	validateShifts,
	type FormDefinition,
	type FormQuestion,
	type FormTemplate,
	type FormShift,
	type FormKind,
} from '#lib/features/forms/domain.ts';
const defaultName = 'DCMP Break Scouting';
const referenceDescription =
	'Lorem ipsum dolor sit amet consectetur adipiscing elit. Libero lorem est accusamus omnis quas dignissimos. Adipiscing placeat voluptas consequatur illum in ducimus eos deserunt dolores est. Molestias accusamus quo nulla cillum dolorem eu aliqua quas sed nulla maxime.';
export class FormsStore {
	definitions = $state<FormDefinition[]>([]);
	templates = $state<FormTemplate[]>([]);
	templateId = $state('pit-template');
	responseId = $state('');
	draft = $state<{
		name: string;
		target: FormKind;
		templateId: string | null;
		source: 'own' | 'template';
	}>({ name: '', target: 'team', templateId: null, source: 'own' });
	loaded = $state(false);
	role: 'admin' | 'member' | null = null;
	canManage = () => this.role === 'admin';
	partition = '';
	storageNotice = $state('');
	private loading?: Promise<void>;
	private remote?: WorkspaceSync<FormDefinition>;
	private remoteTemplates?: WorkspaceSync<FormTemplate>;
	async load(data: DashboardDataSource, user: UserSummary | undefined) {
		this.role = user?.role ?? null;
		if (this.loaded) return;
		this.loading ??= (async () => {
			this.partition =
				data.kind === 'mock'
					? 'demo'
					: `${user?.team ?? 'none'}:${user?.email ?? 'anonymous'}`;
			const summaries = data.kind === 'mock' ? await data.listForms() : [];
			const questions = sampleQuestions();
			const seeded: FormDefinition[] = summaries.map((summary, index) => {
				const definition: FormDefinition = {
					id: summary.id,
					name: summary.name,
					description: 'Observations from our event scouting.',
					owner: summary.owner,
					target: summary.target,
					questions: copy(questions),
					version: 1,
					acceptResponses: true,
					committed: true,
					responses: [],
					assignments: {},
					shifts: [],
				};
				if (index < 3)
					for (let i = 0; i < 4; i++)
						definition.responses.push({
							id: `${summary.id}:response:${i}`,
							formId: summary.id,
							version: 1,
							team:
								summary.target === 'alliance'
									? null
									: [8033, 5940, 114, 1323][i],
							alliance:
								summary.target === 'alliance' ? (i % 2 ? 'red' : 'blue') : null,
							match: summary.target === 'team' ? null : `Q${i + 1}`,
							scouter: ['Collin C', 'Jack S', 'Leo K', 'Ted E'][i],
							receivedAt: new Date(
								Date.UTC(2026, 10, 23, 20, i * 10),
							).toISOString(),
							answers: {
								electrical: 7 + (i % 3),
								photo:
									i === 0 && publicRobotPhoto(8033)
										? [publicRobotPhoto(8033)!]
										: [],
								broken: i % 2 ? 'yes' : 'no',
								parts: i % 2 ? ['intake'] : [],
								notes: 'Synthetic demo observation.',
							},
							questions: copy(questions),
						});
				return definition;
			});
			const saved = loadDraft<unknown>(this.partition, 'forms', seeded);
			this.definitions =
				Array.isArray(saved) &&
				saved.every(
					(item) =>
						item &&
						typeof item.id === 'string' &&
						Array.isArray(item.questions) &&
						Array.isArray(item.responses) &&
						Array.isArray(item.shifts),
				)
					? (saved as FormDefinition[])
					: seeded;
			this.templates =
				data.kind === 'mock'
					? [
							{
								id: 'pit-template',
								name: 'Pit Scouting',
								target: 'team',
								creator: 'Demo team 8033',
								version: 1,
								questions: copy(questions),
							},
							{
								id: 'match-template',
								name: 'Match observations',
								target: 'match',
								creator: 'Demo team 8033',
								version: 1,
								questions: copy(questions.slice(0, 1)),
							},
							{
								id: 'alliance-template',
								name: 'Alliance overview',
								target: 'alliance',
								creator: 'Demo team 8033',
								version: 1,
								questions: copy(questions.slice(-1)),
							},
						]
					: [];
			this.templates = loadDraft(this.partition, 'templates', this.templates);
			if (data.kind === 'api') {
				this.remote = new WorkspaceSync(
					this.partition,
					'forms',
					(message) => {
						this.storageNotice = message;
					},
					this.canManage,
				);
				this.remoteTemplates = new WorkspaceSync(
					this.partition,
					'templates',
					(message) => {
						this.storageNotice = message;
					},
					this.canManage,
				);
				this.definitions = await this.remote.load(this.definitions);
				this.templates = await this.remoteTemplates.load(this.templates);
			}
			this.formId = loadDraft(this.partition, 'selected-form', this.formId);
			const selected =
				this.definitions.find((form) => form.id === this.formId) ??
				this.definitions[0];
			if (selected) this.openDefinition(selected.id);
			this.loaded = true;
		})().catch((error) => {
			this.loading = undefined;
			throw error;
		});
		return this.loading;
	}
	retrySync() {
		this.remote?.retry(copy(this.definitions));
		this.remoteTemplates?.retry(copy(this.templates));
	}
	get current() {
		return this.definitions.find((item) => item.id === this.formId);
	}
	get template() {
		return this.templates.find((item) => item.id === this.templateId);
	}
	private assertWrite() {
		if (!this.canManage())
			throw new Error('Only an Admin can change shared forms.');
	}
	persist() {
		this.storageNotice =
			saveDraft(this.partition, 'forms', copy(this.definitions)) ?? '';
		this.remote?.save(copy(this.definitions));
	}
	openDefinition(id: string) {
		const form = this.definitions.find((item) => item.id === id);
		if (!form) return;
		this.formId = id;
		this.formKind = form.target;
		saveDraft(this.partition, 'selected-form', id);
		this.configurations[id] = {
			name: form.name,
			description: form.description,
			acceptResponses: form.acceptResponses,
		};
	}
	createDefinition(owner: string, local: boolean) {
		this.assertWrite();
		if (!this.draft.name.trim()) throw new Error('Enter a form name.');
		if (this.draft.name.trim().length > 80)
			throw new Error('Keep the form name within 80 characters.');
		const template = this.draft.templateId
			? this.templates.find((item) => item.id === this.draft.templateId)
			: undefined;
		if (this.draft.templateId && !template)
			throw new Error('That template is no longer available. Choose another.');
		const id = `local:${crypto.randomUUID()}`;
		const form: FormDefinition = {
			id,
			name: this.draft.name.trim(),
			description: '',
			owner,
			target: this.draft.target,
			questions: template
				? copy(template.questions).map((q) => ({
						...q,
						id: crypto.randomUUID(),
					}))
				: [],
			version: 0,
			committed: false,
			acceptResponses: false,
			responses: [],
			assignments: {},
			shifts: [],
			local: this.remote ? false : local,
		};
		this.definitions = [...this.definitions, form];
		this.openDefinition(id);
		this.persist();
		return form;
	}
	commitQuestions(questions: FormQuestion[]) {
		this.assertWrite();
		const form = this.current;
		if (!form) return;
		const error = validateDefinition(form, questions);
		if (error) throw new Error(error);
		form.questions = copy(questions).map((q) => ({
			...q,
			id: form.questions.some((old) => old.id === q.id && old.kind !== q.kind)
				? crypto.randomUUID()
				: q.id,
		}));
		form.version++;
		form.committed = form.questions.length > 0;
		this.persist();
	}
	updateSettings(name: string, description: string, acceptResponses: boolean) {
		this.assertWrite();
		const form = this.current;
		if (!form) return;
		if (!name.trim()) throw new Error('Enter a form name.');
		if (name.trim().length > 80 || description.length > 280)
			throw new Error(
				'Keep the name within 80 and description within 280 characters.',
			);
		if (acceptResponses && !form.questions.length)
			throw new Error('Add a question before accepting responses.');
		form.name = name.trim();
		form.description = description;
		form.acceptResponses = acceptResponses;
		this.openDefinition(form.id);
		this.persist();
	}
	duplicate() {
		this.assertWrite();
		const original = this.current;
		if (!original) throw new Error('Form unavailable.');
		const form = {
			...copy(original),
			id: `local:${crypto.randomUUID()}`,
			name: original.name + ' copy',
			questions: copy(original.questions).map((q) => ({
				...q,
				id: crypto.randomUUID(),
			})),
			responses: [],
			assignments: {},
			shifts: [],
			acceptResponses: false,
			committed: false,
			version: 0,
		};
		this.definitions.push(form);
		this.openDefinition(form.id);
		this.persist();
		return form;
	}
	remove() {
		this.assertWrite();
		const id = this.formId;
		this.definitions = this.definitions.filter((form) => form.id !== id);
		this.persist();
	}
	publishTemplate() {
		this.assertWrite();
		const form = this.current;
		if (!form?.questions.length)
			throw new Error('Add at least one question first.');
		this.templates.push({
			id: crypto.randomUUID(),
			name: form.name,
			target: form.target,
			creator: form.owner,
			version: form.version,
			questions: copy(form.questions),
		});
		saveDraft(this.partition, 'templates', this.templates);
		this.remoteTemplates?.save(copy(this.templates));
	}
	setEligibleScouters(ids: string[]) {
		this.assertWrite();
		if (!this.current) return;
		this.current.eligibleScouterIds = [...new Set(ids)];
		this.persist();
	}
	saveAssignments(assignments: Record<string, string[]>) {
		this.assertWrite();
		if (!this.current) return;
		this.current.assignments = copy(assignments);
		this.persist();
	}
	saveShifts(shifts: FormShift[]) {
		this.assertWrite();
		if (!this.current) return;
		const error = validateShifts(shifts, this.current.target);
		if (error) throw new Error(error);
		this.current.shifts = copy(shifts);
		this.persist();
	}
	voidResponse(id: string) {
		this.assertWrite();
		const response = this.current?.responses.find((item) => item.id === id);
		if (response) {
			response.voided = true;
			this.persist();
		}
	}

	formId = $state(defaultName);
	deleted = $state<Record<string, boolean>>({});
	configurations = $state<
		Record<
			string,
			{ name: string; description: string; acceptResponses: boolean }
		>
	>({
		[defaultName]: {
			name: defaultName,
			description: referenceDescription,
			acceptResponses: false,
		},
	});
	get settings() {
		return this.configurations[this.formId];
	}
	select(name: string) {
		this.configurations[name] ??= {
			name,
			description: '',
			acceptResponses: true,
		};
		this.formId = name;
	}

	formKind = $state<'team' | 'match' | 'alliance'>('team');
	formTab = $state<string>();
}
