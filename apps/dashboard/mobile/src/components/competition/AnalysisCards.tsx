import { formatStatistic } from '../../lib/format-statistic';
import { Pressable, Text, View } from 'react-native';
import { colors, styles } from '../ui';
import type { breakdownSegments } from '../../features/competition/lookup-metrics';

export function StatTile({ label, value, rank, signed, onRankPress }: {
  label: string; value?: number | null; rank?: number; signed?: boolean; onRankPress?: () => void;
}) {
  const card = [styles.card, { flex: 1, alignItems: 'center' as const, paddingHorizontal: 5 }];
  const amount = (signed && value != null && value > 0 ? '+' : '') + formatStatistic(value);
  const content = <>
    <Text style={styles.section}>{amount}{rank != null && <Text style={[styles.caption, { color: colors.accent }]}>  #{rank}</Text>}</Text>
    <Text style={[styles.caption, { textAlign: 'center' }]}>{label}</Text>
  </>;
  return onRankPress && rank != null
    ? <Pressable style={card} accessibilityRole="button" accessibilityLabel={'Tournament rankings, team rank ' + rank + ', ' + amount}
      onPress={onRankPress}>{content}</Pressable>
    : <View style={card}>{content}</View>;
}

export function BreakdownBar({ segments }: { segments: ReturnType<typeof breakdownSegments> }) {
  const primary = segments.reduce((best, item) => best == null || item.percent > best.percent ? item : best, undefined as typeof segments[number] | undefined);
  const minSegment = Math.min(19, 86 / Math.max(1, segments.length));
  return <View testID="breakdown-track" style={{ flexDirection: 'row', backgroundColor: colors.panel, gap: 1 }}>
    {segments.map(item => {
      const highlight = item.id === primary?.id;
      return <View key={item.id} accessibilityLabel={item.label + ' ' + formatStatistic(item.percent) + '%'}
        style={{ flexGrow: Math.max(1, item.percent - minSegment), flexBasis: `${minSegment}%`, minWidth: 0, paddingHorizontal: segments.length > 4 ? 4 : 6, paddingVertical: 7,
          minHeight: 50, backgroundColor: highlight ? colors.accent : colors.border }}>
        <Text numberOfLines={1} style={{ color: highlight ? '#21142e' : colors.text, fontSize: 14, lineHeight: 18, fontWeight: '500' }}>{Math.round(item.percent)}%</Text>
        <Text style={{ color: highlight ? '#21142e' : colors.text, fontSize: 12, lineHeight: 16 }} numberOfLines={1}>{item.label}</Text>
      </View>;
    })}
  </View>;
}
