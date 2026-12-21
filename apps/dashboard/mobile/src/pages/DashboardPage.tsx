import type { Route } from '../lib/navigation/navigation';
import { Home } from './home/Home';
import { Settings } from './settings/Settings';
import { ThirdPartyLicense, ThirdPartyLicenses } from './settings/ThirdPartyLicenses';
import { Events } from './competition/EventPicker';
import { Favorites } from './competition/FavoriteTeams';
import { Alliances } from './competition/Alliances';
import { AnalysisDetail } from './competition/AnalysisDetail';
import { MatchPage } from './competition/MatchPage';
import { Rankings } from './competition/Rankings';
import { Schedule } from './competition/Schedule';
import { TeamPage } from './competition/TeamLookup';
import { ScoutReportDetail as Report } from './scouting/ScoutReportDetail';
import { ReportScanner } from './scouting/ReportScanner';
import { ExportData } from './strategy/ExportData';
import { ShiftEditor, Shifts } from './scouting/Shifts';
import { ScouterProfile } from './scouting/ScouterReports';
import { ScoutingAlliance } from './scouting/ScoutingAlliance';
import { Scouters, Scouting } from './scouting/Scouting';
import { FormPreviewPage } from './forms/FormPreviewPage';
import { FormSettings } from './forms/FormSettings';
import { FormResponseDetail } from './forms/FormResponses';
import { CreateForm, FormPage, Forms } from './forms/Forms';
import { ApiKeys } from './settings/ApiKeys';
import { Member, Members, Promote } from './settings/Members';
import { DataSources, TeamSource, TournamentSource } from './settings/SourceSettings';
import { Contact, ManageTeam, ProfilePage } from './settings/AccountSettings';
import { Picklist, PicklistEditor, Picklists } from './picklists/Picklists';
import { PicklistTeam } from './picklists/PicklistTeam';
import { Whiteboard } from './strategy/Whiteboard';
import { MatchPlans, MatchStrategy, PredictedRankings, Predictor, Strategy } from './strategy/Strategy';

export function DashboardPage({ route, current }: { route: Route; current: boolean }) {
  switch (route.name) {
    case 'root':
      switch (route.tab) {
        case 'Home': return <Home />;
        case 'Scouting': return <Scouting current={current} />;
        case 'Forms': return <Forms current={current} />;
        case 'Picklists': return <Picklists current={current} />;
        case 'Strategy': return <Strategy />;
      }
    case 'settings': return <Settings current={current} />;
    case 'third-party-licenses': return <ThirdPartyLicenses />;
    case 'third-party-license': return <ThirdPartyLicense id={route.id} />;
    case 'manage-team': return <ManageTeam current={current} />;
    case 'contact': return <Contact />;
    case 'api-keys': return <ApiKeys />;
    case 'members': return <Members current={current} />;
    case 'member': return <Member id={route.id} />;
    case 'promote': return <Promote />;
    case 'data-source': return <DataSources current={current} />;
    case 'team-source': return <TeamSource current={current} />;
    case 'tournament-source': return <TournamentSource current={current} />;
    case 'events': return <Events />;
    case 'profile': return <ProfilePage />;
    case 'favorites': return <Favorites />;
    case 'schedule': return <Schedule team={route.team} />;
    case 'rankings': return <Rankings />;
    case 'alliances': return <Alliances />;
    case 'match': return <MatchPage matchKey={route.key} />;
    case 'report': return <Report current={current} id={route.id} team={route.team} attribution={route.attribution} matchLabel={route.matchLabel} />;
    case 'team': return <TeamPage number={route.number} />;
    case 'metric': case 'breakdown': return <AnalysisDetail number={route.number} path={route.path} kind={route.name} groupLabel={route.groupLabel} siblings={route.siblings} />;
    case 'report-scanner': return <ReportScanner current={current} />;
    case 'export-data': return <ExportData />;
    case 'scouting-alliance': return <ScoutingAlliance current={current} />;
    case 'shifts': return <Shifts current={current} />;
    case 'shift-edit': return <ShiftEditor id={route.id} />;
    case 'scouters': return <Scouters archived={route.archived} current={current} />;
    case 'scouter-profile': return <ScouterProfile id={route.id} archiveOrigin={route.archived} current={current} />;
    case 'create-form': return <CreateForm current={current} />;
    case 'form-preview': return <FormPreviewPage id={route.id} current={current} />;
    case 'form-settings': return <FormSettings id={route.id} current={current} />;
    case 'form-response': return <FormResponseDetail formId={route.form} responseId={route.response} />;
    case 'form': return route.id ? <FormPage id={route.id} current={current} /> : null;
    case 'picklist': return <Picklist id={route.id} kind={route.kind} current={current} />;
    case 'picklist-edit': return <PicklistEditor draft={route.draft} />;
    case 'picklist-team': return <PicklistTeam title={route.title} number={route.number} score={route.score} />;
    case 'strategy-plan': return <MatchPlans />;
    case 'predictor': return <Predictor allianceOnly={false} />;
    case 'alliance-viewer': return <Predictor allianceOnly />;
    case 'predicted-rankings': return <PredictedRankings />;
    case 'quick-board': return <Whiteboard current={current} />;
    case 'match-strategy': return <MatchStrategy matchKey={route.key} current={current} />;
    case 'match-board': return <Whiteboard matchKey={route.key} initialPhase={route.phase} current={current} />;
  }
}
