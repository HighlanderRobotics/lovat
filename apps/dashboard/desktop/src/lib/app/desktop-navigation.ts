import {
	parentRoute,
	routes,
	type RouteName,
} from '#lib/app/routing/routes.ts';

type Destination = { label: string; route: RouteName };
type Tab = Destination & { icon: string; children?: readonly Destination[] };

export const dashboardTabs: readonly Tab[] = [
	{ label: 'Home', route: 'home', icon: 'd6a53' },
	{
		label: 'Scouting',
		route: 'scouting.home',
		icon: '9dbf8',
		children: [
			{ label: 'Match schedule', route: 'scouting.matches' },
			{ label: 'Rankings', route: 'scouting.rankings' },
			{ label: 'Scouters', route: 'scouting.scouters' },
			{ label: 'Responses', route: 'scouting.responses' },
		],
	},
	{ label: 'Forms', route: 'forms.list', icon: 'd5f5b' },
	{ label: 'Picklists', route: 'picklists.list', icon: '3324a' },
	{
		label: 'Strategy',
		route: 'strategy.home',
		icon: '5442b',
		children: [
			{ label: 'Match plans', route: 'strategy.plans' },
			{ label: 'Match predictor', route: 'strategy.predictor' },
			{ label: 'Alliance viewer', route: 'strategy.alliance' },
			{ label: 'Predicted rankings', route: 'strategy.rankings' },
		],
	},
];

export function tabForRoute(route: RouteName) {
	const visited = new Set<RouteName>();
	while (!visited.has(route)) {
		visited.add(route);
		const tab = routes[route].tab;
		if (tab) return tab;
		const parent = parentRoute(route);
		if (parent === 'home') return route === 'home.search' ? 'Home' : undefined;
		route = parent;
	}
}
