import { picklistMetricLabel, formatPicklistScore } from '../../features/picklists/picklist-display';
import { ScrollContributions } from '../../components/picklists/ScrollContributions';
import { Text, View } from 'react-native';
import { Button, Message, Page, Row, TeamLogo, colors, styles } from '../../components/ui';
import { useMetricRanks } from '../../features/competition/useMetricRanks';
import { useDashboard } from '../../lib/navigation/navigation';
import { type ScoredTeam } from '../../features/picklists/picklist-model';

const metricAliases: Record<string, string> = {
  autoClimb: 'autoClimbStartTime',
  totalFuelFed: 'totalBallsFed',
  totalDefensiveTime: 'totalDefenseTime',
  totalFuelThroughput: 'totalFuelOutputted',
  scoringRate: 'fuelPerSecond',
};
export function PicklistTeam({ title, number, score }: { title: string; number: number; score?: ScoredTeam }) {
  const { event, roster, standings, back, go } = useDashboard();
  const team = roster.get(number) ?? { number, name: '' };
  const standing = standings.find(row => row.number === number);
  const contributions = score?.breakdown ?? [];
  const keys = contributions.map(item => metricAliases[item.type] ?? item.type);
  const ranks = useMetricRanks(event?.key, keys);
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
        <Text style={styles.text}>Weighted Score</Text><Text style={styles.text}>{formatPicklistScore(score?.result)}</Text>
      </View>
      {!!contributions.length && <ScrollContributions contributions={contributions} />}
    </View>
    <Text style={styles.section}>Breakdowns</Text>
    <Message error={ranks.error} retry={ranks.reload} />
    {!contributions.length && <Message empty="No metric breakdowns available" />}
    {contributions.map(item => {
      const metric = metricAliases[item.type] ?? item.type;
      const detail = ranks.data?.[metric]?.find(row => row.team === number);
      return <Row key={item.type} card title={picklistMetricLabel(item.type)}
        detail={formatPicklistScore(item.result)}
        trailing={detail ? <View style={{ minWidth: 63, alignItems: 'flex-end' }}>
          <Text style={styles.caption}>{formatPicklistScore(detail.value)} <Text style={{ color: colors.accent }}>#{detail.rank}</Text></Text>
        </View> : undefined}
        onPress={() => go({ name: 'metric', path: metric, number })} />;
    })}
  </Page>;
}
