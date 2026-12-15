import { ReportFlagGlyph } from './ScoutReportDetail';
import { reportMatchLabel } from './report-match-label';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Dialog, IconButton, Message, Page, Row, Search, styles } from '../components/ui';
import { DialogContents, Field } from '../components/edit';
import { request, type Scout } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';

type ScouterReport = {
  uuid: string;
  startTime?: string | null;
  flagged?: boolean;
  reliability?: string;
  scouter: Scout;
  teamMatchData: { key: string; teamNumber: number; matchType: string; matchNumber: number; tournament?: { name?: string } | null };
};
export const scouterDirectory = (archived: boolean, signal?: AbortSignal) =>
  request<Scout[]>('/v1/manager/scoutershift/scouters?archived=' + archived, { signal });

export function archiveScouter(id: string, archived: boolean) {
  return request('/v1/manager/' + (archived ? 'unarchive' : 'archive') + '/uuid/' + encodeURIComponent(id), { method: 'POST' });
}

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
    signal => request<ScouterReport[]>('/v1/manager/scouterreports?' + queryString, { signal }));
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

export function ScouterProfile({ id, archiveOrigin, current }: { id: string; archiveOrigin: boolean; current: boolean }) {
  const { back, profile, notice } = useDashboard();
  const directory = useLoad(id, async signal => {
    const first = (await scouterDirectory(archiveOrigin, signal)).find(scout => scout.uuid === id);
    if (first) return { scout: first, archived: archiveOrigin };
    const other = (await scouterDirectory(!archiveOrigin, signal)).find(scout => scout.uuid === id);
    if (!other) throw new Error('Scouter not found.');
    return { scout: other, archived: !archiveOrigin };
  });
  const [override, setOverride] = useState<typeof directory.data>();
  const [modal, setModal] = useState<'rename' | 'archive'>();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const item = override ?? directory.data;
  const canEdit = profile.role === 'SCOUTING_LEAD';

  async function save(action: 'rename' | 'archive') {
    if (!item || busy || !canEdit) return;
    setBusy(true);
    try {
      if (action === 'rename') {
        await request('/v1/manager/scoutername', { method: 'PUT', body: { scouterUuid: item.scout.uuid, newName: draft.trim() } });
        setOverride({ ...item, scout: { ...item.scout, name: draft.trim() } });
      } else {
        await archiveScouter(item.scout.uuid, item.archived);
        setOverride({ ...item, archived: !item.archived });
      }
      setModal(undefined);
      notice(action === 'rename' ? 'Scouter renamed' : item.archived ? 'Scouter restored' : 'Scouter archived');
    } catch (error) { notice((error as Error).message, true); }
    finally { setBusy(false); }
  }

  return <Page title={item ? item.scout.name + (item.archived ? ' · Archived' : '') : 'Scouter profile'} back={back} wideActions={canEdit}
    action={item && canEdit ? <View style={{ flexDirection: 'row' }}>
      <IconButton label="Rename scouter" icon="Rename" onPress={() => { setDraft(item.scout.name); setModal('rename'); }} />
      <IconButton label={item.archived ? 'Restore scouter' : 'Archive scouter'} icon={item.archived ? 'Restore' : 'Archive'} onPress={() => setModal('archive')} />
    </View> : undefined}>
    <Message {...directory} retry={directory.reload} />
    {item && <ScouterReports scouter={id} name={item.scout.name} current={current} />}
    <Dialog open={!!modal} title={modal === 'rename' ? 'Rename scouter' : item?.archived ? 'Restore scouter?' : 'Archive scouter?'}
      close={() => { if (!busy) setModal(undefined); }}>
      <DialogContents>
        {modal === 'rename' ? <Field label="Name" value={draft} onChangeText={setDraft} /> :
          <Text style={styles.text}>{item?.scout.name}</Text>}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <Button secondary label="Cancel" disabled={busy} onPress={() => setModal(undefined)} />
          <Button label={modal === 'rename' ? 'Rename' : item?.archived ? 'Restore' : 'Archive'}
            disabled={busy || (modal === 'rename' && (!draft.trim() || item?.scout.name === draft.trim()))}
            onPress={() => { if (modal) void save(modal); }} />
        </View>
      </DialogContents>
    </Dialog>
  </Page>;
}
