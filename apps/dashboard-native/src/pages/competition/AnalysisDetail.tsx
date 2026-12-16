import { MetricSeries } from '../../components/competition/MetricSeries';
import * as competition from '../../lib/api/competition';
import * as scouting from '../../lib/api/scouting';
import { formatStatistic } from '../../lib/format-statistic';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Dialog, Message, Page, Row, colors, styles } from '../../components/ui';
import { DialogContents } from '../../components/edit';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
import { breakdownName, breakdownSegments, segmentName } from '../../features/competition/lookup-metrics';
import { reportMatchLabel } from '../../features/scouting/report-match-label';
import { useMetricRanks } from '../../features/competition/useMetricRanks';
import { shortMatchLabel, metricTitle, type MetricDetail, type ReportSummary } from '../../features/competition/analysis-display-model';
import { BreakdownBar, StatTile } from '../../components/competition/AnalysisCards';

type BreakdownDetail = { uuid?: string; key: string; tournamentName?: string; breakdown: string; scouter?: string };
export function AnalysisDetail({ number, path, kind, groupLabel, siblings }: {
  number: number; path: string; kind: 'metric' | 'breakdown'; groupLabel?: string; siblings?: { id: string; label: string }[];
}) {
  const { back, go, event, matches, roster } = useDashboard();
  const [selected, select] = useState(path);
  const [rankDialogKey, setRankDialogKey] = useState<string>();
  const [reportMatch, setReportMatch] = useState<string>();
  const scope = competition.tournamentQuery(event?.key);
  const metric = useLoad(kind === 'metric' ? selected + scope : null, signal => competition.teamMetric<MetricDetail>(number, selected, event?.key, signal));
  const ranking = useMetricRanks(event?.key, kind === 'metric' ? [selected] : []);
  const rankedTeams = (ranking.data?.[selected] ?? [])
    .filter(team => Number.isInteger(team.team) && team.team > 0 && Number.isInteger(team.rank) && team.rank > 0 && Number.isFinite(team.value));
  const rank = rankedTeams.find(team => team.team === number);
  const selectedScope = selected + scope;
  const breakdown = useLoad(kind === 'breakdown' ? path + scope : null, signal => competition.teamBreakdown<BreakdownDetail>(number, path, event?.key, signal));
  const reports = useLoad(reportMatch ?? null, signal => scouting.matchReports<ReportSummary>(reportMatch!, signal));
  const rows = (metric.data?.array ?? []).filter((row): row is typeof row & { dataPoint: number } => typeof row.dataPoint === 'number' && Number.isFinite(row.dataPoint));
  const active = kind === 'metric' ? metric : breakdown;
  const metricLabel = siblings?.find(item => item.id === selected)?.label ?? metricTitle(selected);
  const scopedStanding = rank?.value ?? metric.data?.result;
  const difference = scopedStanding != null && metric.data?.all != null ? scopedStanding - metric.data.all : metric.data?.difference;
  const totalBreakdown = (breakdown.data ?? []).reduce<Record<string, number>>((counts, item) => {
    counts[item.breakdown] = (counts[item.breakdown] ?? 0) + 1;
    return counts;
  }, {});
  function openMatch(key: string, reportId?: string) {
    if (reportId) { go({ name: 'report', id: reportId, team: number, matchLabel: reportMatchLabel(key) }); return; }
    if (/_\d+$/.test(key)) { setReportMatch(key); return; }
    const match = matches.find(row => row.key === key);
    const slot = match ? [...match.red, ...match.blue].findIndex(item => item.number === number) : -1;
    if (slot !== -1) setReportMatch(key + '_' + slot);
  }
  return <Page title={(kind === 'metric' ? groupLabel ?? metricLabel : breakdownName(path)) + ' - ' + number} back={back}>
    {kind === 'metric' && !!siblings && siblings.length > 1 &&
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap: 4 }}>
        {siblings.map(item => <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: selected === item.id }}
          onPress={() => select(item.id)} style={[styles.segment, { flexGrow: 1, minWidth: 84 }, selected === item.id && styles.selected]}>
          <Text style={selected === item.id ? styles.text : styles.caption}>{item.label}</Text>
        </Pressable>)}
      </ScrollView>}
    <Message {...active} retry={active.reload} />
    {metric.data && <>
      {(rows.length > 0 || !!rank) && <View style={{ flexDirection: 'row', gap: 7 }}>
        <StatTile label="This team" value={scopedStanding} rank={rank?.rank} onRankPress={() => setRankDialogKey(selectedScope)} />
        <StatTile label="All teams" value={metric.data.all} />
        <StatTile label="Difference" value={difference} signed />
      </View>}
      {ranking.error && <Message error="Could not load tournament rankings." retry={ranking.reload} />}
      {rows.length > 0 && <>
        <MetricSeries label={metricLabel} points={rows} open={openMatch} />
        {rows.map((row, index) => <Row key={row.match + index} title={shortMatchLabel(row.match)} subtitle={row.tournamentName}
          detail={formatStatistic(row.dataPoint)} card onPress={() => openMatch(row.match, row.uuid)} />)}
      </>}
      {!rows.length && <Message empty="No reports available" />}
    </>}
    {breakdown.data && <>
      {!!breakdown.data.length ? <View style={[styles.card, { paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden' }]}>
        <BreakdownBar segments={breakdownSegments(totalBreakdown)} />
      </View> : <Message empty="No reports available" />}
      {breakdown.data.map((row, index) => <Row key={row.key + index} title={shortMatchLabel(row.key)}
        subtitle={row.scouter ?? row.tournamentName} detail={segmentName(row.breakdown)} card
        onPress={() => openMatch(row.key, row.uuid)} />)}
    </>}
    <Dialog open={!!rankDialogKey && rankDialogKey === selectedScope} title="Tournament rankings" close={() => setRankDialogKey(undefined)}>
      <Text style={styles.caption}>{[event?.name, metricLabel].filter(Boolean).join(' · ')}</Text>
      <DialogContents>
        <Message {...ranking} retry={ranking.reload} empty={!ranking.loading && !rankedTeams.length ? 'No ranked teams' : undefined} />
        {rankedTeams.map(row => <Row key={row.team} card title={String(row.team)}
          subtitle={row.name || roster.get(row.team)?.name} detail={formatStatistic(row.value)}
          leading={<Text style={[styles.caption, { color: colors.accent }]}>#{row.rank}</Text>}
          onPress={() => {
            setRankDialogKey(undefined);
            if (row.team !== number) go({ name: 'team', number: row.team });
          }} />)}
      </DialogContents>
    </Dialog>
    <Dialog open={!!reportMatch} title={reportMatch ? shortMatchLabel(reportMatch) + ' · Reports' : 'Match reports'}
      close={() => setReportMatch(undefined)}>
      <DialogContents>
        <Message {...reports} retry={reports.reload} empty={reports.data && !reports.data.length ? 'No scouting reports' : undefined} />
        {reports.data?.map(report => <Row key={report.uuid} title={report.scouter?.name ?? 'Scouting Report'} card onPress={() => {
          setReportMatch(undefined);
          go({ name: 'report', id: report.uuid, team: number, attribution: report.scouter?.name, matchLabel: reportMatch && reportMatchLabel(reportMatch) });
        }} />)}
      </DialogContents>
    </Dialog>
  </Page>;
}
