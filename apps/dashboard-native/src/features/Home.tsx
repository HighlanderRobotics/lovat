import { useState, type ReactNode } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button as MagnoliaButton, Card, Icon as MagnoliaIcon, IconButton as MagnoliaIconButton, MagnoliaProvider, Text as MagnoliaText } from '@highlanderrobotics/magnolia-react-native/v2';
import { Image } from 'expo-image';
import { Button, IconButton, MatchCard, Message, Page, Row, Search, TeamLogo, colors, styles } from '../components/ui';
import { request, type Event, type Match } from '../lib/api';
import { useLoad } from '../lib/load';
import { useCatalogPage } from '../lib/useCatalogPage';
import { teamSearch, useDashboard } from '../lib/navigation';
import { AccountAvatar, LogoutDialog } from './AccountSettings';
import { loadSourceRules } from './SourceSettings';
import { describeSources } from './source-rules';
import { homeMatchCards } from './home-matches';
import { useMatchPrediction } from './useMatchPrediction';

export function TeamRow({ number, detail, onPress }: { number: number; detail?: string; onPress?: () => void }) {
  const { roster, go } = useDashboard();
  const team = roster.get(number) ?? { number, name: '' };
  return <Row title={String(number)} subtitle={team.name} detail={detail} leading={<TeamLogo team={team} />} card onPress={onPress ?? (() => go({ name: 'team', number }))} />;
}

export function Home() {
  const fontFamily = Platform.OS === 'ios' ? 'System' : Platform.OS === 'android' ? 'sans-serif' : 'system-ui';
  return <MagnoliaProvider mode="dark" fontFamily={fontFamily}><HomeScreen /></MagnoliaProvider>;
}

function HomeScreen() {
  const { event, profile, roster, standings, matches, favorites, scheduleState, rosterState, rankingsState, go, matchTracker } = useDashboard();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState(false);
  const teamNumber = profile.team?.team?.number;
  const shownMatches = homeMatchCards(matches, teamNumber);
  const name = profile.username || profile.email || '';
  const initials = name.trim().split(/[ @]+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');
  const top = [...new Set([...favorites, ...standings.map(row => row.number), ...roster.keys()])].slice(0, 4);
  const searching = search && !!query.trim();
  const results = searching ? teamSearch(roster.values(), query).slice(0, 8) : [];
  const refreshTeams = () => { rosterState.reload(); rankingsState.reload(); };
  const refresh = () => { scheduleState.reload(); refreshTeams(); };
  const trackerLabel = matchTracker?.active ? 'Stop tracking' : 'Track next match';
  return <View style={styles.fill} testID="dashboard-home">
    <View style={[styles.topbar, { paddingHorizontal: 16, gap: 8 }]}>
      {search ? <>
        <Search header autoFocus value={query} onChange={setQuery} placeholder="Search teams" />
        <IconButton label="Close search" icon="Close" onPress={() => { setSearch(false); setQuery(''); }} />
      </> : <>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => go({ name: 'settings' })}
          style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.72 : 1 })}>
          <View testID="home-account-avatar" style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1,
            borderColor: '#858189', backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' }}>
            {initials ? <MagnoliaText style={{ fontSize: 13, fontWeight: '600' }}>{initials}</MagnoliaText> : <MagnoliaIcon name="user" size={20} />}
          </View>
        </Pressable>
        <MagnoliaText style={[styles.title, { color: colors.accent, fontSize: 30, lineHeight: 38, fontWeight: '600' }]}>Lovat</MagnoliaText>
        <MagnoliaIconButton label="Search teams" variant="tertiary"
          icon={<MagnoliaIcon name="search" />} onPress={() => setSearch(true)} />
      </>}
    </View>
    <HomeContent refreshing={scheduleState.loading && !!matches.length} refresh={refresh}>
      {searching ? <>
        {results.map(team => <HomeTeamCard key={team.number} number={team.number} />)}
        {!results.length && <HomeMessage {...rosterState} retry={rosterState.reload}
          empty={event ? 'No matching teams' : 'Choose a tournament to search its teams'} />}
      </> : <>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose tournament" onPress={() => go({ name: 'events' })}>
          <Card style={{ height: 182, padding: 0, overflow: 'hidden', justifyContent: 'flex-end' }}>
            {event?.key === '2026casnf' && <Image source={require('../../assets/event-san-francisco.jpg')}
              accessible={false} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />}
            <View style={{ padding: 11, backgroundColor: '#1818184a', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MagnoliaText testID="home-tournament-name" style={[styles.text, styles.flexText, { fontSize: 16, lineHeight: 21, fontWeight: '600' }]}>{event?.name ?? 'Choose tournament'}</MagnoliaText>
              <MagnoliaIcon name="chevron-right" />
            </View>
          </Card>
        </Pressable>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <Heading label="Matches" open={() => go({ name: 'schedule' })} />
          {matchTracker && (matchTracker.canStart || matchTracker.active) &&
            <MagnoliaButton variant="secondary" size="medium" loading={matchTracker.busy} accessibilityLabel={trackerLabel}
              accessibilityState={{ selected: matchTracker.active }} onPress={() => void matchTracker.toggle()}>{trackerLabel}</MagnoliaButton>}
        </View>
        {shownMatches.map(({ match, label }) => <HomeMatchCard key={match.key} match={match} label={label} />)}
        {!shownMatches.length && <HomeMessage {...scheduleState} retry={scheduleState.reload}
          empty={event ? 'No scheduled matches' : 'Choose a tournament to see matches'} />}
        <Heading label="Teams" open={() => go({ name: 'rankings' })} />
        {top.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {top.map(number => <HomeTeamCard key={number} number={number} compact rank />)}
        </View> : <HomeMessage loading={rosterState.loading || rankingsState.loading}
          error={rosterState.error ?? rankingsState.error} retry={refreshTeams}
          empty={event ? 'No teams at this tournament' : 'Choose a tournament to see teams'} />}
      </>}
    </HomeContent>
  </View>;
}

function HomeTeamCard({ number, compact, rank }: { number: number; compact?: boolean; rank?: boolean }) {
  const { standings, roster, go } = useDashboard();
  const team = roster.get(number) ?? { number, name: '' };
  const standing = rank ? standings.find(row => row.number === number) : undefined;
  return <Pressable accessibilityRole="button" accessibilityLabel={[number, team.name].filter(Boolean).join(' ')}
    onPress={() => go({ name: 'team', number })} style={compact ? { width: '48.9%' } : undefined}>
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 7, padding: 7 }}>
      <TeamLogo team={team} />
      <View style={styles.flexText}>
        <MagnoliaText style={styles.text}>{number}</MagnoliaText>
        <MagnoliaText style={[styles.caption, compact && { fontSize: 10 }]} numberOfLines={1}>
          {standing?.rankingPoints != null && standing.matchesPlayed != null ? standing.rankingPoints + ' RP / ' + standing.matchesPlayed + ' QM' : team.name}
        </MagnoliaText>
      </View>
      {standing?.rank != null && <MagnoliaText style={styles.section}>{standing.rank}</MagnoliaText>}
    </Card>
  </Pressable>;
}

function HomeMessage({ loading, error, empty, retry }: { loading?: boolean; error?: string; empty?: string; retry: () => void }) {
  if (loading) return <Message loading />;
  if (!error && !empty) return null;
  return <Card style={{ alignItems: 'flex-start' }}>
    <MagnoliaText accessibilityRole={error ? 'alert' : 'text'} style={styles.caption}>{error ?? empty}</MagnoliaText>
    {!!error && <MagnoliaButton variant="secondary" size="medium" onPress={retry}>Retry</MagnoliaButton>}
  </Card>;
}

function HomeMatchCard({ match, label }: { match: Match; label: string }) {
  const { roster, go } = useDashboard();
  const result = useMatchPrediction(match);
  const openMatch = () => go({ name: 'match', key: match.key });
  return <Card style={{ padding: 0, overflow: 'hidden' }}>
    <MatchCard match={match} names={roster} compact badge={label} showScores estimatedScores={result.data}
      onPress={openMatch} onTeam={number => {
        if (Number.isSafeInteger(number) && number > 0) go({ name: 'team', number });
        else openMatch();
      }} />
  </Card>;
}

function HomeContent({ children, refreshing, refresh }: { children: ReactNode; refreshing: boolean; refresh: () => void }) {
  return <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingTop: 4, gap: 6 }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}>{children}</ScrollView>;
}

function Heading({ label, open }: { label: string; open: () => void }) {
  return <Pressable accessibilityRole="button" onPress={open}
    style={{ minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
    <MagnoliaText style={styles.section}>{label}</MagnoliaText><MagnoliaIcon name="chevron-right" size={16} />
  </Pressable>;
}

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
    <Row card title="Favorite Teams" onPress={() => go({ name: 'favorites' })} />
    <Row card title="Log out" onPress={() => setLogout(true)} />
    {logout && <LogoutDialog close={() => setLogout(false)} />}
  </Page>;
}

export function Events() {
  const { back, pickEvent, event } = useDashboard();
  const pageSize = 40;
  const { query, setQuery, filter, offset, setOffset, filtering, key } = useCatalogPage();
  const catalog = useLoad(key, signal => request<{ tournaments: Event[]; count: number }>(
    '/v1/manager/tournaments?' + new URLSearchParams({ take: String(pageSize), skip: String(offset), filter }), { signal }));
  const data = filtering ? undefined : catalog.data;
  return <Page title="Data Source" back={back} compact>
    <Search value={query} onChange={setQuery} placeholder="Search tournaments" />
    <Message {...catalog} loading={filtering || catalog.loading} retry={catalog.reload}
      empty={data && !data.tournaments.length ? 'No tournaments found' : undefined} />
    {data?.tournaments.map(row => <Row key={row.key} card title={row.name} subtitle={row.location} detail={row.key === event?.key ? '✓' : undefined} onPress={() => pickEvent(row)} />)}
    {!filtering && offset > 0 && <Button label="Previous" secondary onPress={() => setOffset(offset - pageSize)} />}
    {(data?.count ?? 0) > offset + pageSize && <Button label="Next" secondary onPress={() => setOffset(offset + pageSize)} />}
  </Page>;
}

export function Favorites() {
  const { back, favorites } = useDashboard();
  return <Page title="Favorite Teams" back={back} compact>
    {favorites.map(number => <TeamRow key={number} number={number} />)}
    {!favorites.length && <Message empty="No favorite teams" />}
  </Page>;
}
