import * as scouting from '../../lib/api/scouting';
import { ReportFlagGlyph } from './ReportFlagGlyph';
import { reportMatchLabel } from '../../features/scouting/report-match-label';
import { useState } from 'react';
import { Text } from 'react-native';
import { Message,Row,Search,styles } from '../ui';

import { type Scout } from '../../lib/api';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
type ScouterReport = {
  uuid: string;
  startTime?: string | null;
  flagged?: boolean;
  reliability?: string;
  scouter: Scout;
  teamMatchData: { key: string; teamNumber: number; matchType: string; matchNumber: number; tournament?: { name?: string } | null };
};

function reportHeading(report: ScouterReport) {
  const { key, teamNumber, matchNumber, matchType } = report.teamMatchData;
  const index = Number(key.split('_')[2]);
  const station = Number.isInteger(index) && index >= 0 && index <= 5 ? ' (' + (index < 3 ? 'R' : 'B') + (index % 3 + 1) + ')' : '';
  const level = matchType === 'QUALIFICATION' ? 'QM' : matchType === 'PRACTICE' ? 'PM' : 'EM';
  const identity = Number.isFinite(matchNumber) ? level + matchNumber : key.split('_')[1]?.toUpperCase();
  return teamNumber + station + (identity ? ' in ' + identity : '');
}

export function ScouterReports({ current, scouter, name }: { current: boolean; scouter?: string; name?: string }) {
  const { event, go } = useDashboard();
  const [query, setQuery] = useState('');
  const params = scouter ? { scouterUuid: scouter } : event ? { tournamentKey: event.key } : null;
  const queryString = params ? new URLSearchParams(Object.entries(params)).toString() : null;
  const reports = useLoad(current ? queryString : null,
    signal => scouting.scouterReports<ScouterReport>(queryString!, signal));
  const rows = reports.data?.filter(report =>
    (reportHeading(report) + ' ' + (report.scouter?.name ?? name ?? '') + ' ' + (report.teamMatchData.tournament?.name ?? ''))
      .toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  return <>
    {scouter && <Text style={styles.section}>All reports</Text>}
    <Search value={query} onChange={setQuery} placeholder={scouter ? 'Search reports' : 'Search responses'} />
    <Message {...reports} retry={reports.reload} empty={!params ? 'Choose a tournament' : reports.data && !rows.length ? 'No matching reports' : undefined} />
    {reports.data?.length === 500 && <Text style={styles.caption}>Showing the latest 500 reports</Text>}
    {rows.map(report => {
      const date = report.startTime ? new Date(report.startTime) : undefined;
      const formatted = date && Number.isFinite(date.getTime()) ? date.toLocaleString(undefined,
        scouter ? { dateStyle: 'medium' } : { dateStyle: 'short', timeStyle: 'short' }) : undefined;
      const subtitle = [scouter ? report.teamMatchData.tournament?.name : report.scouter?.name,
        formatted && (scouter ? formatted : 'Uploaded ' + formatted)].filter(Boolean).join(' · ');
      const flagged = report.flagged || report.reliability?.startsWith('FLAGGED');
      return <Row key={report.uuid} title={reportHeading(report)} subtitle={subtitle}
        trailing={flagged ? <ReportFlagGlyph flagged label="Flagged" /> : undefined}
        onPress={() => go({ name: 'report', id: report.uuid, team: report.teamMatchData.teamNumber, attribution: report.scouter?.name ?? name, matchLabel: reportMatchLabel(report.teamMatchData.key) })} />;
    })}
  </>;
}
