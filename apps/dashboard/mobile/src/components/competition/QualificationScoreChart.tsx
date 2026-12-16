import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { ChartScrubber } from '../ChartScrubber';
import { colors, styles } from '../ui';
import { qualificationScores } from '../../features/competition/qualification-scores';

const series = [
  { key: 'alliance', label: 'Alliance', color: '#b59aff' },
  { key: 'opponent', label: 'Opponent', color: '#79d2d5' },
] as const;
const width = 340, height = 257, start = 36, end = 325, top = 14, bottom = 228;
const format = (value: number) => value.toLocaleString();

export function QualificationScoreChart({ scores }: { scores: ReturnType<typeof qualificationScores> }) {
  const [selected, setSelected] = useState<string>();
  const chosen = scores.findIndex(entry => entry.key === selected);
  const index = chosen >= 0 ? chosen : scores.length - 1;
  const active = scores[index];
  if (!active) return null;
  const maximum = Math.max(4, ...scores.flatMap(match => [match.alliance, match.opponent]));
  const step = Math.ceil(maximum / 4);
  const x = (i: number) => start + i * (end - start) / Math.max(1, scores.length - 1);
  const y = (value: number) => bottom - (bottom - top) * value / (4 * step);

  return <View style={styles.chartCard}>
    <Text style={styles.chartTitle}>Qualification Scores</Text>
    <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}>
      <ChartScrubber label="Qualification scores by match" index={index} count={scores.length} first={start / width} last={end / width}
        reading={active.label + ', ' + series.map(item => item.label + ': ' + format(active[item.key])).join(', ')}
        select={i => setSelected(scores[i]?.key)}>
        <View style={{ width: '100%', aspectRatio: width / height }}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
            {[0, 1, 2, 3, 4].map(tick => <G key={tick}>
              <Line x1={start} x2={end} y1={y(tick * step)} y2={y(tick * step)} stroke={colors.border} />
              <SvgText x={start - 5} y={y(tick * step) + 4} fill={colors.secondary} fontSize={10} textAnchor="end">{format(tick * step)}</SvgText>
            </G>)}
            <Line x1={x(index)} x2={x(index)} y1={top} y2={bottom} stroke={colors.secondary} strokeDasharray="3 3" />
            {series.map(item => <G key={item.key}>
              <Polyline fill="none" stroke={item.color} strokeWidth={2} points={scores.map((point, i) => x(i) + ',' + y(point[item.key])).join(' ')} />
              <Circle cx={x(index)} cy={y(active[item.key])} r={4} fill={item.color} stroke={colors.panel} strokeWidth={1.2} />
            </G>)}
            <SvgText x={start} y={bottom + 17} fill={colors.secondary} fontSize={10}>{'Q' + scores[0].number}</SvgText>
            {scores.length > 1 && <SvgText x={end} y={bottom + 17} textAnchor="end" fill={colors.secondary} fontSize={10}>{'Q' + scores.at(-1)!.number}</SvgText>}
          </Svg>
        </View>
      </ChartScrubber>
      <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 5 }}>
        <Text style={styles.text}>{active.label}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {series.map(item => <View key={item.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 10, height: 2, backgroundColor: item.color }} />
            <Text style={styles.caption}>{item.label}: {format(active[item.key])}</Text>
          </View>)}
        </View>
      </View>
    </View>
  </View>;
}
