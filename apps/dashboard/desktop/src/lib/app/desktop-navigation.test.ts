import { describe, expect, it } from 'vitest';
import { desktopNavigationForRoute } from './desktop-navigation.ts';
import type { RouteName } from './routing/routes.ts';

describe('desktop navigation', () => {
	it.each([
		['scouting.matches.team', 'home', 'scouting.matches'],
		['match.post.red', 'home', 'scouting.matches'],
		['scouting.rankings.record', 'home', 'scouting.rankings'],
		['alliances.bracket', 'home', 'alliances.home'],
		['lookup.breakdown', 'home', 'home'],
		['scouting.archived', 'scouting.home', 'scouting.scouters'],
		['forms.response.detail', 'forms.list', 'forms.list'],
		['picklists.team', 'picklists.list', 'picklists.list'],
		['strategy.board', 'strategy.home', 'strategy.home'],
	] as const)('keeps %s in its parent section', (route, tab, entry) => {
		expect(desktopNavigationForRoute(route)).toEqual({ tab, entry });
	});

	it.each<RouteName>(['settings.tournament', 'members.list', 'apiKeys.list'])(
		'does not highlight Home for account route %s',
		(route) => expect(desktopNavigationForRoute(route)).toBeUndefined(),
	);
});
