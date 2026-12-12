import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Button, Icon, IconButton, MatchCard, Message, Page, Row, Search, TeamLogo, colors, styles } from '../components/ui';
import { request, type Event } from '../lib/api';
import { useLoad } from '../lib/load';
import { teamSearch, useDashboard } from '../lib/navigation';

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
  const top = [...new Set([...favorites, ...standings.map(row => row.number), ...roster.keys()])].slice(0, 4);
  return <View style={styles.fill}>
    <View style={styles.topbar}>
      <IconButton label="Settings" icon="◉" onPress={() => go({ name: 'settings' })} />
      <Text style={[styles.title, { color: colors.accent, fontSize: 24, fontWeight: '600' }]}>Lovat</Text>
      <IconButton label={search ? 'Close search' : 'Search teams'} icon={search ? '×' : 'Search'} onPress={() => { setSearch(!search); setQuery(''); }} />
    </View>
    <HomeContent refreshing={scheduleState.loading && !!matches.length} refresh={() => { scheduleState.reload(); rosterState.reload(); }}>
      {search && <Search placeholder="Search teams" autoFocus value={query} onChange={setQuery} />}
      {search && !!query.trim() && <>
        {teamSearch(roster.values(), query).slice(0, 8).map(team => <TeamRow key={team.number} number={team.number} />)}
        <Message loading={rosterState.loading} empty={!rosterState.loading && !teamSearch(roster.values(), query).length ? 'No matching teams' : undefined} />
      </>}
      {(!search || !query.trim()) && <>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose tournament" onPress={() => go({ name: 'events' })} style={{ height: 166, borderRadius: 8, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: colors.panel }}>
          {event?.key === '2026casnf' && <Image source={require('../../assets/event-san-francisco.png')} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />}
          <Text style={[styles.text, { padding: 10, backgroundColor: '#181818b8' }]} numberOfLines={1}>{event?.name ?? 'Choose tournament'}</Text>
        </Pressable>
        <Heading label="Matches" open={() => go({ name: 'schedule' })} />
        {shownMatches.map(match => <MatchCard key={match.key} match={match} names={roster} compact onPress={() => go({ name: 'match', key: match.key })} />)}
        {!shownMatches.length && <Message {...scheduleState} retry={scheduleState.reload} empty={event && !scheduleState.loading ? 'No scheduled matches' : undefined} />}
        <Heading label="Teams" open={() => go({ name: 'rankings' })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {top.map(number => {
            const team = roster.get(number) ?? { number, name: '' };
            return <Pressable key={number} accessibilityRole="button" onPress={() => go({ name: 'team', number })} style={[styles.card, { width: '48.9%', flexDirection: 'row', alignItems: 'center', gap: 7, padding: 6 }]}>
              <TeamLogo team={team} />
              <View style={styles.flexText}>
                <Text style={styles.text}>{number}</Text>
                <Text style={styles.caption} numberOfLines={1}>{team.name}</Text>
              </View>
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
  return <Pressable accessibilityRole="button" onPress={open} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
    <Text style={styles.section}>{label}</Text><Icon name="Chevron" />
  </Pressable>;
}

export function Settings() {
  const { event, profile, go, back, signOut } = useDashboard();
  return <Page title="Settings" back={back}>
    <Row card title={profile.username ?? profile.email} subtitle="Profile" onPress={() => go({ name: 'profile' })} />
    <Row card title="Data Source" subtitle={event?.name} onPress={() => go({ name: 'events' })} />
    <Row card title="Favorite Teams" onPress={() => go({ name: 'favorites' })} />
    <Button label="Sign Out" onPress={signOut} secondary />
  </Page>;
}

export function ProfilePage() {
  const { profile, back } = useDashboard();
  const roles = { ANALYST: 'Member', SCOUTING_LEAD: 'Admin' };
  return <Page title="Profile" back={back}>
    <Row card title={profile.username ?? profile.email} subtitle={profile.email} />
    {profile.team && <Row card title={profile.team.team.name} subtitle={String(profile.team.team.number)} detail={profile.role ? roles[profile.role] : undefined} leading={<TeamLogo team={profile.team.team} />} />}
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
