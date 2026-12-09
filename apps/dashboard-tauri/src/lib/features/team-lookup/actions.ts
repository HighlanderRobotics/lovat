import type { AppAction, ActionContext } from '#lib/app/actions.ts';

export type TeamLookupAction = { type: 'lookup.team'; team: number };

export function handleTeamLookupAction(
	action: AppAction,
	context: ActionContext,
) {
	if (action.type !== 'lookup.team') return false;
	context.session.teamLookup.team = action.team;
	context.open('lookup.overview');
	return true;
}
