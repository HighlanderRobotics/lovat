

import { type Prediction } from '../../features/strategy/prediction-data';

import { Card,Text as MagnoliaText } from '@highlanderrobotics/magnolia-react-native/v2';
import { Pressable,View,type ViewStyle } from 'react-native';
import { TeamLogo,colors,styles } from '../ui';

import { type Team,type Match } from '../../lib/api';





import { MatchScorebug } from '../competition/MatchDetailScoreboard';
import { officialScoreboard } from '../../features/competition/match-detail-scoreboard';

import { TeamTint } from '../TeamTint';


export function ScoreBar({ prediction, match, loading }: { prediction?: Prediction; match?: Match; loading?: boolean }) {
  const official = match ? officialScoreboard(match) : undefined;
  const state = match?.phase === 'Completed' ? 'final' : match?.phase === 'In progress' ? 'live' : match ? 'scheduled' : undefined;
  const projected = state !== 'final' && official?.red.score == null && official?.blue.score == null;
  return <MatchScorebug state={state} projected={projected} loading={projected && loading}
    red={projected ? prediction?.redAlliance.totalPoints : official?.red.score}
    blue={projected ? prediction?.blueAlliance.totalPoints : official?.blue.score}
    redChance={prediction?.redWinning} blueChance={prediction?.blueWinning}
    rankingBonuses={official?.showBonuses ? { red: official.red.bonuses, blue: official.blue.bonuses } : undefined} />;
}

export function StrategyTeamCard({ team, detail, subtitle, onPress, style, compact = false, own = false, station }: {
  team?: Team; detail?: string; subtitle?: string; onPress: () => void; style?: ViewStyle; compact?: boolean; own?: boolean; station?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={team ? 'Team ' + team.number : 'Choose team'}
    accessibilityHint={[station, team?.name].filter(Boolean).join(' · ') || undefined} onPress={onPress} style={style} testID={compact ? 'strategy-lineup-team' : undefined}>
    <Card style={{ minHeight: compact ? 52 : 48, flexDirection: 'row', alignItems: 'center', gap: compact ? 6 : 8,
      paddingVertical: 6, paddingHorizontal: 6, borderRadius: 7, borderColor: own ? colors.accent : colors.border,
      backgroundColor: colors.panel, overflow: 'hidden' }}>
      {team ? <>
        <TeamTint number={team.number} flat />
        <TeamLogo team={team} size={compact ? 32 : 34} />
        <View style={styles.flexText}>
          <MagnoliaText style={{ color: colors.text, fontSize: 16, lineHeight: 19, fontWeight: '500' }}>{team.number}</MagnoliaText>
          {!!(subtitle ?? team.name) && <MagnoliaText numberOfLines={1} style={{ color: colors.text, fontSize: 10, lineHeight: 14 }}>
            {subtitle ?? team.name}
          </MagnoliaText>}
        </View>
        {!!detail && <MagnoliaText style={{ color: colors.text, fontSize: 18, lineHeight: 22 }}>{detail}</MagnoliaText>}
      </> : <MagnoliaText numberOfLines={1} style={[styles.caption, { textAlign: 'center', flex: 1 }]}>{station ?? 'Choose team'}</MagnoliaText>}
    </Card>
  </Pressable>;
}
