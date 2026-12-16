import { formatStatistic } from '../../lib/format-statistic';
import { Pressable,Text } from 'react-native';
import { colors,styles } from '../../components/ui';
import { type MetricValue } from '../../features/competition/lookup-metrics';

export function MetricTile({ item, rank, open }: { item: MetricValue; rank?: number; open: () => void }) {
  return <Pressable accessibilityRole="button" style={[styles.card, { minWidth: '29%', minHeight: 64, paddingVertical: 8, alignItems: 'center', flexGrow: 1 }]} onPress={open}>
    <Text style={styles.text}>{formatStatistic(item.value) + (item.unit ?? '')}
      {!!rank && <Text style={[styles.caption, { color: colors.accent }]}>  #{rank}</Text>}
    </Text>
    <Text style={[styles.caption, { textAlign: 'center' }]}>{item.label}</Text>
  </Pressable>;
}
