import { SourcePicker,sourcePageSize } from '../../components/settings/SourcePicker';
import * as accounts from '../../lib/api/accounts';
import * as competition from '../../lib/api/competition';
import { Message,Page,Row } from '../../components/ui';
import { type Event } from '../../lib/api';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
import { describeSources } from '../../features/settings/source-rules';


function eventLabel(event: Event) {
  const year = /^\d{4}/.exec(event.key)?.[0];
  return year && !event.name.startsWith(year) ? year + ' ' + event.name : event.name;
}

export function TeamSource({ current }: { current: boolean }) {
  const { profile } = useDashboard();
  const number = profile.team?.team.number;
  const label = (value: number) => 'Team ' + value;
  return <SourcePicker current={current} title="Use Data From Teams" placeholder="Search teams" onlyLabel="Just my team"
    own={number ? { value: number, label: label(number) } : undefined} summarize={label}
    getRule={rules => rules.teamSourceRule} setRule={(rules, teamSourceRule) => ({ ...rules, teamSourceRule })}
    catalog={async (filter, offset, signal) => {
      const page = await competition.teamCatalog(sourcePageSize, offset, filter, signal);
      return { items: page.teams.map(team => ({ value: team.number, label: label(team.number) })), count: page.count };
    }} />;
}

export function TournamentSource({ current }: { current: boolean }) {
  const { event } = useDashboard();
  return <SourcePicker current={current} title="Use Data From Tournaments" placeholder="Search tournaments" onlyLabel="Just this tournament"
    own={event ? { value: event.key, label: eventLabel(event) } : undefined} summarize={key => key.toUpperCase()}
    getRule={rules => rules.tournamentSourceRule} setRule={(rules, tournamentSourceRule) => ({ ...rules, tournamentSourceRule })}
    catalog={async (filter, offset, signal) => {
      const page = await competition.eventCatalog(sourcePageSize, offset, filter, signal);
      return { items: page.tournaments.map(row => ({ value: row.key, label: eventLabel(row) })), count: page.count };
    }} />;
}

export function DataSources({ current }: { current: boolean }) {
  const { back, event, go } = useDashboard();
  // This screen stays mounted underneath the picker. Refresh when the user returns.
  const result = useLoad(current ? 'source-rules' : null, accounts.loadSourceRules);
  return <Page title="Data Source" back={back}>
    <Row card title="Tournament At" subtitle={event?.name} onPress={() => go({ name: 'events' })} />
    <Message {...result} retry={result.reload} />
    <Row card title="Use Data From Teams" subtitle={result.data && describeSources(result.data.teamSourceRule, 'team', number => 'Team ' + number)}
      onPress={() => go({ name: 'team-source' })} />
    <Row card title="Use Data From Tournaments" subtitle={result.data && describeSources(result.data.tournamentSourceRule, 'tournament', key => 'Just ' + key.toUpperCase())}
      onPress={() => go({ name: 'tournament-source' })} />
  </Page>;
}
