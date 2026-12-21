import { type ReactNode } from 'react';
import { Pressable,RefreshControl,ScrollView,StyleSheet,View } from 'react-native';
import { Button as MagnoliaButton,Card,Icon as MagnoliaIcon,Text as MagnoliaText } from '@highlanderrobotics/magnolia-react-native/v2';

import { MatchCard,Message,TeamLogo,colors,styles } from '../ui';
import type { Match } from '../../lib/api';
import { useDashboard } from '../../lib/navigation/navigation';
import { MatchDetailScoreboard } from '../competition/MatchDetailScoreboard';
import { useMatchPrediction } from '../../features/strategy/useMatchPrediction';

import { TeamTint } from '../TeamTint';
export function HomeTeamCard({ number, compact, rank }: { number: number; compact?: boolean; rank?: boolean }) {
  const { standings, roster, go } = useDashboard();
  const team = roster.get(number) ?? { number, name: '' };
  const standing = rank ? standings.find(row => row.number === number) : undefined;
  return <Pressable accessibilityRole="button" accessibilityLabel={[number, team.name].filter(Boolean).join(' ')}
    onPress={() => go({ name: 'team', number })} style={compact ? homeLayout.teamTile : undefined}>
    <Card style={homeLayout.teamCard}>
      <TeamTint number={number} />
      <TeamLogo team={team} />
      <View style={styles.flexText}>
        <MagnoliaText style={styles.text}>{number}</MagnoliaText>
        <MagnoliaText style={[styles.caption, compact && { fontSize: 10 }]} numberOfLines={1}>
          {standing?.rankingPoints != null && standing.matchesPlayed != null ? standing.rankingPoints + ' RP / ' + standing.matchesPlayed + ' QM' : team.name}
        </MagnoliaText>
      </View>
      {standing?.rank != null && <MagnoliaText style={homeLayout.leaderRank}>{standing.rank}</MagnoliaText>}
    </Card>
  </Pressable>;
}

export function HomeMessage({ loading, error, empty, retry }: { loading?: boolean; error?: string; empty?: string; retry: () => void }) {
  if (loading) return <Message loading />;
  if (!error && !empty) return null;
  return <Card style={{ alignItems: 'flex-start' }}>
    <MagnoliaText accessibilityRole={error ? 'alert' : 'text'} style={styles.caption}>{error ?? empty}</MagnoliaText>
    {!!error && <MagnoliaButton variant="secondary" size="medium" onPress={retry}>Retry</MagnoliaButton>}
  </Card>;
}

export function HomeMatchCard({ match, label }: { match: Match; label: string }) {
  const { roster, go } = useDashboard();
  const prediction = useMatchPrediction(match);
  const openMatch = () => go({ name: 'match', key: match.key });
  return <MatchCard home match={match} names={roster} badge={label}
      scoreboard={<MatchDetailScoreboard match={match} estimate={prediction.data} loading={prediction.loading} embedded />}
      onPress={openMatch} onTeam={number => {
        if (Number.isSafeInteger(number) && number > 0) go({ name: 'team', number });
        else openMatch();
      }} />;
}

export function HomeContent({ children, refreshing, refresh }: { children: ReactNode; refreshing: boolean; refresh: () => void }) {
  return <ScrollView testID="dashboard-home-scroll" style={homeLayout.scroll} contentInsetAdjustmentBehavior="never"
    automaticallyAdjustContentInsets={false} keyboardShouldPersistTaps="handled" contentContainerStyle={homeLayout.content}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}>{children}</ScrollView>;
}

export function Heading({ label, open }: { label: string; open: () => void }) {
  return <Pressable accessibilityRole="button" onPress={open}
    style={homeLayout.sectionLink}>
    <MagnoliaText style={styles.section}>{label}</MagnoliaText><MagnoliaIcon name="chevron-right" size={16} />
  </Pressable>;
}

export const homeLayout = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 26, paddingTop: 10, paddingBottom: 26, gap: 10 },
  hero: { height: 186, justifyContent: 'flex-end', borderWidth: 0, borderRadius: 7, paddingHorizontal: 13, paddingBottom: 8,
    overflow: 'hidden', backgroundColor: colors.panel },
  photoMask: { overflow: 'hidden', opacity: 0.7 },
  photo: { position: 'absolute', width: '154.47%', height: '188.17%', left: '-23.3%', top: '-6.5%' },
  tournamentName: { color: colors.text, fontSize: 20, lineHeight: 32, fontWeight: '500',
    textShadowColor: '#000a', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } },
  section: { gap: 8 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLink: { flex: 1, minHeight: 32, flexDirection: 'row', gap: 4, alignItems: 'center' },
  teamGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  teamTile: { flexBasis: '46%', flexGrow: 1, minWidth: 0 },
  teamCard: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 6, borderRadius: 7, overflow: 'hidden', minHeight: 53 },
  leaderRank: { color: colors.text, fontSize: 24, lineHeight: 30, fontWeight: '500', minWidth: 22, textAlign: 'center' },
});
