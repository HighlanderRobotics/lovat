import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { IconButton, Message, Page, Row, Segmented, styles } from '../components/ui';
import { request } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import { scoutReportDetail, scoutReportTimeline } from './scout-report-detail';

const shown = (value: number | string | null) => typeof value === 'number'
  ? value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : value ?? '—';

export function ScoutReportDetail(props: { id: string; team: number; attribution?: string }) {
  return <ReportBody key={props.id} {...props} />;
}

function ReportBody({ id, team, attribution }: { id: string; team: number; attribution?: string }) {
  const { back, notice } = useDashboard();
  const posting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [reportTab, setReportTab] = useState('Overview');
  const [confirmed, setConfirmed] = useState<boolean>();
  const path = encodeURIComponent(id);
  const detail = useLoad(id || null, async signal =>
    scoutReportDetail(await request('/v1/analysis/metrics/scoutreport/' + path, { signal })));
  const flag = useLoad(id || null, signal => request<{ flagged: boolean }>('/v1/manager/scoutreports/' + path + '/flag', { signal }));
  const timeline = useLoad(reportTab === 'Timeline' && id ? id : null, async signal =>
    scoutReportTimeline(await request('/v1/analysis/timeline/scoutreport/' + path, { signal })));
  const flagged = confirmed ?? (typeof flag.data?.flagged === 'boolean' ? flag.data.flagged : undefined);
  const report = detail.data;

  async function toggle() {
    if (flagged === undefined || posting.current) return;
    posting.current = true;
    setSaving(true);
    try {
      const response = await request<{ flagged?: boolean }>('/v1/manager/scoutreports/setflag/' + path + '?flag=' + !flagged, { method: 'POST' });
      if (typeof response?.flagged !== 'boolean') throw new Error('Could not confirm the report flag.');
      setConfirmed(response.flagged);
      notice(response.flagged ? 'Report flagged' : 'Flag removed');
    } catch (error) {
      setConfirmed(undefined);
      flag.reload();
      notice(error instanceof Error ? error.message : 'Could not update flag.', true);
    } finally { posting.current = false; setSaving(false); }
  }

  return <Page title={'Scouting Report · ' + team} back={back} compact
    action={flagged !== undefined && report ? <IconButton disabled={saving} label={flagged ? 'Remove flag' : 'Flag report'}
      icon={flagged ? 'Flagged' : 'Flag'} selected={flagged} tone={flagged ? 'danger' : undefined} onPress={() => void toggle()} /> : undefined}
    sticky={<Segmented items={['Overview', 'Timeline']} selected={reportTab} onSelect={setReportTab} />}>
    {!!attribution && <Text style={styles.section}>{attribution}</Text>}
    <Message error={flag.error} retry={flag.reload} />
    {reportTab === 'Overview' ? <>
      <Message {...detail} retry={detail.reload} empty={report === null ? 'Report metrics unavailable for your selected sources' : undefined} />
      {report && <>
        {report.excluded && <Text style={styles.caption}>This report is flagged and excluded from team analysis.</Text>}
        <View style={{ flexDirection: 'row', gap: 7 }}>
          <ReportValue label="Score" value={report.score} />
          <ReportValue label="Roles" value={report.roles} />
        </View>
        {report.sections.map(section => <View key={section.title} style={{ gap: 6 }}>
          <Text style={styles.section}>{section.title}</Text>
          {Array.from({ length: Math.ceil(section.rows.length / 2) }, (_, index) =>
            <View key={index} style={{ flexDirection: 'row', gap: 7 }}>
              {section.rows.slice(index * 2, index * 2 + 2).map(row => <ReportValue key={row.label} {...row} />)}
            </View>)}
        </View>)}
        {report.notes && <><Text style={styles.section}>Notes</Text>
          <Text selectable style={[styles.card, styles.text]}>{report.notes}</Text></>}
        {report.robotIssue && <><Text style={styles.section}>Robot reliability</Text>
          <Text selectable style={[styles.card, styles.text]}>{report.robotIssue}</Text></>}
      </>}
    </> : <>
      <Message {...timeline} retry={timeline.reload} empty={timeline.data?.length === 0 ? 'No timeline available' : undefined} />
      {timeline.data?.map(event => <Row key={event.index} card title={event.action} subtitle={event.context || undefined} detail={event.clock} />)}
    </>}
  </Page>;
}

function ReportValue({ label, value }: { label: string; value: number | string | null }) {
  return <View style={[styles.card, { flex: 1, gap: 5 }]}>
    <Text style={styles.text} accessibilityLabel={label + ': ' + (value === null ? 'unavailable' : shown(value))}>{shown(value)}</Text>
    <Text style={styles.caption}>{label}</Text>
  </View>;
}
