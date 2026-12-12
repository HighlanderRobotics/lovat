import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Button, Icon, IconButton, MatchCard, Message, Page, Row, Search, TeamLogo, colors, styles } from '../components/ui';
import { request, type Event } from '../lib/api';
import { useLoad } from '../lib/load';
import { teamSearch, useDashboard } from '../lib/navigation';
import { AccountAvatar, LogoutDialog } from './AccountSettings';

export function TeamRow({ number, detail, onPress }: { number: number; detail?: string; onPress?: () => void }) {
  const { roster, go } = useDashboard();
  const team = roster.get(number) ?? { number, name: '' };
  return <Row title={String(number)} subtitle={team.name} detail={detail} leading={<TeamLogo team={team} />} card onPress={onPress ?? (() => go({ name: 'team', number }))} />;
}

export function Home() {
  const { event, profile, roster, standings, matches, favorites, scheduleState, rosterState, go } = useDashboard();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState(false);
  const teamNumber = profile.team?.team.number;
  const ownMatches = matches.filter(match => [...match.red, ...match.blue].some(slot => slot.number === teamNumber));
  const recent = (ownMatches.length ? ownMatches : matches);
  const next = recent.findIndex(match => match.phase !== 'Completed');
  const shownMatches = next < 0 ? recent.slice(-2) : recent.slice(next, next + 2);
  const initials = (profile.username ?? profile.email).split(/[ @]+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('').slice(0, 2);
  const top = [...new Set([...favorites, ...standings.map(row => row.number), ...roster.keys()])].slice(0, 4);
  return <View style={styles.fill}>
    <View style={styles.topbar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => go({ name: 'settings' })}
        style={{ width: 40, height: 40, marginLeft: 10, borderRadius: 20, borderWidth: 1, borderColor: colors.border,
          backgroundColor: '#393939', alignItems: 'center', justifyContent: 'center' }}><Text style={styles.text}>{initials}</Text></Pressable>
      <Text style={[styles.title, { color: colors.accent, fontSize: 30, fontWeight: '600' }]}>Lovat</Text>
      <IconButton label={search ? 'Close search' : 'Search teams'} icon={search ? '×' : 'Search'} onPress={() => { setSearch(!search); setQuery(''); }} />
    </View>
    <HomeContent refreshing={scheduleState.loading && !!matches.length} refresh={() => { scheduleState.reload(); rosterState.reload(); }}>
      {search && <Search placeholder="Search teams" autoFocus value={query} onChange={setQuery} />}
      {search && !!query.trim() && <>
        {teamSearch(roster.values(), query).slice(0, 8).map(team => <TeamRow key={team.number} number={team.number} />)}
        <Message loading={rosterState.loading} empty={!rosterState.loading && !teamSearch(roster.values(), query).length ? 'No matching teams' : undefined} />
      </>}
      {(!search || !query.trim()) && <>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose tournament" onPress={() => go({ name: 'events' })} style={{ height: 182, borderRadius: 8, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: colors.panel }}>
          {event?.key === '2026casnf' && <Image source={require('../../assets/event-san-francisco.jpg')} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />}
          <Text style={[styles.section, { padding: 11, backgroundColor: '#1818184a' }]} numberOfLines={1}>{event?.name ?? 'Choose tournament'}</Text>
        </Pressable>
        <Heading label="Matches" open={() => go({ name: 'schedule' })} />
        {shownMatches.map((match, index) => <MatchCard key={match.key} match={match} names={roster} compact
          badge={match.phase === 'In progress' ? 'Now Playing' : match.phase === 'Upcoming' && ownMatches.length && index === 1 ? 'Next for ' + teamNumber : undefined} onPress={() => go({ name: 'match', key: match.key })} />)}
        {!shownMatches.length && <Message {...scheduleState} retry={scheduleState.reload} empty={event && !scheduleState.loading ? 'No scheduled matches' : undefined} />}
        <Heading label="Teams" open={() => go({ name: 'rankings' })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {top.map(number => {
            const team = roster.get(number) ?? { number, name: '' };
            const standing = standings.find(row => row.number === number);
            return <Pressable key={number} accessibilityRole="button" onPress={() => go({ name: 'team', number })} style={[styles.card, { width: '48.9%', flexDirection: 'row', alignItems: 'center', gap: 7, padding: 6 }]}>
              <TeamLogo team={team} />
              <View style={styles.flexText}>
                <Text style={styles.text}>{number}</Text>
                <Text style={[styles.caption, { fontSize: 10 }]} numberOfLines={1}>
                  {standing?.rankingPoints != null && standing.matchesPlayed != null ? standing.rankingPoints + ' RP / ' + standing.matchesPlayed + ' QM' : team.name}
                </Text>
              </View>
              {standing?.rank != null && <Text style={styles.section}>{standing.rank}</Text>}
            </Pressable>;
          })}
        </View>
      </>}
    </HomeContent>
  </View>;
}


function HomeContent({ children, refreshing, refresh }: { children: ReactNode; refreshing: boolean; refresh: () => void }) {
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingTop: 4, gap: 6 }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}>{children}</ScrollView>;
}

function Heading({ label, open }: { label: string; open: () => void }) {
  return <Pressable accessibilityRole="button" onPress={open} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
    <Text style={styles.section}>{label}</Text><Icon name="Chevron" />
  </Pressable>;
}

export function Settings({ current }: { current: boolean }) {
  const { event, profile, go, back } = useDashboard();
  const [logout, setLogout] = useState(false);
  const admin = profile.role === 'SCOUTING_LEAD' && !!profile.team;
  const teams = useLoad(current ? 'settings-team-source' : null, signal =>
    request<number[] | 'ALL_TEAMS' | 'THIS_TEAM'>('/v1/manager/settings/teamsource', { signal }));
  const tournaments = useLoad(current ? 'settings-tournament-source' : null, signal =>
    request<string[]>('/v1/manager/settings/tournamentsource', { signal }));
  const keys = useLoad(current && admin ? 'settings-keys' : null, async signal => {
    const result = await request<unknown[] | { apiKeys: unknown[] }>('/v1/manager/apikey', { signal });
    return Array.isArray(result) ? result.length : result.apiKeys.length;
  });
  const teamSummary = teams.data === 'ALL_TEAMS' ? 'All' : teams.data === 'THIS_TEAM'
    ? profile.team ? 'Team ' + profile.team.team.number : 'Just my team'
    : teams.data?.length === 1 ? 'Team ' + teams.data[0] : teams.data ? teams.data.length + ' teams' : undefined;
  const tournamentSummary = tournaments.data?.length === 1 ? 'Just ' + tournaments.data[0].toUpperCase()
    : tournaments.data?.length ? tournaments.data.length + ' tournaments' : tournaments.data ? 'None' : undefined;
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
    <Row card title="Favorite Teams" onPress={() => go({ name: 'favorites' })} />
    <Row card title="Log out" onPress={() => setLogout(true)} />
    {logout && <LogoutDialog close={() => setLogout(false)} />}
  </Page>;
}

export function Events() {
  const { back, pickEvent, event } = useDashboard();
  const [query, setQuery] = useState('');
  const [skip, setSkip] = useState(0);
  const catalog = useLoad('tournaments:' + query + ':' + skip, signal => request<{ tournaments: Event[]; count: number }>(
    '/v1/manager/tournaments?' + new URLSearchParams({ take: '40', skip: String(skip), filter: query.trim() }), { signal }));
  return <Page title="Data Source" back={back} compact>
    <Search value={query} onChange={value => { setQuery(value); setSkip(0); }} placeholder="Search tournaments" />
    <Message {...catalog} retry={catalog.reload} empty={catalog.data && !catalog.data.tournaments.length ? 'No tournaments found' : undefined} />
    {catalog.data?.tournaments.map(row => <Row key={row.key} card title={row.name} subtitle={row.location} detail={row.key === event?.key ? '✓' : undefined} onPress={() => pickEvent(row)} />)}
    {skip > 0 && <Button label="Previous" secondary onPress={() => setSkip(skip - 40)} />}
    {(catalog.data?.count ?? 0) > skip + 40 && <Button label="Next" secondary onPress={() => setSkip(skip + 40)} />}
  </Page>;
}

export function Favorites() {
  const { back, favorites } = useDashboard();
  return <Page title="Favorite Teams" back={back} compact>
    {favorites.map(number => <TeamRow key={number} number={number} />)}
    {!favorites.length && <Message empty="No favorite teams" />}
  </Page>;
}
