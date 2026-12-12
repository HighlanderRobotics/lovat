import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop, Path } from 'react-native-svg';
import type { Match } from '../lib/api';
import type { MatchEstimate } from './useMatchPrediction';
import { colors, styles } from '../components/ui';
import { officialScoreboard, rankingBonusNames } from './match-detail-scoreboard';

type Side = 'red' | 'blue';
const sides = ['red', 'blue'] as const;
const name = (side: Side) => side === 'red' ? 'Red' : 'Blue';

export function MatchAllianceWash({ side }: { side: Side }) {
  const id = 'match-detail-wash-' + side;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    <Svg width="100%" height="100%">
      <Defs><LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
        <Stop offset="0%" stopColor={colors[side]} stopOpacity={0.34} />
        <Stop offset="75%" stopColor={colors.bg} stopOpacity={0} />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  </View>;
}

export function MatchDetailScoreboard({ match, estimate, loading, retry }: { match: Match; estimate?: MatchEstimate; loading?: boolean; retry?: boolean }) {
  const board = officialScoreboard(match);
  const noOfficial = board.red.score === null && board.blue.score === null;
  const estimated = match.phase !== 'Completed' && noOfficial;
  const status = match.phase === 'Completed' ? 'FINAL' : match.phase === 'In progress' ? 'LIVE' : 'SCHEDULED';
  return <View style={[styles.card, { gap: 6 }]}>
    <Text style={[styles.caption, { textAlign: 'center' }]}>{status}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <Bonuses side="red" show={board.showBonuses} flags={board.red.bonuses} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {sides.map((side, i) => {
          const score = estimated ? estimate?.[side] : board[side].score;
          return <View key={side} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {i === 1 && <Text style={styles.caption}>–</Text>}
            <View style={{ minWidth: 46, alignItems: 'center' }}>
              <Text style={styles.caption}>{name(side)}</Text>
              <Text style={[styles.section, { fontSize: 27, textDecorationLine: board.winner === side ? 'underline' : 'none' }]}
                accessibilityLabel={name(side) + (estimated && estimate ? ' predicted score' : ' official score') + ': ' + (score ?? 'unavailable')}>
                {score ?? '—'}
              </Text>
            </View>
          </View>;
        })}
      </View>
      <Bonuses side="blue" show={board.showBonuses} flags={board.blue.bonuses} />
    </View>
    {estimated && <Text style={[styles.caption, { textAlign: 'center' }]}>
      {estimate ? 'Predicted scores' : loading ? 'Loading prediction…' : retry ? 'Prediction unavailable. Try again below.' : 'Prediction unavailable'}
    </Text>}
    {estimated && estimate?.redChance != null && <Text style={[styles.caption, { textAlign: 'center' }]}>
      {'Red win chance ' + Math.round(estimate.redChance * 100) + '%'}
    </Text>}
  </View>;
}

function Bonuses({ side, show, flags }: { side: Side; show: boolean; flags: boolean[] | null }) {
  return <View style={{ alignItems: 'center', gap: 3, width: 23 }}>
    {!show ? null : !flags ? <Text style={styles.caption} accessibilityLabel={name(side) + ' ranking bonuses unavailable'}>—</Text>
      : flags.map((earned, i) => <View key={i} accessible accessibilityRole="image"
        accessibilityLabel={name(side) + ' ' + rankingBonusNames[i] + ': ' + (earned ? 'earned' : 'not earned')}
        style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 1, borderColor: colors.secondary,
          justifyContent: 'center', alignItems: 'center' }}>
        {earned && <Svg width={9} height={9} viewBox="0 0 8 8">
          <Path d="m1.5 4 1.7 1.7L6.5 2.5" stroke={colors.text} strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>}
      </View>)}
  </View>;
}
