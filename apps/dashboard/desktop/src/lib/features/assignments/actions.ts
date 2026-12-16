import type { AppAction, ActionContext } from '#lib/app/actions.ts';
export type AssignmentAction =
	| { type: 'assignments.autoassign' }
	| { type: 'assignments.save' }
	| { type: 'assignments.manage' };
export function handleAssignmentAction(
	a: AppAction,
	c: ActionContext,
): boolean {
	const store = c.session.assignments;
	switch (a.type) {
		case 'assignments.autoassign':
			store.autoAssign(Number(c.session.values['assignments.limit'] ?? 10));
			c.open(c.returnRoute ?? 'assignments.teams', false);
			return true;
		case 'assignments.manage':
			c.open('assignments.teams');
			return true;
		case 'assignments.save':
			// Staged edits stay in the store if the save fails, so Save can be retried.
			store.save(c.session.data).then(
				() => {
					c.open('forms.assignments.team', false, 'back');
					c.notify('Assignments saved');
				},
				() => c.notify('Couldn’t save assignments. Try again.'),
			);
			return true;
	}
	return false;
}
