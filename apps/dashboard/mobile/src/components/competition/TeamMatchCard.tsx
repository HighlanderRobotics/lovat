import { Card, Text } from '@highlanderrobotics/magnolia-react-native/v2';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Match, Team } from '../../lib/api';
import { officialScoreboard, rankingBonusNames } from '../../features/competition/match-detail-scoreboard';
import type { MatchScores } from '../../features/home/home-matches';
import { Icon, colors, styles } from '../ui';

const sides = ['blue', 'red'] as const;
const earnedIcons = {
  blue: require('../../../assets/competition/rp-earned-blue.svg'),
  red: require('../../../assets/competition/rp-earned-red.svg'),
};
const unearnedIcon = require('../../../assets/competition/rp-unearned.svg');

/** Native port of the Tauri Team Lookup Matches card, shared with Home. */
export function TeamMatchCard({ match, names, badge, selectedTeam, prediction, loading, onPress, onTeam }: {
  match: Match; names: Map<number, Team>; badge?: string; selectedTeam?: number;
  prediction?: MatchScores; loading?: boolean; onPress: () => void; onTeam: (number: number) => void;
}) {
  const official = officialScoreboard(match);
  const hasForecast = match.phase !== 'Completed' && official.blue.score == null && official.red.score == null;
  const predicted = hasForecast && (prediction?.blue != null || prediction?.red != null);
  const status = badge ?? (match.scouted ? 'Scouted' : match.phase === 'Completed' ? 'Final' : match.phase);
  return <View testID="dashboard-match-card">
    <Card style={cardStyles.card}>
      <Pressable onPress={onPress} accessibilityRole="button" testID="match-card-heading" style={cardStyles.heading}>
        <Text style={cardStyles.title} numberOfLines={1}>{match.label}</Text>
        <Text style={styles.badge} numberOfLines={1}>{status.toUpperCase()}</Text>
        <View style={styles.flexText} />
        <Icon name={match.phase === 'Upcoming' ? 'MatchPrediction' : 'MatchChevron'} size={24} />
      </Pressable>
      {sides.map(side => {
        const score = predicted ? prediction?.[side] : official[side].score;
        const value = score == null ? '—' : String(Math.round(score));
        const bonuses = official[side].bonuses;
        const sideName = side === 'red' ? 'Red' : 'Blue';
        return <View key={side} testID={'match-card-alliance-' + side} style={[cardStyles.alliance, { backgroundColor: colors[side] }]}>
          <View style={cardStyles.teams} testID={'match-card-teams-' + side}>
            {match[side].map((slot, index) => {
              const name = names.get(slot.number)?.name;
              const textAlign = index === 1 ? 'center' : index === 2 ? 'right' : 'left';
              return <Pressable key={index} accessibilityRole="button" accessibilityLabel={[slot.number, name].filter(Boolean).join(', ')}
                style={cardStyles.team} onPress={() => slot.number > 0 && slot.number !== selectedTeam ? onTeam(slot.number) : onPress()}>
                <Text style={[cardStyles.number, { textAlign }, slot.number === selectedTeam && cardStyles.selected]}>{slot.number}</Text>
                <Text style={[cardStyles.name, { textAlign }]} numberOfLines={1}>{name || 'Team'}</Text>
              </Pressable>;
            })}
          </View>
          <View testID={'match-card-right-score-' + side} style={cardStyles.score}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[cardStyles.value, official.winner === side && cardStyles.winner]}
              accessibilityLabel={sideName + (predicted ? ' predicted score: ' : ' official score: ') + (score == null ? 'unavailable' : value)}>
              {value}
            </Text>
            {bonuses && <View style={cardStyles.bonuses}>
              {bonuses.map((earned, index) => <Image key={rankingBonusNames[index]} accessible accessibilityRole="image"
                accessibilityLabel={sideName + ' ' + rankingBonusNames[index] + ': ' + (earned ? 'earned' : 'not earned')}
                source={earned ? earnedIcons[side] : unearnedIcon} style={cardStyles.bonus} />)}
            </View>}
            {predicted && score != null && <Text style={cardStyles.note}>Predicted</Text>}
            {side === 'blue' && hasForecast && loading && !predicted &&
              <Text style={cardStyles.note} accessibilityLabel="Loading prediction…">Loading</Text>}
          </View>
        </View>;
      })}
    </Card>
  </View>;
}

const cardStyles = StyleSheet.create({
  card: { borderRadius: 7, borderWidth: 0, padding: 0, gap: 0, backgroundColor: colors.panel, overflow: 'hidden' },
  heading: { minHeight: 44, flexDirection: 'row', gap: 7, alignItems: 'center', paddingHorizontal: 10 },
  title: { color: colors.text, fontSize: 14, lineHeight: 21, fontWeight: '500', flexShrink: 1 },
  alliance: { flexDirection: 'row', minHeight: 42 },
  teams: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 7 },
  team: { flex: 1, minWidth: 0, gap: 2 },
  number: { color: colors.text, fontSize: 16, lineHeight: 17, fontVariant: ['tabular-nums'] },
  selected: { textDecorationLine: 'underline' },
  name: { color: '#ffffffb3', fontSize: 8, lineHeight: 11, fontWeight: '700' },
  score: { width: 47, justifyContent: 'center', alignItems: 'center', borderLeftWidth: 1, borderLeftColor: '#ffffff24' },
  value: { color: colors.text, fontSize: 18, lineHeight: 20, fontVariant: ['tabular-nums'] },
  winner: { fontWeight: '700' },
  note: { color: '#ffffffb3', fontSize: 8, lineHeight: 10 },
  bonuses: { flexDirection: 'row', gap: 3 },
  bonus: { width: 8, height: 8 },
});
