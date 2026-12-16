import { formatStatistic } from '../../lib/format-statistic';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Dialog, Message, Page, Row, colors, styles } from '../../components/ui';
import { DialogContents } from '../../components/edit';
import { request } from '../../lib/api';
import { useLoad } from '../../lib/load';
import { useDashboard } from '../../lib/navigation';
import { breakdownName, breakdownSegments, segmentName } from '../lookup-metrics';
import { reportMatchLabel } from '../report-match-label';
import { useMetricRanks } from '../useMetricRanks';
import { shortMatchLabel, tournamentQuery, metricTitle, type MetricDetail, type ReportSummary } from './analysis-display-model';
import { BreakdownBar, StatTile } from './AnalysisCards';

type BreakdownDetail = { uuid?: string; key: string; tournamentName?: string; breakdown: string; scouter?: string };
export function AnalysisDetail({ number, path, kind, groupLabel, siblings }: {
  number: number; path: string; kind: 'metric' | 'breakdown'; groupLabel?: string; siblings?: { id: string; label: string }[];
}) {
  const { back, go, event, matches, roster } = useDashboard();
  const [selected, select] = useState(path);
  const [rankDialogKey, setRankDialogKey] = useState<string>();
  const [reportMatch, setReportMatch] = useState<string>();
  const scope = tournamentQuery(event?.key);
  const metric = useLoad(kind === 'metric' ? selected + scope : null, signal => request<MetricDetail>(
    '/v1/analysis/metric/' + encodeURIComponent(selected) + '/team/' + number + scope, { signal }));
  const ranking = useMetricRanks(event?.key, kind === 'metric' ? [selected] : []);
  const rankedTeams = (ranking.data?.[selected] ?? [])
    .filter(team => Number.isInteger(team.team) && team.team > 0 && Number.isInteger(team.rank) && team.rank > 0 && Number.isFinite(team.value));
  const rank = rankedTeams.find(team => team.team === number);
  const selectedScope = selected + scope;
  const breakdown = useLoad(kind === 'breakdown' ? path + scope : null, signal => request<BreakdownDetail[]>(
    '/v1/analysis/breakdown/team/' + number + '/' + encodeURIComponent(path) + scope, { signal }));
  const reports = useLoad(reportMatch ?? null, signal => request<ReportSummary[]>(
    '/v1/analysis/scoutreports/match/' + encodeURIComponent(reportMatch!), { signal }));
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

function MetricSeries({ label, points, open }: {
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
