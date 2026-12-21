import { Text } from '@highlanderrobotics/magnolia-react-native/v2';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Match } from '../../lib/api';
import type { MatchEstimate } from '../../features/strategy/useMatchPrediction';
import { colors } from '../ui';
import { officialScoreboard, rankingBonusNames } from '../../features/competition/match-detail-scoreboard';

type Side = 'red' | 'blue';
type Score = number | null | undefined;
type MatchState = 'final' | 'live' | 'scheduled';
type RankingBonuses = Record<Side, boolean[] | null>;

const allianceName = (side: Side) => side === 'red' ? 'Red' : 'Blue';
const earnedTint = { red: '#e59c9b', blue: '#9ba6e5' } as const;
const percent = (value?: number | null) => value != null && value >= 0 && value <= 1 ? Math.round(value * 100) + '%' : null;

export function MatchDetailScoreboard({ match, estimate, loading, embedded }: {
  match: Match; estimate?: MatchEstimate; loading?: boolean; embedded?: boolean;
}) {
  const official = officialScoreboard(match);
  const state = match.phase === 'Completed' ? 'final' : match.phase === 'In progress' ? 'live' : 'scheduled';
  const forecast = state !== 'final' && official.red.score === null && official.blue.score === null;
  return <MatchScorebug state={state} projected={forecast} embedded={embedded}
    red={forecast ? estimate?.red : official.red.score} blue={forecast ? estimate?.blue : official.blue.score}
    redChance={forecast ? estimate?.redChance : undefined}
    blueChance={forecast && estimate?.redChance != null ? 1 - estimate.redChance : undefined}
    loading={forecast && loading}
    rankingBonuses={official.showBonuses ? { red: official.red.bonuses, blue: official.blue.bonuses } : undefined} />;
}

/** Mobile match detail and strategy use the same Magnolia scorebug in each score state. */
export function MatchScorebug({ red, blue, state, projected = false, redChance, blueChance, loading, rankingBonuses, embedded = false }: {
  red?: Score; blue?: Score; state?: MatchState; projected?: boolean;
  redChance?: number | null; blueChance?: number | null; loading?: boolean; rankingBonuses?: RankingBonuses; embedded?: boolean;
}) {
  const redPercent = projected ? percent(redChance) : null;
  const bluePercent = projected ? percent(blueChance) : null;
  const redShare = redPercent !== null ? redChance! : bluePercent !== null ? 1 - blueChance! : null;
  const displayedRed = projected && red != null ? Math.round(red) : red;
  const displayedBlue = projected && blue != null ? Math.round(blue) : blue;
  const hasScore = displayedRed != null || displayedBlue != null;
  const leader = (projected || state === 'final') && displayedRed != null && displayedBlue != null && displayedRed !== displayedBlue
    ? displayedRed > displayedBlue ? 'red' : 'blue' : null;
  const predictionStatus = projected ? (hasScore ? 'Predicted' : loading ? 'Loading prediction…' : 'Prediction unavailable') : null;
  const caption = state === 'live' && !embedded ? ['LIVE', predictionStatus].filter(Boolean).join(' · ') : predictionStatus;
  const score = (side: Side, value: Score) => <Text numberOfLines={1} adjustsFontSizeToFit
    style={[scoreStyles.score, scoreStyles[side], leader === side && scoreStyles.leader]}
    accessibilityLabel={allianceName(side) + (projected ? ' predicted score' : ' official score') + ': ' + (value ?? 'unavailable')}
    accessibilityHint={state ? state.toUpperCase() : undefined}>
    {value ?? '—'}
  </Text>;

  return <View style={[scoreStyles.bar, redShare !== null && scoreStyles.forecast, embedded && scoreStyles.embedded]}
    testID={(embedded ? 'match-card-score-' : 'match-scorebug-') + (state ?? 'forecast')}>
    {redShare !== null && <View pointerEvents="none" style={scoreStyles.fill}
      importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[scoreStyles.redFill, { flex: redShare }]} />
      <View style={[scoreStyles.blueFill, { flex: 1 - redShare }]} />
    </View>}
    <View style={[scoreStyles.edge, scoreStyles.left, rankingBonuses && redPercent === null && scoreStyles.bonusLeft]}>
      {redPercent !== null ? <Text style={scoreStyles.score} numberOfLines={1} adjustsFontSizeToFit
        accessibilityLabel={'Red win chance ' + redPercent}>{redPercent}</Text>
        : rankingBonuses && <Bonuses side="red" flags={rankingBonuses.red} />}
    </View>
    <View style={scoreStyles.middle}>
      <View style={scoreStyles.scoreRow}>
        {score('red', displayedRed)}
        <Text style={scoreStyles.score} importantForAccessibility="no" accessibilityElementsHidden>-</Text>
        {score('blue', displayedBlue)}
      </View>
      {caption && <Text style={scoreStyles.caption} numberOfLines={1} adjustsFontSizeToFit>{caption}</Text>}
    </View>
    <View style={[scoreStyles.edge, scoreStyles.right, rankingBonuses && bluePercent === null && scoreStyles.bonusRight]}>
      {bluePercent !== null ? <Text style={scoreStyles.score} numberOfLines={1} adjustsFontSizeToFit
        accessibilityLabel={'Blue win chance ' + bluePercent}>{bluePercent}</Text>
        : rankingBonuses && <Bonuses side="blue" flags={rankingBonuses.blue} />}
    </View>
  </View>;
}

function Bonuses({ side, flags }: { side: Side; flags: boolean[] | null }) {
  const tint = earnedTint[side];
  if (!flags) return <Text style={scoreStyles.unknown} accessibilityLabel={allianceName(side) + ' ranking bonuses unavailable'}>—</Text>;
  return <View style={scoreStyles.bonuses}>
    {flags.map((earned, i) => <View key={rankingBonusNames[i]} accessible accessibilityRole="image"
      accessibilityLabel={allianceName(side) + ' ' + rankingBonusNames[i] + ': ' + (earned ? 'earned' : 'not earned')}
      style={[scoreStyles.bonus, earned && { borderColor: tint, backgroundColor: tint }]}>
      {earned && <Svg width={9} height={9} viewBox="0 0 8 8" accessible={false}>
        <Path d="m1.5 4 1.7 1.7L6.5 2.5" stroke={colors.panel} strokeWidth={1.25}
          strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>}
    </View>)}
  </View>;
}

const scoreStyles = StyleSheet.create({
  bar: {
    backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: 7, overflow: 'hidden',
    // The scorebug extends 2.5 points beyond the 26-point Magnolia content grid.
    marginHorizontal: -2.5, flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 18, paddingVertical: 3, minHeight: 41,
  },
  forecast: { borderColor: '#6e6e6e' },
  embedded: { marginHorizontal: 0, borderWidth: 0, borderRadius: 0 },
  fill: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  redFill: { backgroundColor: colors.red },
  blueFill: { backgroundColor: colors.blue },
  edge: { flex: 1, minWidth: 56, justifyContent: 'center' },
  left: { alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  bonusLeft: { paddingLeft: 3 },
  bonusRight: { marginRight: -2 },
  middle: { flex: 2, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  score: {
    color: '#f5f5f5', fontSize: 20, lineHeight: 21, fontWeight: '500', fontVariant: ['tabular-nums'],
    includeFontPadding: false, flexShrink: 1,
  },
  red: { textAlign: 'right' },
  blue: { textAlign: 'left' },
  leader: { textDecorationLine: 'underline' },
  caption: { color: '#ffffffb3', fontSize: 8, lineHeight: 9, fontWeight: '700', includeFontPadding: false, textAlign: 'center' },
  bonuses: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bonus: {
    width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: '#858585',
    justifyContent: 'center', alignItems: 'center',
  },
  unknown: { color: colors.secondary, fontSize: 13, lineHeight: 16 },
});
