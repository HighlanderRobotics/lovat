import type { DashboardDataSource } from '#lib/data/source.ts';
import type { AssignmentChange } from '#lib/data/model.ts';
import { autoAssign, UNASSIGNED } from '#lib/data/coverage.ts';
import {
	toAssignmentTeam,
	type AssignmentTeam,
} from '#lib/features/assignments/model.ts';

export class AssignmentsStore {
	/** Staged edits that have not been saved to the data source. */
	dirty = $state(false);
	formId = $state<string>();
	formName = $state<string>();
	loaded = $state(false);
	assignmentItems = $state<AssignmentTeam[]>([]);
	selectedScouters = $state<string[]>(['Jack S', 'Collin C']);
	/** The last state read from or written to the data source. */
	#saved: AssignmentTeam[] = [];

	/**
	 * Loads the targets of the named team form, or the first team form when the name
	 * is not a team form. Staged edits to the same form are kept.
	 */
	async load(data: DashboardDataSource, formName: string) {
		if (this.dirty && this.loaded && this.formName === formName) return;
		const forms = await data.listForms();
		const form =
			forms.find((item) => item.name === formName && item.target === 'team') ??
			forms.find((item) => item.target === 'team');
		const items = form ? await data.listTeamAssignments(form.id) : [];
		this.formId = form?.id;
		this.formName = formName;
		this.#apply(items.map(toAssignmentTeam));
	}

	/** The changes that differ from the last saved state. */
	changes(): AssignmentChange[] {
		const saved = new Map(this.#saved.map((team) => [team.id, team.assignee]));
		return this.assignmentItems
			.filter((team) => saved.get(team.id) !== team.assignee)
			.map((team) => ({
				team: Number(team.number),
				assignee: team.assignee === UNASSIGNED ? null : team.assignee,
			}));
	}

	/** Saves every staged change in one batch. On failure the staged edits are kept for retry. */
	async save(data: DashboardDataSource) {
		if (!this.formId) return;
		const changes = this.changes();
		if (changes.length) {
			const saved = await data.saveTeamAssignments(this.formId, changes);
			this.#apply(saved.map(toAssignmentTeam));
		} else this.dirty = false;
	}

	discard() {
		this.assignmentItems = structuredClone(this.#saved);
		this.dirty = false;
	}

	moveTeam(id: string, assignee: string) {
		this.dirty = true;
		this.assignmentItems = this.assignmentItems.map((team) =>
			team.id === id ? { ...team, assignee } : team,
		);
	}

	/** Fills unassigned teams only, keeping each selected scouter within `limit` teams. */
	autoAssign(limit = 10) {
		this.dirty = true;
		this.assignmentItems = autoAssign(
			this.assignmentItems,
			this.selectedScouters,
			limit,
		);
	}

	#apply(items: AssignmentTeam[]) {
		this.#saved = items;
		this.assignmentItems = structuredClone(items);
		this.dirty = false;
		this.loaded = true;
	}
}
