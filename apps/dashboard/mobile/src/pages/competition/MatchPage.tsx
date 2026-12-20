import * as scouting from '../../lib/api/scouting';
import { formatStatistic } from '../../lib/format-statistic';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button, Message, Page, Row, Segmented, styles } from '../../components/ui';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
import { MatchDetailScoreboard } from '../../components/competition/MatchDetailScoreboard';
import { knownOfficialScore } from '../../features/competition/match-detail-scoreboard';
import { PostMatchReview } from '../../components/competition/PostMatchReview';
import { reportMatchLabel } from '../../features/scouting/report-match-label';
import { matchDisplayLabel, matchHasTeam } from '../../features/competition/schedule-filter';
import { useMatchPrediction } from '../../features/strategy/useMatchPrediction';
import { useQualificationForecast } from '../../features/strategy/useQualificationForecast';
import { shortMatchLabel, type ReportSummary } from '../../features/competition/analysis-display-model';

export function MatchPage({ matchKey }: { matchKey: string }) {
  const { matches, roster, standings, profile, go, back } = useDashboard();
  const match = matches.find(item => item.key === matchKey);
  const prediction = useMatchPrediction(match);
  const pre = match?.phase !== 'Completed' && knownOfficialScore(match?.scores?.red?.score) === null && knownOfficialScore(match?.scores?.blue?.score) === null;
  const [color, setColor] = useState<'Red' | 'Blue'>('Red');
  const alliance = color === 'Red' ? 'red' : 'blue';
  const slots = match?.[alliance] ?? [];
  const [selections, setSelections] = useState<Partial<Record<'Red' | 'Blue', number>>>({});
  const selected = selections[color] ?? slots[0]?.number;
  const slot = slots.findIndex(team => team.number === selected);
  const reportKey = slot === -1 || pre ? null : matchKey + '_' + (alliance === 'red' ? slot : slot + 3);
  const reportScope = reportKey && JSON.stringify([profile.id, profile.team?.team.number, profile.role, reportKey]);
  const reports = useLoad(reportScope, signal => scouting.matchReports<ReportSummary>(reportKey!, signal), true);
  const own = profile.team?.team.number;
  const ownMatch = match && own != null && matchHasTeam(match, own);
  const forecast = useQualificationForecast(match?.qualification && pre ? match.key.split('_')[0] : undefined);
  return <Page title={match ? matchDisplayLabel(match) : shortMatchLabel(matchKey)} back={back} horizontalInset={26}
    sticky={match ? <>
      <MatchDetailScoreboard match={match} estimate={prediction.data} loading={prediction.loading} />
      <Segmented items={['Red', 'Blue']} selected={color} onSelect={value => setColor(value === 'Red' ? 'Red' : 'Blue')} />
    </> : undefined}>
    {match && <>
      {pre ? <>
        {prediction.error && <Message {...prediction} retry={prediction.reload} />}
        <Text style={styles.section}>Predicted Fuel</Text>
        {slots.map(team => {
          const value = prediction.data?.teams[alliance].find(row => row.team === team.number);
          const role = ['Cycling', 'Scoring', 'Feeding', 'Defending', 'Immobile'][value?.role ?? -1];
          return <Row key={team.number} card title={String(team.number)} subtitle={[roster.get(team.number)?.name, role].filter(Boolean).join(' · ')}
            detail={formatStatistic(value?.fuelScored)} onPress={() => go({ name: 'team', number: team.number })} />;
        })}
        {match.qualification && <>
          <Text style={styles.section}>Tournament forecast</Text>
          <Message {...forecast} retry={forecast.reload} empty={forecast.data && !forecast.data.length ? 'No ranking forecast available' : undefined} />
          {slots.map(team => {
            const before = standings.find(row => row.number === team.number)?.rank;
            const after = forecast.data?.find(row => row.teamNumber === team.number)?.rank;
            return <Row key={team.number} card title={String(team.number)} subtitle={roster.get(team.number)?.name}
              detail={(before == null ? '—' : '#' + before) + ' → ' + (after == null ? '—' : '#' + after)}
              onPress={() => go({ name: 'team', number: team.number })} />;
          })}
        </>}
      </> : <>
        <Segmented items={slots.map(team => String(team.number))} selected={String(selected ?? '')} onSelect={value => setSelections({ ...selections, [color]: Number(value) })} />
        {selected != null && <Row card title={String(selected)} subtitle={roster.get(selected)?.name} onPress={() => go({ name: 'team', number: selected })} />}
        <Text style={styles.section}>Scouting Reports</Text>
        <Message {...reports} retry={reports.reload} empty={reports.data && !reports.data.length ? 'No scouting reports' : undefined} />
        {reports.data?.map(report => <Row key={report.uuid} card title={report.scouter?.name ?? 'Scouting Report'}
          subtitle={report.scouter?.sourceTeamNumber ? String(report.scouter.sourceTeamNumber) : undefined}
          detail={report.fuelScored == null ? undefined : formatStatistic(report.fuelScored)}
          onPress={() => go({ name: 'report', id: report.uuid, team: selected!, attribution: report.scouter?.name, matchLabel: reportMatchLabel(matchKey) })} />)}
        {match.phase === 'Completed' && <PostMatchReview key={match.key + ':' + alliance} match={match} side={alliance} roster={roster} viewerTeam={own} />}
      </>}
      {ownMatch && <Button label="Match Strategy" secondary onPress={() => go({ name: 'match-strategy', key: matchKey })} />}
    </>}
    {!match && <Message empty="Match unavailable" />}
  </Page>;
}
