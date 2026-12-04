import HomePage from '#lib/features/home/HomePage.svelte';
import RankingsPage from '#lib/features/rankings/RankingsPage.svelte';
import FormSettingsPage from '#lib/features/forms/FormSettingsPage.svelte';
import TeamLookupPage from '#lib/features/team-lookup/TeamLookupPage.svelte';
import type { Component } from 'svelte';
import type { RouteName } from '#lib/app/routing/routes.ts';
import type { AppAction } from '#lib/app/actions.ts';
import type { DashboardSession } from '#lib/app/session.svelte.ts';
import QuestionPage from '#lib/features/questions/QuestionPage.svelte';
import SettingsHomePage from '#lib/features/settings/SettingsHomePage.svelte';
import TournamentPickerPage from '#lib/features/settings/TournamentPickerPage.svelte';
import UnavailablePage from '#lib/shared/components/UnavailablePage.svelte';
import { routes } from '#lib/app/routing/routes.ts';
import TeamCoveragePage from '#lib/features/assignments/TeamCoveragePage.svelte';
import MatchSchedulePage from '#lib/features/scouting/MatchSchedulePage.svelte';
export interface FeaturePageProps {
	session: DashboardSession;
	route: RouteName;
	onaction: (action: AppAction) => void;
}
export interface FeatureScreen {
	component: Component<FeaturePageProps>;
	when?: (session: DashboardSession) => boolean;
	preload?: (session: DashboardSession) => Promise<void>;
}
const question: FeatureScreen = {
	component: QuestionPage,
	when: (session) => session.questions.creatingQuestion,
};
/** Add native feature pages here. A native page needs no Figma frame or scene fixture. */
export const featureScreens: Partial<Record<RouteName, FeatureScreen>> = {
	home: { component: HomePage },
	'home.search': { component: HomePage },
	'scouting.rankings': { component: RankingsPage },
	'scouting.rankings.score': { component: RankingsPage },
	'scouting.rankings.record': { component: RankingsPage },
	'scouting.rankings.search': { component: RankingsPage },
	'scouting.rankings.score-search': { component: RankingsPage },
	'scouting.rankings.record-search': { component: RankingsPage },
	'lookup.overview': { component: TeamLookupPage },
	'lookup.summary': { component: TeamLookupPage },
	'lookup.matches-reference': { component: TeamLookupPage },
	'lookup.metric': { component: TeamLookupPage },
	'lookup.breakdown': { component: TeamLookupPage },
	'lookup.question': { component: TeamLookupPage },
	'lookup.report': { component: TeamLookupPage },
	'forms.settings': { component: FormSettingsPage },
	'settings.home': {
		component: SettingsHomePage,
		preload: (session) => session.loadSettings(),
	},
	'settings.analyst': {
		component: SettingsHomePage,
		preload: (session) => session.loadSettings(),
	},
	'settings.tournament': { component: TournamentPickerPage },
	'scouting.matches': {
		component: MatchSchedulePage,
		preload: (session) => session.loadSchedule(),
	},
	'scouting.matches.team': {
		component: MatchSchedulePage,
		preload: (session) => session.loadSchedule(),
	},
	'forms.assignments.team': {
		component: TeamCoveragePage,
		preload: (session) => session.loadAssignments(),
	},
	'questions.type': question,
	'questions.options.rating': question,
	'questions.options.text': question,
	'questions.options.photo': question,
	'questions.options.single': question,
	'questions.options.multiple': question,
};
/** Features with no Lovat API yet; the real build shows an honest empty state instead of sample data. */
const unavailableFeatures = new Set([
	'forms',
	'questions',
	'assignments',
	'strategy',
]);
const unavailable: FeatureScreen = { component: UnavailablePage };

export function screenFor(
	route: RouteName,
	session: DashboardSession,
): FeatureScreen | undefined {
	if (
		session.data.kind === 'api' &&
		unavailableFeatures.has(routes[route].feature)
	)
		return unavailable;
	const screen = featureScreens[route];
	return screen && (!screen.when || screen.when(session)) ? screen : undefined;
}
