import * as accounts from '../../lib/api/accounts';
import { useState } from 'react';
import { readTeamSwitchOptions } from '@lovat/dashboard-core';
import { Text } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Button, Dialog, Page, Row, styles } from '../../components/ui';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
import { AccountAvatar, LogoutDialog } from '../../components/settings/AccountControls';
import { describeSources } from '../../features/settings/source-rules';

export function Settings({ current }: { current: boolean }) {
  const { event, profile, go, back, notice } = useDashboard();
  const [logout, setLogout] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchBusy, setSwitchBusy] = useState(false);
  const options = readTeamSwitchOptions(profile.switchTeams) ?? [];
  async function switchTo(number: number) {
    if (switchBusy) return;
    setSwitchBusy(true);
    try { await accounts.switchTeam(number); }
    catch (error) { notice((error as Error).message, true); setSwitchBusy(false); }
  }
  const admin = profile.role === 'SCOUTING_LEAD' && !!profile.team;
  const sources = useLoad(current ? 'settings-sources' : null, accounts.loadSourceRules);
  const keys = useLoad(current && admin ? 'settings-keys' : null, async signal => {
    const result = await accounts.listKeys(signal);
    return Array.isArray(result) ? result.length : result.apiKeys.length;
  });
  const teamSummary = sources.data && describeSources(sources.data.teamSourceRule, 'team', number => 'Team ' + number);
  const tournamentSummary = sources.data && describeSources(sources.data.tournamentSourceRule, 'tournament', key => 'Just ' + key.toUpperCase());
  const name = profile.username ?? profile.email;
  const section = (label: string) => <Text style={[styles.caption, { marginTop: 12, marginLeft: 12 }]}>{label}</Text>;

  return <Page title="Settings" back={back}>
    <Row card title={name} subtitle={profile.email} leading={<AccountAvatar name={name} small />} onPress={() => go({ name: 'profile' })} />
    {options.length > 1 && <Row card title="Switch team" detail={String(profile.team?.team.number ?? "")} onPress={() => setSwitching(true)} />}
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
    {profile.canLinkGoogle === true && <Row card title="Link Google account" onPress={() => {
      try { void WebBrowser.openBrowserAsync(accounts.googleLinkUrl()).catch(() => notice('Could not open account linking.', true)); }
      catch { notice('Could not open account linking.', true); }
    }} />}
    <Row card title="Contact us" onPress={() => go({ name: 'contact' })} />
    <Row card title="Legal" onPress={() => go({ name: 'legal' })} />
    <Row card title="Log out" onPress={() => setLogout(true)} />
    <Dialog open={switching} title="Switch team" close={() => { if (!switchBusy) setSwitching(false); }}>
      <Text style={styles.text}>Your active team changes on all your signed-in devices.</Text>
      {options.map(team => <Button key={team.number} secondary label={team.number + " · " + team.name + (team.number === profile.team?.team.number ? " (current)" : "")} disabled={switchBusy || team.number === profile.team?.team.number} onPress={() => void switchTo(team.number)} />)}
      <Button secondary label="Cancel" disabled={switchBusy} onPress={() => setSwitching(false)} />
    </Dialog>
    {logout && <LogoutDialog close={() => setLogout(false)} />}
  </Page>;
}
