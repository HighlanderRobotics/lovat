import { Text, View } from 'react-native';
import { Button, Message, Page, Row, TeamLogo, colors, styles } from '../components/ui';
import { request } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import { weightFields, type ScoredTeam } from './picklist-model';

const metricAliases: Record<string, string> = {
  autoClimb: 'autoClimbStartTime',
  totalFuelFed: 'totalBallsFed',
  totalDefensiveTime: 'totalDefenseTime',
  totalFuelThroughput: 'totalFuelOutputted',
  scoringRate: 'fuelPerSecond',
};
const label = (key: string) => weightFields[key as keyof typeof weightFields] ?? key;
const display = (value?: number | null) => value != null && Number.isFinite(value)
  ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—';
type MetricStanding = { team: number; rank: number; value: number };

export function PicklistTeam({ title, number, score }: { title: string; number: number; score?: ScoredTeam }) {
  const { event, roster, standings, back, go } = useDashboard();
  const team = roster.get(number) ?? { number, name: '' };
  const standing = standings.find(row => row.number === number);
  const contributions = score?.breakdown ?? [];
  const keys = contributions.map(item => metricAliases[item.type] ?? item.type);
  const ranks = useLoad(event?.key.startsWith('2026') && keys.length ? event.key + ':' + keys.join(',') : null,
    async signal => {
      const data = await request<{ metrics: Record<string, MetricStanding[]> }>(
        '/v1/analysis/tournament/' + encodeURIComponent(event!.key) + '/metric-rankings?' + new URLSearchParams({ metrics: [...new Set(keys)].join(',') }),
        { signal });
      return Object.fromEntries(keys.map(metric => [metric, data.metrics[metric]?.find(row => row.team === number)]));
    });
  return <Page title={title + ' - ' + number} back={back}
    footer={<View style={[styles.flexText, { gap: 8 }]}>
      <Button label="View in Team Lookup" onPress={() => go({ name: 'team', number })} />
      <Button label="View matches" secondary onPress={() => go({ name: 'schedule', team: number })} />
    </View>}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
      <TeamLogo team={team} />
      <View style={styles.flexText}><Text style={[styles.section, { fontSize: 28, lineHeight: 34 }]}>{number}</Text>
        <Text style={styles.text} numberOfLines={1}>{team.name}</Text></View>
      {standing?.rank != null && <Text style={styles.section}>#{standing.rank}</Text>}
    </View>
    <View style={[styles.card, { paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden' }]}>
      <View style={{ minHeight: 39, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10 }}>
        <Text style={styles.text}>Weighted Score</Text><Text style={styles.text}>{display(score?.result)}</Text>
      </View>
      {!!contributions.length && <ScrollContributions contributions={contributions} />}
    </View>
    <Text style={styles.section}>Breakdowns</Text>
    <Message error={ranks.error} retry={ranks.reload} />
    {!contributions.length && <Message empty="No metric breakdowns available" />}
    {contributions.map(item => {
      const metric = metricAliases[item.type] ?? item.type;
      const detail = ranks.data?.[metric];
      return <Row key={item.type} card title={label(item.type)}
        detail={display(item.result)}
        trailing={detail ? <View style={{ minWidth: 63, alignItems: 'flex-end' }}>
          <Text style={styles.caption}>{display(detail.value)} <Text style={{ color: colors.accent }}>#{detail.rank}</Text></Text>
        </View> : undefined}
        onPress={() => go({ name: 'metric', path: metric, number })} />;
    })}
  </Page>;
}

function ScrollContributions({ contributions }: { contributions: NonNullable<ScoredTeam['breakdown']> }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.border }}>
    {contributions.map((item, index) => <View key={item.type} style={{ flexBasis: 100, flexGrow: Math.abs(item.result ?? 0),
      minWidth: 85, backgroundColor: index === 0 ? colors.accent : '#414141', paddingHorizontal: 10,
      paddingVertical: 5, borderRightWidth: 1, borderRightColor: colors.panel }}>
      <Text style={[styles.text, index === 0 && { color: '#161116' }]}>{display(item.result)}</Text>
      <Text style={[styles.caption, index === 0 && { color: '#251827' }]} numberOfLines={1}>{label(item.type)}</Text>
    </View>)}
  </View>;
}
