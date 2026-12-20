import { formatStatistic } from '../../lib/format-statistic';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useMagnolia } from '@highlanderrobotics/magnolia-react-native/v2';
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
  const [held, setHeld] = useState<string>();
  const [tapped, setTapped] = useState<string>();
  const magnolia = useMagnolia();
  const selected = segments.find(item => item.id === (held ?? tapped));
  const primary = segments.reduce((best, item) => best == null || item.percent > best.percent ? item : best, undefined as typeof segments[number] | undefined);
  const minSegment = Math.min(19, 86 / Math.max(1, segments.length));
  return <View testID="breakdown-track" style={breakdownStyles.track}>
    {segments.map(item => {
      const highlight = item.id === primary?.id;
      const tint = { color: highlight ? '#21142e' : colors.text };
      const label = item.label + ', ' + formatStatistic(item.percent) + '%';
      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={label}
        accessibilityHint="Shows the full label and percentage." accessibilityState={{ selected: selected?.id === item.id }}
        delayLongPress={400} onLongPress={() => setHeld(item.id)}
        onPressOut={() => setHeld(current => current === item.id ? undefined : current)}
        onPress={() => setTapped(current => current === item.id ? undefined : item.id)}
        style={[breakdownStyles.segment, {
          flexGrow: Math.max(1, item.percent - minSegment), flexBasis: `${minSegment}%`,
          paddingHorizontal: segments.length > 4 ? 4 : 8, backgroundColor: highlight ? colors.accent : colors.border,
        }]}>
        <Text numberOfLines={1} style={[breakdownStyles.percent, tint]}>{Math.round(item.percent)}%</Text>
        <Text numberOfLines={1} style={[breakdownStyles.label, tint]}>{item.label}</Text>
      </Pressable>;
    })}
    {!!selected && <View pointerEvents="none" accessible={false} accessibilityElementsHidden aria-hidden
      importantForAccessibility="no-hide-descendants" testID="breakdown-segment-tooltip"
      style={[breakdownStyles.tooltip, { backgroundColor: magnolia.colors['color/bg/overlay'] }]}>
      <Text style={styles.text}>{selected.label} · {formatStatistic(selected.percent)}%</Text>
    </View>}
  </View>;
}

const breakdownStyles = StyleSheet.create({
  track: { flexDirection: 'row', backgroundColor: colors.panel, gap: 1 },
  segment: { minWidth: 0, minHeight: 50, paddingVertical: 7 },
  percent: { fontSize: 14, lineHeight: 19, fontWeight: '500' },
  label: { fontSize: 12, lineHeight: 16 },
  tooltip: { position: 'absolute', bottom: 4, left: 4, right: 4, zIndex: 1,
    alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 7, borderColor: colors.border, borderWidth: 1 },
});
