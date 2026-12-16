import { formatStatistic } from '../../lib/format-statistic';
import { Pressable,ScrollView,Text,View } from 'react-native';
import { colors,styles } from '../../components/ui';
import { shortMatchLabel } from '../../features/competition/analysis-display-model';

export function MetricSeries({ label, points, open }: {
  label: string; points: { match: string; dataPoint: number; tournamentName?: string; uuid?: string }[];
  open: (match: string, id?: string) => void;
}) {
  const low = Math.min(0, ...points.map(point => point.dataPoint));
  const high = Math.max(1, ...points.map(point => point.dataPoint));
  const extent = high - low;
  const height = 205;
  const zero = height * high / extent;
  return <View style={styles.chartCard}>
    <Text style={styles.chartTitle}>{label}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View accessibilityLabel={label} style={{ width: 38, height: height + 16 + 19, marginTop: 9, marginBottom: 9, alignItems: 'flex-end' }}>
        {Array.from({ length: 5 }, (_, i) => <Text key={i} style={[styles.caption, { position: 'absolute', top: 8 + height * i / 4 }]}>
          {formatStatistic(high - extent * i / 4)}
        </Text>)}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingVertical: 9 }} style={styles.flexText}>
        {points.map((point, index) => {
          const length = Math.max(2, Math.abs(point.dataPoint) * height / extent);
          const start = point.dataPoint >= 0 ? zero - length : zero;
          return <Pressable key={point.match + index} accessibilityRole="button" accessibilityLabel={shortMatchLabel(point.match) + ', ' + formatStatistic(point.dataPoint)}
            onPress={() => open(point.match, point.uuid)} style={{ width: 42, alignItems: 'center' }}>
            <View style={{ height: height + 16, width: '100%' }}>
              {Array.from({ length: 5 }, (_, line) => <View key={line} style={{ position: 'absolute', left: -3, right: -3,
                top: 16 + height * line / 4, height: 0.7, backgroundColor: colors.border }} />)}
              <View style={{ position: 'absolute', top: start + 16, left: 7, right: 7, height: length, borderRadius: 3, backgroundColor: colors.accent }} />
              <Text style={[styles.caption, { position: 'absolute', top: Math.max(0, start), width: '100%', textAlign: 'center' }]}>{formatStatistic(point.dataPoint)}</Text>
            </View>
            <Text style={styles.caption}>{shortMatchLabel(point.match)}</Text>
          </Pressable>;
        })}
      </ScrollView>
    </View>
  </View>;
}
