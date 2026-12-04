import FormSettingsPage from '#lib/features/forms/FormSettingsPage.svelte';
import TeamLookupPage from '#lib/features/team-lookup/TeamLookupPage.svelte';
import type { Component } from 'svelte';
import type { RouteName } from '#lib/app/routing/routes.ts';
import type { AppAction } from '#lib/app/actions.ts';
import type { DashboardSession } from '#lib/app/session.svelte.ts';
import QuestionPage from '#lib/features/questions/QuestionPage.svelte';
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
	'lookup.overview': { component: TeamLookupPage },
	'lookup.summary': { component: TeamLookupPage },
	'lookup.matches-reference': { component: TeamLookupPage },
	'lookup.metric': { component: TeamLookupPage },
	'lookup.breakdown': { component: TeamLookupPage },
	'lookup.question': { component: TeamLookupPage },
	'lookup.report': { component: TeamLookupPage },
	'forms.settings': { component: FormSettingsPage },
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
export function screenFor(
	route: RouteName,
	session: DashboardSession,
): FeatureScreen | undefined {
	const screen = featureScreens[route];
	return screen && (!screen.when || screen.when(session)) ? screen : undefined;
}
