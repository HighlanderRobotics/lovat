import { Text } from '@highlanderrobotics/magnolia-react-native/v2';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { rankingBonusNames } from '../../features/competition/match-detail-scoreboard';
import { colors } from '../ui';

const earnedTint = { red: '#e59c9b', blue: '#9ba6e5' } as const;

export function RankingBonusCircles({ side, flags, small = false, names = rankingBonusNames }: {
  side: 'red' | 'blue'; flags: readonly (boolean | null)[] | null; small?: boolean; names?: readonly string[];
}) {
  const alliance = side === 'red' ? 'Red' : 'Blue';
  const tint = earnedTint[side];
  const glyph = small ? 7 : 9;
  if (!flags) return <Text style={bonusStyle.unknown} accessibilityLabel={alliance + ' ranking bonuses unavailable'}>—</Text>;
  return <View style={[bonusStyle.row, small && bonusStyle.tight]}>
    {flags.map((earned, index) => <View key={index} accessible accessibilityRole="image"
      accessibilityLabel={alliance + ' ' + (names[index] ?? 'ranking bonus ' + (index + 1)) + ': ' + (earned == null ? 'unavailable' : earned ? 'earned' : 'not earned')}
      style={[bonusStyle.circle, small && bonusStyle.small, earned == null && bonusStyle.pending, earned && { borderColor: tint, backgroundColor: tint }]}>
      {earned && <Svg width={glyph} height={glyph} viewBox="0 0 8 8" accessible={false} aria-hidden={true}>
        <Path d="m1.5 4 1.7 1.7L6.5 2.5" stroke={colors.panel} strokeWidth={1.25}
          strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>}
    </View>)}
  </View>;
}

const bonusStyle = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tight: { gap: 2 },
  circle: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: '#858585', justifyContent: 'center', alignItems: 'center' },
  pending: { borderStyle: 'dashed', borderColor: '#ffffff9c' },
  small: { width: 12, height: 12, borderRadius: 6 },
  unknown: { color: colors.secondary, fontSize: 13, lineHeight: 16 },
});
