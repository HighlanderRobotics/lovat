import type { ActionContext, AppAction } from '#lib/app/actions.ts';
import { lookupData } from '#lib/features/team-lookup/public-results.ts';

export type PicklistAction =
	| { type: 'picklists.open'; id: string }
	| { type: 'picklists.team'; team: number }
	| { type: 'picklists.lookup'; matches: boolean }
	| {
			type: 'picklists.manage';
			operation:
				| 'add'
				| 'edit'
				| 'save'
				| 'share'
				| 'duplicate'
				| 'delete'
				| 'unlock'
				| 'reset'
				| 'export';
	  };

export function handlePicklistAction(
	action: AppAction,
	context: ActionContext,
) {
	const { session, open, notify } = context;
	const picklists = session.picklists;
	switch (action.type) {
		case 'picklists.open':
			picklists.picklistId = action.id;
			open(
				picklists.picklist?.unlocked
					? 'picklists.unlocked'
					: 'picklists.detail',
				true,
				undefined,
				false,
				{ list: action.id },
			);
			break;
		case 'picklists.lookup':
			session.teamLookup.team = picklists.picklistTeam;
			open('lookup.overview', true, undefined, false, {
				team: String(picklists.picklistTeam),
				...(action.matches ? { tab: 'matches' } : {}),
			});
			break;
		case 'picklists.team':
			picklists.picklistTeam = action.team;
			open('picklists.team', true, undefined, false, {
				team: String(action.team),
				list: picklists.picklistId,
			});
			break;
		case 'picklists.manage': {
			const current = picklists.picklist;
			switch (action.operation) {
				case 'add':
				case 'edit':
					picklists.editingPicklist = action.operation === 'edit';
					session.values['picklists.name'] = picklists.editingPicklist
						? (current?.name ?? '')
						: '';
					picklists.weights = picklists.editingPicklist
						? { ...current?.weights }
						: {};
					open('picklists.create');
					break;
				case 'save':
					context.submit(
						'picklists.name',
						() => {
							const name = session.values['picklists.name'].trim();
							if (picklists.editingPicklist && current) {
								current.name = name;
								picklists.updateWeights(picklists.weights);
							} else picklists.addPicklist(name);
						},
						'picklists.detail',
					);
					break;
				case 'unlock':
					if (current) current.unlocked = true;
					open('picklists.unlocked', false);
					break;
				case 'reset':
					picklists.resetOrder();
					open('picklists.detail', false);
					break;
				case 'share':
					if (current) current.shared = !current.shared;
					open(
						current?.unlocked ? 'picklists.unlocked' : 'picklists.detail',
						false,
					);
					notify(current?.shared ? 'Shared with team' : 'Sharing turned off');
					break;
				case 'duplicate':
					if (current) picklists.addPicklist(`${current.name} copy`, true);
					open('picklists.list', false);
					break;
				case 'delete':
					if (current)
						picklists.picklists = picklists.picklists.filter(
							(item) => item.id !== current.id,
						);
					open(
						picklists.picklists.length ? 'picklists.list' : 'picklists.empty',
						false,
					);
					break;
				case 'export': {
					if (!current) break;
					const lines = current.teams.map((number, index) => {
						const name =
							lookupData.teams.find((team) => team.number === number)?.name ??
							'';
						return `${index + 1},${number},"${name.replaceAll('"', '""')}"`;
					});
					const url = URL.createObjectURL(
						new Blob([['Rank,Team,Name', ...lines].join('\n')], {
							type: 'text/csv',
						}),
					);
					const link = document.createElement('a');
					link.href = url;
					link.download = 'picklist.csv';
					link.click();
					setTimeout(() => URL.revokeObjectURL(url), 1000);
					break;
				}
			}
			break;
		}
		default:
			return false;
	}
	return true;
}
