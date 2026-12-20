import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Card, Text, useMagnolia } from '@highlanderrobotics/magnolia-react-native/v2';
import { breakdownMatchTitle, breakdownReportGroups, type BreakdownDetail } from '../../features/competition/breakdown-reports';
import { segmentName } from '../../features/competition/lookup-metrics';
import { Message, colors, styles } from '../ui';

export function BreakdownReportList({ rows, open }: { rows: readonly BreakdownDetail[]; open: (key: string, uuid?: string) => void }) {
  const [selection, select] = useState<string>();
  const available = [...new Set(rows.flatMap(row => row.breakdown ? [row.breakdown] : []))];
  const active = selection && available.includes(selection) ? selection : available[0];
  const groups = breakdownReportGroups(rows, active ?? '');
  const { colors: tokens } = useMagnolia();
  return <>
    {available.length > 0 && <View style={detailStyles.chips}>
      {available.map(value => {
        const selected = value === active;
        const label = segmentName(value);
        const color = selected ? '#d7ccff' : colors.text;
        // The For Implementation frame uses a 36-point chip with 8-point
        // spacing; retain a 44-point hit target without inflating the visual.
        return <Pressable key={value} accessibilityRole="button" accessibilityLabel={label}
          accessibilityState={{ selected }} hitSlop={4} onPress={() => select(value)}
          style={[detailStyles.chip, { borderColor: tokens['color/border/edge'],
            backgroundColor: tokens[selected ? 'color/bg/accent-subtle' : 'color/bg/chip-off'] }]}>
          {selected && <Image source={require('../../../assets/competition/breakdown-chip-check.svg')}
            accessible={false} style={detailStyles.check} contentFit="contain" />}
          <Text style={[detailStyles.chipText, { color }]}>{label}</Text>
        </Pressable>;
      })}
    </View>}
    {[...groups.entries()].map(([event, { name, reports }]) => <View style={detailStyles.group} key={event}>
      <Text accessibilityRole="header" style={detailStyles.heading}>{name}</Text>
      {reports.map(({ id, row, labels }) => {
        const scout = row.scouter || (row.sourceTeam ? 'Scouter from ' + row.sourceTeam : '');
        const title = [breakdownMatchTitle(row.key), scout].filter(Boolean).join(' · ');
        return <Pressable key={id} accessibilityRole="button" onPress={() => open(row.key, row.uuid)}>
          <Card style={detailStyles.report}>
            <View style={styles.flexText}>
              <Text numberOfLines={1} style={detailStyles.title}>{title}</Text>
              <Text style={detailStyles.subtitle}>{labels}</Text>
            </View>
            <Image source={require('../../../assets/competition/breakdown-chevron.svg')}
              accessible={false} style={detailStyles.chevron} contentFit="contain" />
          </Card>
        </Pressable>;
      })}
    </View>)}
    {!groups.size && <Message empty="No reports available" />}
  </>;
}

const detailStyles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 4, paddingBottom: 8 },
  chip: { minHeight: 36, borderWidth: 1, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 12, maxWidth: '100%' },
  check: { width: 14, height: 14, flexShrink: 0 },
  chevron: { width: 18, height: 18, flexShrink: 0 },
  chipText: { fontSize: 13, lineHeight: 16, fontWeight: '500' },
  group: { gap: 8 },
  heading: { color: '#e0e0e0', fontSize: 20, lineHeight: 32, fontWeight: '500' },
  report: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 0, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 7,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.panel },
  title: { color: '#e0e0e0', fontSize: 16, lineHeight: 24, fontWeight: '500' },
  subtitle: { color: '#b8b8b8', fontSize: 14, lineHeight: 21 },
});
