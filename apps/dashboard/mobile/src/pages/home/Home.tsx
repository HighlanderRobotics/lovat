import { HomeTeamCard,HomeMessage,HomeMatchCard,HomeContent,Heading,homeLayout } from '../../components/home/HomeContent';
import { useState } from 'react';
import { Pressable,StyleSheet,View } from 'react-native';
import { Card,Icon as MagnoliaIcon,IconButton as MagnoliaIconButton,Text as MagnoliaText } from '@highlanderrobotics/magnolia-react-native/v2';
import { Image } from 'expo-image';
import { IconButton,Search,colors,styles } from '../../components/ui';
import { teamSearch,useDashboard } from '../../lib/navigation/navigation';
import { homeMatchCards } from '../../features/home/home-matches';

const homeSearchButton = { alignSelf: 'center' } as const;
const avatarTint = '#aba7b0';

export function Home() {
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
  const hasBridge = !!event && (event.key.includes('casnf') || /san francisco/i.test(event.name + ' ' + (event.location ?? '')));
  const trackerLabel = matchTracker?.active ? 'Stop tracking' : 'Track next match';
  return <View style={styles.fill} testID="dashboard-home">
    <View style={[styles.topbar, { height: 52, paddingHorizontal: 13, gap: 8 }]}>
      {search ? <>
        <Search header autoFocus value={query} onChange={setQuery} placeholder="Search teams" />
        <IconButton label="Close search" icon="Close" onPress={() => { setSearch(false); setQuery(''); }} />
      </> : <>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => go({ name: 'settings' })}
          style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.72 : 1 })}>
          <View testID="home-account-avatar" style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1,
            borderColor: '#6b6870', backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' }}>
            {initials ? <MagnoliaText style={{ color: avatarTint, fontSize: 13, fontWeight: '600' }}>{initials}</MagnoliaText> : <MagnoliaIcon name="user" size={20} color={avatarTint} />}
          </View>
        </Pressable>
        <MagnoliaText style={[styles.title, { color: colors.accent, fontSize: 30, lineHeight: 38, fontWeight: '600' }]}>Lovat</MagnoliaText>
        <MagnoliaIconButton label="Search teams" variant="tertiary" style={homeSearchButton}
          icon={<MagnoliaIcon name="search" />} onPress={() => setSearch(true)} />
      </>}
    </View>
    <HomeContent refreshing={scheduleState.loading && !!matches.length} refresh={refresh}>
      {searching ? <>
        {results.map(team => <HomeTeamCard key={team.number} number={team.number} />)}
        {!results.length && <HomeMessage {...rosterState} retry={rosterState.reload}
          empty={event ? 'No matching teams' : 'Choose a tournament to search its teams'} />}
      </> : <>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose tournament" accessibilityHint={event?.name}
          onPress={() => go({ name: 'events' })}>
          <Card style={homeLayout.hero}>
            {hasBridge && <View pointerEvents="none" style={[StyleSheet.absoluteFill, homeLayout.photoMask]}>
              {/* Same locally bundled photo and top-anchored crop as mobile Figma. */}
              <Image testID="home-tournament-photo" source={require('../../../assets/home/event-san-francisco.jpg')}
                accessible={false} style={homeLayout.photo} contentFit="fill" />
            </View>}
            <MagnoliaText testID="home-tournament-name" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} ellipsizeMode="tail"
              style={homeLayout.tournamentName}>{event?.name ?? 'Choose tournament'}</MagnoliaText>
          </Card>
        </Pressable>
        <View style={homeLayout.section}>
          <View style={homeLayout.headingRow}>
            <Heading label="Matches" open={() => go({ name: 'schedule' })} />
            {matchTracker && (matchTracker.canStart || matchTracker.active) &&
              <MagnoliaIconButton label={trackerLabel} variant="tertiary" size="medium" loading={matchTracker.busy}
                icon={<MagnoliaIcon name={matchTracker.active ? 'x' : 'bell'} size={20} />}
                accessibilityState={{ selected: matchTracker.active }} onPress={() => void matchTracker.toggle()} />}
          </View>
          <View style={{ gap: 14 }}>
            {shownMatches.map(({ match, label }) => <HomeMatchCard key={match.key} match={match} label={label} />)}
            {!shownMatches.length && <HomeMessage {...scheduleState} retry={scheduleState.reload}
              empty={event ? 'No scheduled matches' : 'Choose a tournament to see matches'} />}
          </View>
        </View>
        <View style={homeLayout.section}>
          <Heading label="Teams" open={() => go({ name: 'rankings' })} />
          {top.length ? <View style={homeLayout.teamGrid}>
            {top.map(number => <HomeTeamCard key={number} number={number} compact rank />)}
          </View> : <HomeMessage loading={rosterState.loading || rankingsState.loading}
            error={rosterState.error ?? rankingsState.error} retry={refreshTeams}
            empty={event ? 'No teams at this tournament' : 'Choose a tournament to see teams'} />}
        </View>
      </>}
    </HomeContent>
  </View>;
}
