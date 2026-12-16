import type { ActionContext, AppAction } from '#lib/app/actions.ts';

export type ScoutingAction =
	{ type: 'match.prediction'; choice: string } | { type: 'matches.reset' };
export function handleScoutingAction(
	action: AppAction,
	{ session, open }: ActionContext,
) {
	switch (action.type) {
		case 'match.prediction':
			session.scouting.matchPrediction = action.choice;
			break;
		case 'matches.reset':
			session.values['search:scouting.matches'] = '';
			session.scouting.matchLevels = [];
			session.scouting.filters.matches = 'All';
			open('scouting.matches', false);
			break;
		default:
			return false;
	}
	return true;
}
