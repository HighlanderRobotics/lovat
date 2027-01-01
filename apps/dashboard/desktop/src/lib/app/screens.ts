import ValidationPage from '#lib/features/scouting/validation/ValidationPage.svelte';
import EventHistoryPage from '#lib/features/event-history/EventHistoryPage.svelte';
import AlliancesPage from '#lib/features/alliances/AlliancesPage.svelte';
import ScoutingAlliancePage from '#lib/features/scouting/alliance/ScoutingAlliancePage.svelte';
import ShiftPage from '#lib/features/scouting/ShiftPage.svelte';
import ConnectedTeamLookup from '#lib/features/team-lookup/ConnectedTeamLookup.svelte';
import ReportPage from '#lib/features/reports/ReportPage.svelte';
import MatchPage from '#lib/features/reports/MatchPage.svelte';
import AdministrationPage from '#lib/features/administration/AdministrationPage.svelte';
import PicklistsPage from '#lib/features/picklists/PicklistsPage.svelte';
import ComparisonPage from '#lib/features/strategy/comparison/ComparisonPage.svelte';
import StrategySandboxPage from '#lib/features/strategy/sandbox/StrategySandboxPage.svelte';
import RankSimulationPage from '#lib/features/strategy/rank-simulation/RankSimulationPage.svelte';
import StrategyPage from '#lib/features/strategy/StrategyPage.svelte';
import FormsPage from '#lib/features/forms/FormsPage.svelte';
import ScouterProfile from '#lib/features/scouting/ScouterProfile.svelte';
import ScoutingPage from '#lib/features/scouting/ScoutingPage.svelte';
import HomePage from '#lib/features/home/HomePage.svelte';
import RankingsPage from '#lib/features/rankings/RankingsPage.svelte';
import TeamLookupPage from '#lib/features/team-lookup/TeamLookupPage.svelte';
import type { Component } from 'svelte';
import type { RouteName } from '#lib/app/routing/routes.ts';
import type { AppAction } from '#lib/app/actions.ts';
import type { DashboardSession } from '#lib/app/session.svelte.ts';
import QuestionPage from '#lib/features/questions/QuestionPage.svelte';
import SettingsHomePage from '#lib/features/settings/SettingsHomePage.svelte';
import TournamentPickerPage from '#lib/features/settings/TournamentPickerPage.svelte';
import { routes } from '#lib/app/routing/routes.ts';
import TeamCoveragePage from '#lib/features/assignments/TeamCoveragePage.svelte';
import MatchSchedulePage from '#lib/features/scouting/MatchSchedulePage.svelte';
export interface FeaturePageProps {
	/** The desktop shell grants the feature a wide canvas. */
	desktop?: boolean;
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
	preload: async (session) => {
		await session.ensureLoaded();
		await session.forms.load(session.data, session.user);
	},
};
/** Add native feature pages here. A native page needs no Figma frame or scene fixture. */
export const featureScreens: Partial<Record<RouteName, FeatureScreen>> = {
	'raw.overview': { component: ReportPage },
	'raw.timeline': { component: ReportPage },
	'match.post.blue': { component: MatchPage },
	'match.post.red': { component: MatchPage },
	'match.post.reports': { component: MatchPage },
	'match.pre.blue': { component: MatchPage },
	'match.pre.red': { component: MatchPage },
	'scouting.alliance': { component: ScoutingAlliancePage },
	'strategy.comparison': {
		component: ComparisonPage,
		preload: (session) => session.ensureLoaded(),
	},
	'strategy.sandbox': {
		component: StrategySandboxPage,
		preload: (session) => session.ensureLoaded(),
	},
	'strategy.history': {
		component: EventHistoryPage,
		preload: (session) => session.ensureLoaded(),
	},
	'strategy.ranksim': {
		component: RankSimulationPage,
		preload: (session) => session.ensureLoaded(),
	},
	'scouting.shifts': { component: ShiftPage },
	'alliances.home': { component: AlliancesPage },
	'alliances.bracket': { component: AlliancesPage },
	'alliances.waiting': { component: AlliancesPage },
	'alliances.scheduled': { component: AlliancesPage },
	'alliances.selecting': { component: AlliancesPage },
	'scouting.home': { component: ScoutingPage },
	'scouting.scouters': { component: ScoutingPage },
	'scouting.scouter': { component: ScouterProfile },
	'scouting.archived': { component: ScoutingPage },
	'scouting.responses': { component: ScoutingPage },
	'scouting.validation': { component: ValidationPage },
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
const formPages = [
	'forms.list',
	'forms.empty',
	'forms.create',
	'forms.templates',
	'forms.template',
	'forms.questions',
	'forms.questions.deleted',
	'forms.questions.saved',
	'forms.questions.selected',
	'forms.questions.delete-confirm',
	'forms.assignments.team',
	'forms.assignments.match',
	'forms.assignments.alliance',
	'forms.responses.team',
	'forms.responses.match',
	'forms.responses.alliance',
	'forms.response.detail',
	'forms.settings',
	'assignments.teams',
	'assignments.autoassign',
	'assignments.shifts',
	'assignments.shift-edit',
	'assignments.alliance-shifts',
	'assignments.alliance-shift-edit',
	'assignments.alliance-shift-selected',
] satisfies RouteName[];
for (const route of formPages)
	featureScreens[route] = {
		component: FormsPage,
		preload: async (session) => {
			await session.ensureLoaded();
			await session.forms.load(session.data, session.user);
		},
	};

const administrationPages = [
	'settings.team',
	'settings.team-source',
	'settings.tournament-source',
	'settings.export',
	'settings.contact',
	'members.list',
	'members.search',
	'members.promote',
	'members.promote.search',
	'members.profile.self',
	'members.profile.self-detail',
	'members.profile.self-updated',
	'members.profile.admin',
	'members.profile.viewer',
	'apiKeys.list',
	'apiKeys.create',
	'apiKeys.rename',
	'apiKeys.delete-one',
] satisfies RouteName[];
for (const route of administrationPages)
	featureScreens[route] = {
		component: AdministrationPage,
		preload: async (session) => {
			await session.ensureLoaded();
			await session.administration.load();
		},
	};
featureScreens['settings.message-sent'] = {
	component: SettingsHomePage,
	preload: (session) => session.loadSettings(),
};

for (const route of [
	'picklists.list',
	'picklists.empty',
	'picklists.create',
	'picklists.detail',
	'picklists.unlocked',
	'picklists.team',
] satisfies RouteName[])
	featureScreens[route] = {
		component: PicklistsPage,
		preload: async (session) => {
			await session.ensureLoaded();
			await session.picklists.load(
				session.data,
				session.user,
				session.event?.id ?? 'none',
			);
		},
	};
for (const route of [
	'strategy.home',
	'strategy.match',
	'strategy.plans',
	'strategy.predictor',
	'strategy.alliance',
	'strategy.rankings',
	'strategy.board',
] satisfies RouteName[])
	featureScreens[route] = {
		component: StrategyPage,
		preload: async (session) => {
			await session.ensureLoaded();
			await session.strategy.load(
				session.data.kind,
				session.user,
				session.event?.id ?? 'none',
			);
		},
	};
export function screenFor(
	route: RouteName,
	session: DashboardSession,
): FeatureScreen | undefined {
	if (session.data.kind === 'api' && routes[route].feature === 'lookup')
		return { component: ConnectedTeamLookup };
	const screen = featureScreens[route];
	return screen && (!screen.when || screen.when(session)) ? screen : undefined;
}
