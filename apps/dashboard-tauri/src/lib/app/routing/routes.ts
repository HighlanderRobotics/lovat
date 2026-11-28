// Product navigation is independent of the design reference file.
interface RouteDefinitionBase {
	path: string;
	feature: string;
	parent: string;
	title: string;
	selectionScope?: string;
	viewOf?: string;
	tab?: string;
	profile?: boolean;
	formTab?: 'Questions' | 'Assignments' | 'Responses';
}
const definitions = {
	home: {
		path: '/dashboard/home',
		feature: 'home',
		parent: 'home',
		title: 'Home',
		tab: 'Home',
	},
	'home.search': {
		path: '/dashboard/home/search',
		feature: 'home',
		parent: 'home',
		title: 'Home (search)',
		viewOf: 'home',
		tab: 'Home',
	},
	'forms.list': {
		path: '/dashboard/forms',
		feature: 'forms',
		parent: 'home',
		title: 'Forms',
		tab: 'Forms',
	},
	'forms.create': {
		path: '/dashboard/forms/create',
		feature: 'forms',
		parent: 'forms.list',
		title: 'Create Form',
	},
	'forms.questions': {
		path: '/dashboard/forms/questions',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Questions)',
		formTab: 'Questions',
	},
	'forms.assignments.team': {
		path: '/dashboard/forms/assignments/team',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) team',
		formTab: 'Assignments',
	},
	'assignments.teams': {
		path: '/dashboard/assignments/teams',
		feature: 'assignments',
		parent: 'forms.assignments.team',
		title: 'View form (Assignments) team',
		formTab: 'Assignments',
	},
	'assignments.shifts': {
		path: '/dashboard/assignments/shifts',
		feature: 'assignments',
		parent: 'forms.assignments.team',
		title: 'View form (Assignments) team',
		formTab: 'Assignments',
	},
	'assignments.shift-edit': {
		path: '/dashboard/assignments/shift-edit',
		feature: 'assignments',
		parent: 'forms.assignments.team',
		title: 'View form (Assignments) team',
		formTab: 'Assignments',
	},
	'assignments.alliance-shifts': {
		path: '/dashboard/assignments/alliance-shifts',
		feature: 'assignments',
		parent: 'forms.assignments.team',
		title: 'View form (Assignments) team',
		formTab: 'Assignments',
	},
	'assignments.alliance-shift-edit': {
		path: '/dashboard/assignments/alliance-shift-edit',
		feature: 'assignments',
		parent: 'forms.assignments.team',
		title: 'View form (Assignments) team',
		formTab: 'Assignments',
	},
	'assignments.alliance-shift-selected': {
		path: '/dashboard/assignments/alliance-shift-selected',
		feature: 'assignments',
		parent: 'forms.assignments.team',
		title: 'View form (Assignments) team',
		formTab: 'Assignments',
	},
	'assignments.autoassign': {
		path: '/dashboard/assignments/autoassign',
		feature: 'assignments',
		parent: 'forms.assignments.team',
		title: 'View form (Assignments) team',
		formTab: 'Assignments',
	},
	'forms.assignments.match': {
		path: '/dashboard/forms/assignments/match',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) match',
		formTab: 'Assignments',
	},
	'forms.assignments.alliance': {
		path: '/dashboard/forms/assignments/alliance',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) alliance',
		formTab: 'Assignments',
	},
	'forms.coverage.alliance': {
		path: '/dashboard/forms/coverage/alliance',
		feature: 'forms',
		parent: 'forms.questions',
		title: 'View form (Assignments) alliance',
		formTab: 'Assignments',
	},
	'forms.coverage.alliance-expanded': {
		path: '/dashboard/forms/coverage/alliance-expanded',
		feature: 'forms',
		parent: 'forms.questions',
		title: 'View form (Assignments) alliance expanded match',
		formTab: 'Assignments',
	},
	'forms.template': {
		path: '/dashboard/forms/template',
		feature: 'forms',
		parent: 'forms.templates',
		title: 'Find template view',
	},
	'questions.type': {
		path: '/dashboard/questions/type',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (type)',
	},
	'questions.options.rating': {
		path: '/dashboard/questions/options/rating',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) rating',
	},
	'questions.options.text': {
		path: '/dashboard/questions/options/text',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) short answer',
	},
	'questions.options.photo': {
		path: '/dashboard/questions/options/photo',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) photo',
	},
	'questions.options.single': {
		path: '/dashboard/questions/options/single',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) single',
	},
	'questions.option-edit': {
		path: '/dashboard/questions/option-edit',
		feature: 'questions',
		parent: 'questions.options.single',
		title: 'View question (options) single edit option',
	},
	'questions.options.multiple': {
		path: '/dashboard/questions/options/multiple',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) multi',
	},
	'forms.questions.deleted': {
		path: '/dashboard/forms/questions/deleted',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Questions) delete sucess',
		formTab: 'Questions',
	},
	'forms.questions.saved': {
		path: '/dashboard/forms/questions/saved',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Questions) update sucess',
		formTab: 'Questions',
	},
	'forms.questions.selected': {
		path: '/dashboard/forms/questions/selected',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Questions) selected',
		formTab: 'Questions',
	},
	'forms.questions.delete-confirm': {
		path: '/dashboard/forms/questions/delete-confirm',
		feature: 'forms',
		parent: 'forms.questions.selected',
		title: 'View form (Questions) selected delete confirm',
		formTab: 'Questions',
	},
	'forms.templates': {
		path: '/dashboard/forms/templates',
		feature: 'forms',
		parent: 'forms.create',
		title: 'Find template',
	},
	'settings.home': {
		path: '/dashboard/settings',
		feature: 'settings',
		parent: 'home',
		title: 'Settings (lead)',
	},
	'settings.analyst': {
		path: '/dashboard/settings/analyst',
		feature: 'settings',
		parent: 'home',
		title: 'Settings (analyst)',
	},
	'settings.tournament': {
		path: '/dashboard/settings/tournament',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Tournament At',
		selectionScope: 'at',
	},
	'members.promote': {
		path: '/dashboard/members/promote',
		feature: 'members',
		parent: 'members.list',
		title: 'Promote Analysts',
		selectionScope: 'analysts',
	},
	'members.promote.search': {
		path: '/dashboard/members/promote/search',
		feature: 'members',
		parent: 'members.list',
		title: 'Promote Analysts',
		selectionScope: 'analysts',
	},
	'members.promote.unchanged': {
		path: '/dashboard/members/promote/unchanged',
		feature: 'members',
		parent: 'members.list',
		title: 'Promote Analysts (no change)',
		selectionScope: 'analysts',
	},
	'members.list': {
		path: '/dashboard/members',
		feature: 'members',
		parent: 'settings.home',
		title: 'View users',
		selectionScope: 'members',
	},
	'members.search': {
		path: '/dashboard/members/search',
		feature: 'members',
		parent: 'members.list',
		title: 'View users',
		selectionScope: 'members',
		viewOf: 'members.list',
	},
	'members.removed': {
		path: '/dashboard/members/removed',
		feature: 'members',
		parent: 'members.list',
		title: 'View users (post remove)',
		selectionScope: 'members',
	},
	'members.promoted': {
		path: '/dashboard/members/promoted',
		feature: 'members',
		parent: 'members.list',
		title: 'View users (post promote)',
		selectionScope: 'members',
	},
	'members.profile.viewer': {
		path: '/dashboard/members/profile/viewer',
		feature: 'members',
		parent: 'members.list',
		title: 'User (viewer)',
		profile: true,
	},
	'members.profile.admin': {
		path: '/dashboard/members/profile/admin',
		feature: 'members',
		parent: 'members.list',
		title: 'User (admin)',
		profile: true,
	},
	'members.profile.promote-confirm': {
		path: '/dashboard/members/profile/promote-confirm',
		feature: 'members',
		parent: 'members.profile.admin',
		title: 'User confirm promote (admin)',
		profile: true,
	},
	'members.profile.remove-confirm': {
		path: '/dashboard/members/profile/remove-confirm',
		feature: 'members',
		parent: 'members.profile.admin',
		title: 'User confirm (admin)',
		profile: true,
	},
	'members.profile.delete-confirm': {
		path: '/dashboard/members/profile/delete-confirm',
		feature: 'members',
		parent: 'members.profile.self',
		title: 'User confirm(own)',
		profile: true,
	},
	'members.profile.self': {
		path: '/dashboard/members/profile/self',
		feature: 'members',
		parent: 'members.list',
		title: 'User (own)',
		profile: true,
	},
	'members.profile.self-detail': {
		path: '/dashboard/members/profile/self-detail',
		feature: 'members',
		parent: 'members.list',
		title: 'User (own)',
		profile: true,
	},
	'members.profile.self-updated': {
		path: '/dashboard/members/profile/self-updated',
		feature: 'members',
		parent: 'members.list',
		title: 'User (own)',
		profile: true,
	},
	'members.profile.rename-self': {
		path: '/dashboard/members/profile/rename-self',
		feature: 'members',
		parent: 'members.profile.self',
		title: 'User rename (own)',
		profile: true,
	},
	'members.profile.rename-admin': {
		path: '/dashboard/members/profile/rename-admin',
		feature: 'members',
		parent: 'members.profile.admin',
		title: 'User rename (admin)',
		profile: true,
	},
	'settings.tournament-source': {
		path: '/dashboard/settings/tournament-source',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Tournament Source',
		selectionScope: 'tournaments',
	},
	'apiKeys.list': {
		path: '/dashboard/api-keys',
		feature: 'apiKeys',
		parent: 'settings.home',
		title: 'Manage API Keys',
		selectionScope: 'api-keys',
	},
	'settings.export': {
		path: '/dashboard/settings/export',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Export data',
	},
	'apiKeys.create': {
		path: '/dashboard/api-keys/create',
		feature: 'apiKeys',
		parent: 'apiKeys.list',
		title: 'Manage API Keys create',
		selectionScope: 'api-keys',
	},
	'apiKeys.created': {
		path: '/dashboard/api-keys/created',
		feature: 'apiKeys',
		parent: 'apiKeys.list',
		title: 'Manage API Keys create confirm',
		selectionScope: 'api-keys',
	},
	'apiKeys.single': {
		path: '/dashboard/api-keys/single',
		feature: 'apiKeys',
		parent: 'apiKeys.list',
		title: 'Manage API Keys single select',
		selectionScope: 'api-keys',
	},
	'apiKeys.delete-one': {
		path: '/dashboard/api-keys/delete-one',
		feature: 'apiKeys',
		parent: 'apiKeys.single',
		title: 'Manage API Keys single select delete confirm',
		selectionScope: 'api-keys',
	},
	'apiKeys.multiple': {
		path: '/dashboard/api-keys/multiple',
		feature: 'apiKeys',
		parent: 'apiKeys.list',
		title: 'Manage API Keys multiple select',
		selectionScope: 'api-keys',
	},
	'apiKeys.create-success': {
		path: '/dashboard/api-keys/create-success',
		feature: 'apiKeys',
		parent: 'apiKeys.list',
		title: 'Manage API Keys create sucess',
		selectionScope: 'api-keys',
	},
	'apiKeys.delete-success': {
		path: '/dashboard/api-keys/delete-success',
		feature: 'apiKeys',
		parent: 'apiKeys.list',
		title: 'Manage API Keys single select delete sucess',
		selectionScope: 'api-keys',
	},
	'apiKeys.rename': {
		path: '/dashboard/api-keys/rename',
		feature: 'apiKeys',
		parent: 'apiKeys.single',
		title: 'Manage API Keys single select rename confirm',
		selectionScope: 'api-keys',
	},
	'apiKeys.rename-success': {
		path: '/dashboard/api-keys/rename-success',
		feature: 'apiKeys',
		parent: 'apiKeys.list',
		title: 'Manage API Keys single select rename sucess',
		selectionScope: 'api-keys',
	},
	'apiKeys.delete-multiple-success': {
		path: '/dashboard/api-keys/delete-multiple-success',
		feature: 'apiKeys',
		parent: 'apiKeys.list',
		title: 'Manage API Keys multiple select delete sucess',
		selectionScope: 'api-keys',
	},
	'apiKeys.delete-multiple': {
		path: '/dashboard/api-keys/delete-multiple',
		feature: 'apiKeys',
		parent: 'apiKeys.multiple',
		title: 'Manage API Keys multiple select confirm',
		selectionScope: 'api-keys',
	},
	'settings.team-source': {
		path: '/dashboard/settings/team-source',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Team Source',
		selectionScope: 'teams',
	},
	'settings.tournament.unchanged': {
		path: '/dashboard/settings/tournament/unchanged',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Tournament At (no change)',
		selectionScope: 'at',
	},
	'settings.tournament-source.unchanged': {
		path: '/dashboard/settings/tournament-source/unchanged',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Tournament Source (no change)',
		selectionScope: 'tournaments',
	},
	'settings.team-source.unchanged': {
		path: '/dashboard/settings/team-source/unchanged',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Team Source (no change)',
		selectionScope: 'teams',
	},
	'settings.team': {
		path: '/dashboard/settings/team',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Manage team',
	},
	'settings.team.email': {
		path: '/dashboard/settings/team/email',
		feature: 'settings',
		parent: 'settings.team',
		title: 'Manage team',
	},
	'settings.team.email-updated': {
		path: '/dashboard/settings/team/email-updated',
		feature: 'settings',
		parent: 'settings.team',
		title: 'Manage team',
	},
	'settings.team.resend': {
		path: '/dashboard/settings/team/resend',
		feature: 'settings',
		parent: 'settings.team',
		title: 'Manage team',
	},
	'settings.team.email-confirmed': {
		path: '/dashboard/settings/team/email-confirmed',
		feature: 'settings',
		parent: 'settings.team',
		title: 'Manage team',
	},
	'settings.tournament.search': {
		path: '/dashboard/settings/tournament/search',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Tournament At',
		selectionScope: 'at',
		viewOf: 'settings.tournament',
	},
	'settings.tournament-source.search': {
		path: '/dashboard/settings/tournament-source/search',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Tournament Source',
		selectionScope: 'tournaments',
		viewOf: 'settings.tournament-source',
	},
	'settings.team-source.search': {
		path: '/dashboard/settings/team-source/search',
		feature: 'settings',
		parent: 'settings.home',
		title: 'Choose Team Source',
		selectionScope: 'teams',
		viewOf: 'settings.team-source',
	},
	'scouting.matches': {
		path: '/dashboard/scouting/matches',
		feature: 'scouting',
		parent: 'home',
		title: 'Match Schedule',
	},
	'scouting.matches.team': {
		path: '/dashboard/scouting/matches/team',
		feature: 'scouting',
		parent: 'home',
		title: 'Match Schedule (team selected)',
	},
	'scouting.rankings': {
		path: '/dashboard/scouting/rankings',
		feature: 'scouting',
		parent: 'home',
		title: 'Team Rankings',
		selectionScope: 'rankings',
		tab: 'Scouting',
	},
	'alliances.home': {
		path: '/dashboard/alliances',
		feature: 'alliances',
		parent: 'home',
		title: 'Alliances',
		tab: 'Picklists',
	},
	'alliances.bracket': {
		path: '/dashboard/alliances/bracket',
		feature: 'alliances',
		parent: 'home',
		title: 'Alliances (bracket in progress)',
		tab: 'Strategy',
	},
	'alliances.waiting': {
		path: '/dashboard/alliances/waiting',
		feature: 'alliances',
		parent: 'home',
		title: 'Alliances (not selected, time unknown)',
		tab: 'Picklists',
	},
	'alliances.scheduled': {
		path: '/dashboard/alliances/scheduled',
		feature: 'alliances',
		parent: 'home',
		title: 'Alliances (not selected, time known)',
		tab: 'Picklists',
	},
	'alliances.selecting': {
		path: '/dashboard/alliances/selecting',
		feature: 'alliances',
		parent: 'home',
		title: 'Alliances (selecting, time known)',
		tab: 'Picklists',
	},
	'scouting.rankings.record': {
		path: '/dashboard/scouting/rankings/record',
		feature: 'scouting',
		parent: 'home',
		title: 'Team Rankings',
		selectionScope: 'rankings',
		tab: 'Scouting',
	},
	'scouting.rankings.score': {
		path: '/dashboard/scouting/rankings/score',
		feature: 'scouting',
		parent: 'home',
		title: 'Team Rankings',
		selectionScope: 'rankings',
		tab: 'Scouting',
	},
	'scouting.rankings.search': {
		path: '/dashboard/scouting/rankings/search',
		feature: 'scouting',
		parent: 'home',
		title: 'Team Rankings',
		selectionScope: 'rankings',
		viewOf: 'scouting.rankings',
		tab: 'Scouting',
	},
	'scouting.rankings.record-search': {
		path: '/dashboard/scouting/rankings/record-search',
		feature: 'scouting',
		parent: 'home',
		title: 'Team Rankings',
		selectionScope: 'rankings',
		viewOf: 'scouting.rankings.record',
		tab: 'Scouting',
	},
	'scouting.rankings.score-search': {
		path: '/dashboard/scouting/rankings/score-search',
		feature: 'scouting',
		parent: 'home',
		title: 'Team Rankings',
		selectionScope: 'rankings',
		viewOf: 'scouting.rankings.score',
		tab: 'Scouting',
	},
	'forms.coverage.match': {
		path: '/dashboard/forms/coverage/match',
		feature: 'forms',
		parent: 'forms.questions',
		title: 'View form (Assignments) match',
		formTab: 'Assignments',
	},
	'forms.coverage.match-expanded': {
		path: '/dashboard/forms/coverage/match-expanded',
		feature: 'forms',
		parent: 'forms.questions',
		title: 'View form (Assignments) match expanded match',
		formTab: 'Assignments',
	},
	'forms.responses.team': {
		path: '/dashboard/forms/responses/team',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) team',
		formTab: 'Responses',
	},
	'forms.responses.match': {
		path: '/dashboard/forms/responses/match',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) match',
		formTab: 'Responses',
	},
	'forms.responses.alliance': {
		path: '/dashboard/forms/responses/alliance',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) alliance',
		formTab: 'Responses',
	},
	'forms.settings': {
		path: '/dashboard/forms/settings',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) alliance',
	},
	'forms.delete-confirm': {
		path: '/dashboard/forms/delete-confirm',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) alliance',
	},
	'forms.response.team': {
		path: '/dashboard/forms/response/team',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) team',
	},
	'forms.response.match': {
		path: '/dashboard/forms/response/match',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) team',
	},
	'forms.response.alliance': {
		path: '/dashboard/forms/response/alliance',
		feature: 'forms',
		parent: 'forms.list',
		title: 'View form (Assignments) team',
	},
	'questions.preview.rating': {
		path: '/dashboard/questions/preview/rating',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) rating',
	},
	'questions.preview.text': {
		path: '/dashboard/questions/preview/text',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) short answer',
	},
	'questions.preview.photo': {
		path: '/dashboard/questions/preview/photo',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) photo',
	},
	'questions.preview.single': {
		path: '/dashboard/questions/preview/single',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) single',
	},
	'questions.preview.multiple': {
		path: '/dashboard/questions/preview/multiple',
		feature: 'questions',
		parent: 'forms.questions',
		title: 'View question (options) multi',
	},
	'lookup.overview': {
		path: '/dashboard/team-lookup',
		feature: 'lookup',
		parent: 'scouting.rankings',
		title: 'Team Lookup',
	},

	'lookup.metric': {
		path: '/dashboard/team-lookup/metric',
		feature: 'lookup',
		parent: 'lookup.overview',
		title: 'Metric details',
	},

	'lookup.breakdown': {
		path: '/dashboard/team-lookup/breakdown',
		feature: 'lookup',
		parent: 'lookup.overview',
		title: 'Breakdown details',
	},

	'lookup.question': {
		path: '/dashboard/team-lookup/question',
		feature: 'lookup',
		parent: 'lookup.overview',
		title: 'Question answers',
	},

	'lookup.report': {
		path: '/dashboard/team-lookup/report',
		feature: 'lookup',
		parent: 'lookup.overview',
		title: 'Scouting report',
	},

	catalog: {
		path: '/design',
		feature: 'catalog',
		parent: 'home',
		title: 'Screen catalog',
	},
} as const satisfies Record<string, RouteDefinitionBase>;
export type RouteName = keyof typeof definitions;
export type FeatureName = (typeof definitions)[RouteName]['feature'];
export type RouteDefinition = Omit<
	RouteDefinitionBase,
	'feature' | 'parent' | 'viewOf'
> & { feature: FeatureName; parent: RouteName; viewOf?: RouteName };
export const routes: Record<RouteName, RouteDefinition> = definitions;

export function isRouteName(value: string): value is RouteName {
	return Object.hasOwn(routes, value);
}
export function routePath(name: RouteName): string {
	return routes[name].path;
}
export const routeNames = Object.keys(routes) as RouteName[];
export function routeForPath(path: string): RouteName | undefined {
	return routeNames.find(
		(name) => routes[name].path === path.replace(/\/$/, ''),
	);
}
export function parentRoute(name: RouteName): RouteName {
	return routes[name].parent;
}
export function selectionScope(name: RouteName): string {
	return routes[name].selectionScope ?? name;
}
export function viewBase(name: RouteName): RouteName {
	return routes[name].viewOf ?? name;
}
export function isViewChange(from: RouteName, to: RouteName): boolean {
	return viewBase(from) === viewBase(to);
}
