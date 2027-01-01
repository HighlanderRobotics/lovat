import { parentRoute, type RouteName } from './routing/routes.ts';

type Destination = { label: string; route: RouteName; admin?: true };
type Tab = Destination & { icon: string; children: readonly Destination[] };

export const dashboardTabs: readonly Tab[] = [
	{
		label: 'Home',
		route: 'home',
		icon: 'house',
		children: [
			{ label: 'Overview', route: 'home' },
			{ label: 'Match schedule', route: 'scouting.matches' },
			{ label: 'Team rankings', route: 'scouting.rankings' },
			{ label: 'Alliances', route: 'alliances.home' },
		],
	},
	{
		label: 'Scouting',
		route: 'scouting.home',
		icon: 'scouting',
		children: [
			{ label: 'Coverage', route: 'scouting.home' },
			{ label: 'Scouters', route: 'scouting.scouters' },
			{ label: 'Responses', route: 'scouting.responses' },
			{ label: 'Validation', route: 'scouting.validation', admin: true },
			{ label: 'Shifts', route: 'scouting.shifts', admin: true },
		],
	},
	{
		label: 'Forms',
		route: 'forms.list',
		icon: 'forms',
		children: [{ label: 'Form library', route: 'forms.list' }],
	},
	{
		label: 'Picklists',
		route: 'picklists.list',
		icon: 'picklists',
		children: [{ label: 'All picklists', route: 'picklists.list' }],
	},
	{
		label: 'Strategy',
		route: 'strategy.home',
		icon: 'strategy',
		children: [
			{ label: 'Overview', route: 'strategy.home' },
			{ label: 'Match plans', route: 'strategy.plans' },
			{ label: 'Match predictor', route: 'strategy.predictor' },
			{ label: 'Alliance viewer', route: 'strategy.alliance' },
			{ label: 'Predicted rankings', route: 'strategy.rankings' },
			{ label: 'RankSim', route: 'strategy.ranksim' },
			{ label: 'Team comparison', route: 'strategy.comparison' },
			{ label: 'Strategy sandbox', route: 'strategy.sandbox' },
			{ label: 'Event history', route: 'strategy.history' },
		],
	},
];

function routeAlias(route: RouteName): RouteName {
	if (route.startsWith('scouting.rankings')) return 'scouting.rankings';
	if (route.startsWith('scouting.matches')) return 'scouting.matches';
	if (route.startsWith('alliances.')) return 'alliances.home';
	if (route.startsWith('lookup.')) return 'home';
	return route;
}

export function desktopNavigationForRoute(route: RouteName) {
	const visited = new Set<RouteName>();
	while (!visited.has(route)) {
		visited.add(route);
		const target = routeAlias(route);
		for (const tab of dashboardTabs) {
			const entry = tab.children.find((child) => child.route === target);
			if (entry) return { tab: tab.route, entry: entry.route };
		}
		const parent = parentRoute(route);
		// Do not mistake an unrelated page that bottoms out at Home (e.g. Settings)
		// for a Home view. Lookup, which is launched from Home, is explicit above.
		if (parent === 'home')
			return route === 'home.search'
				? { tab: parent, entry: parent }
				: undefined;
		route = parent;
	}
}
