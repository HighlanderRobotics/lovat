import * as competition from '../../lib/api/competition';
import { formatStatistic } from '../../lib/format-statistic';
import { type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { Message, colors, styles } from '../ui';
import { useLoad } from '../../lib/data/load';
import { noteMatchLabel, type MetricDetail } from '../../features/competition/analysis-display-model';

const chartTracks = [
  { path: 'totalPoints', label: 'Total', color: '#b59aff' },
  { path: 'teleopPoints', label: 'Tele', color: '#f7b95c' },
  { path: 'autoPoints', label: 'Auto', color: '#79d2d5' },
];
export function ScoreHistory({ number, eventKey, empty }: { number: number; eventKey?: string; empty?: ReactNode }) {
  const history = useLoad(number + competition.tournamentQuery(eventKey), async signal => {
    const results = await Promise.allSettled(chartTracks.map(track => competition.teamMetric<MetricDetail>(number, track.path, eventKey, signal)));
    if (results.every(entry => entry.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason;
    return results.map(entry => {
      const matchValues = new Map<string, number[]>();
      if (entry.status !== 'fulfilled') return matchValues;
      for (const row of entry.value.array ?? []) {
        if (row.dataPoint == null || !Number.isFinite(row.dataPoint)) continue;
        const match = row.match.split('_').slice(0, 2).join('_');
        const points = matchValues.get(match) ?? [];
        points.push(row.dataPoint);
        matchValues.set(match, points);
      }
      return matchValues;
    });
  });
  const values = history.data ?? [];
  const matches = [...new Set(values.flatMap(track => [...track.keys()]))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).slice(-8);
  const means = values.map(track => matches.map(match => {
    const points = track.get(match);
    return points?.length ? points.reduce((sum, point) => sum + point, 0) / points.length : null;
  }));
  const maximum = Math.max(3, ...means.flatMap(track => track.filter((value): value is number => value != null)));
  const ticks = 3;
  const round = Math.pow(10, Math.floor(Math.log10(maximum / ticks)));
  const step = Math.ceil(maximum / ticks / round) * round;
  const height = 204;
  const top = 14;
  const left = 29;
  const plotWidth = 239;
  const x = (index: number) => left + index * plotWidth / Math.max(1, matches.length - 1);
  const y = (value: number) => top + height - value * height / (step * ticks);
  if (empty && history.data && !matches.length) return <>{empty}</>;
  return <View style={styles.chartCard}>
    <Text style={styles.chartTitle}>Match Scores</Text>
    <Message {...history} retry={history.reload} empty={history.data && !matches.length ? 'No match scores' : undefined} />
    {matches.length > 0 && <View style={styles.chartCanvas} testID="match-score-chart"><Svg width="100%" height="100%" viewBox="0 0 320 242" accessibilityLabel="Total, teleop, and autonomous match scores">
      {Array.from({ length: ticks + 1 }, (_, i) => i * step).map(value => <G key={value}>
        <Line x1={left} x2={left + plotWidth} y1={y(value)} y2={y(value)} stroke={colors.border} strokeWidth={0.6} />
        <SvgText x={left - 7} y={y(value) + 4} fill={colors.secondary} textAnchor="end" fontSize={10}>{formatStatistic(value)}</SvgText>
      </G>)}
      {matches.map((match, index) => <SvgText key={match} x={x(index)} y={top + height + 13} fill={colors.secondary}
        textAnchor="middle" fontSize={10}>{noteMatchLabel(match).replace('Qualification ', 'Q')}</SvgText>)}
      {means.map((track, index) => {
        const { label, color } = chartTracks[index];
        const segments: [number, number][][] = [];
        let segment: [number, number][] = [];
        track.forEach((value, position) => {
          if (value != null) segment.push([x(position), y(value)]);
          else if (segment.length) { segments.push(segment); segment = []; }
        });
        if (segment.length) segments.push(segment);
        const final = segments.at(-1)?.at(-1);
        return <G key={label}>
          {segments.map((segment, i) => segment.length === 1
            ? <Circle key={i} cx={segment[0][0]} cy={segment[0][1]} r={2} fill={color} />
            : <Polyline key={i} points={segment.map(point => point.join(',')).join(' ')} stroke={color} strokeWidth={1.5}
              strokeDasharray={index === 0 ? undefined : '4 3'} fill="none" />)}
          {final && <SvgText x={left + plotWidth + 8} y={final[1] + 3} fill={colors.text} fontSize={11}>{label}</SvgText>}
        </G>;
      })}
    </Svg></View>}
  </View>;
}
