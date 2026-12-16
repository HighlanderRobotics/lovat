import { useState } from 'react';
import { Text } from 'react-native';
import { Page, Row, styles } from '../components/ui';
import { request } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import { AccountAvatar, LogoutDialog } from './AccountSettings';
import { loadSourceRules } from './SourceSettings';
import { describeSources } from './source-rules';

export function Settings({ current }: { current: boolean }) {
  const { event, profile, go, back } = useDashboard();
  const [logout, setLogout] = useState(false);
  const admin = profile.role === 'SCOUTING_LEAD' && !!profile.team;
  const sources = useLoad(current ? 'settings-sources' : null, loadSourceRules);
  const keys = useLoad(current && admin ? 'settings-keys' : null, async signal => {
    const result = await request<unknown[] | { apiKeys: unknown[] }>('/v1/manager/apikey', { signal });
    return Array.isArray(result) ? result.length : result.apiKeys.length;
  });
  const teamSummary = sources.data && describeSources(sources.data.teamSourceRule, 'team', number => 'Team ' + number);
  const tournamentSummary = sources.data && describeSources(sources.data.tournamentSourceRule, 'tournament', key => 'Just ' + key.toUpperCase());
  const name = profile.username ?? profile.email;
  const section = (label: string) => <Text style={[styles.caption, { marginTop: 12, marginLeft: 12 }]}>{label}</Text>;

  return <Page title="Settings" back={back}>
    <Row card title={name} subtitle={profile.email} leading={<AccountAvatar name={name} small />} onPress={() => go({ name: 'profile' })} />
    <Row card title="At tournament" detail={event?.name ?? 'None selected'} onPress={() => go({ name: 'events' })} />
    {section('Data Sourcing')}
    <Row card title="Team Source" detail={teamSummary} onPress={() => go({ name: 'team-source' })} />
    <Row card title="Tournament Source" detail={tournamentSummary} onPress={() => go({ name: 'tournament-source' })} />
    {section('Integrations')}
    <Row card title="Lovat API" detail={keys.data === 0 ? 'No keys' : keys.data ? keys.data + (keys.data === 1 ? ' key' : ' keys') : undefined}
      onPress={admin ? () => go({ name: 'api-keys' }) : undefined} />
    {admin && <>
      {section('Team')}
      <Row card title="Manage my Team" onPress={() => go({ name: 'manage-team' })} />
    </>}
    {section('Account')}
    <Row card title="Contact us" onPress={() => go({ name: 'contact' })} />
    <Row card title="Log out" onPress={() => setLogout(true)} />
    {logout && <LogoutDialog close={() => setLogout(false)} />}
  </Page>;
}
