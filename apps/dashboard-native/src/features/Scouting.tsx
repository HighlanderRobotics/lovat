import { stationCoverage } from './coverage-markers';
import { memo, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Dialog, IconButton, Message, Page, Row, Search, Segmented, colors, styles } from '../components/ui';
import { Field, DialogContents } from '../components/edit';
import { request, type Match, type Scout } from '../lib/api';
import { useDashboard } from '../lib/navigation';
import { useLoad } from '../lib/load';
import { coverageGroups, type ShiftRange } from './coverage-groups';
import { archiveScouter, scouterDirectory, ScouterReports } from './ScouterReports';

const tabs = ['Schedule', 'Scouters', 'Responses'];
type DirectoryMode = { kind: 'add' } | { kind: 'archive'; person: Scout };
type DirectoryRow = Scout & { reports?: number; missed?: number };

export function Scouting({ current }: { current: boolean }) {
  const { profile, go } = useDashboard();
  const [tab, setTab] = useState(tabs[0]);
  const [dialog, setDialog] = useState<DirectoryMode>();
  const [generation, setGeneration] = useState(0);
  const admin = profile.role === 'SCOUTING_LEAD';
  return <Page title="Scouting" large wideActions
    action={<View style={{ flexDirection: 'row' }}>
      {tab === 'Scouters' && <IconButton label="Archived scouters" icon="Archive" onPress={() => go({ name: 'scouters', archived: true })} />}
      <IconButton label="Scan QR codes" icon="Scan" onPress={() => go({ name: 'report-scanner' })} />
    </View>}
    sticky={<Segmented items={tabs} selected={tab} onSelect={setTab} />}
    footer={admin && tab !== 'Responses' ? <View style={styles.flexText}>
      <Button label={tab === 'Schedule' ? 'Manage assignments' : 'Add scouter'}
        onPress={() => tab === 'Schedule' ? go({ name: 'shifts' }) : setDialog({ kind: 'add' })} />
    </View> : undefined}>
    <View style={{ display: tab === 'Schedule' ? 'flex' : 'none', gap: 8 }}><CoverageSchedule current={current && tab === 'Schedule'} /></View>
    <View style={{ display: tab === 'Scouters' ? 'flex' : 'none', gap: 8 }}>
      <Directory archived={false} current={current && tab === 'Scouters'} revision={generation}
        onArchive={admin ? person => setDialog({ kind: 'archive', person }) : undefined} />
    </View>
    <View style={{ display: tab === 'Responses' ? 'flex' : 'none', gap: 8 }}><ScouterReports current={current && tab === 'Responses'} /></View>
    {!!dialog && <DirectoryDialog mode={dialog} archived={false} close={() => setDialog(undefined)} saved={() => {
      setDialog(undefined); setGeneration(value => value + 1);
    }} />}
  </Page>;
}

export function Scouters({ archived, current }: { archived: boolean; current: boolean }) {
  const { back, profile } = useDashboard();
  const [dialog, setDialog] = useState<DirectoryMode>();
  const [generation, setGeneration] = useState(0);
  return <Page title={archived ? 'Archived Scouters' : 'Scouters'} back={back}>
    <Directory archived={archived} current={current} revision={generation}
      onArchive={profile.role === 'SCOUTING_LEAD' ? person => setDialog({ kind: 'archive', person }) : undefined} />
    {!!dialog && <DirectoryDialog mode={dialog} archived={archived} close={() => setDialog(undefined)} saved={() => {
      setDialog(undefined); setGeneration(value => value + 1);
    }} />}
  </Page>;
}

function Directory({ archived, current, revision, onArchive }: {
  archived: boolean; current: boolean; revision: number; onArchive?: (person: Scout) => void;
}) {
  const { event, go, profile } = useDashboard();
  const admin = profile.role === 'SCOUTING_LEAD';
  const [query, setQuery] = useState('');
  const state = useLoad(current ? [archived, revision, event?.key].join(':') : null, async signal => {
    if (!admin) return scouterDirectory(archived, signal) as Promise<DirectoryRow[]>;
    const params = new URLSearchParams({ archived: String(archived), ...(event ? { tournamentKey: event.key } : {}) });
    const rows = await request<{ scouterUuid: string; scouterName: string; matchesScouted: number; missedMatches: number }[]>(
      '/v1/manager/scouterspage?' + params, { signal });
    return rows.map(row => ({ uuid: row.scouterUuid, name: row.scouterName, reports: row.matchesScouted, missed: row.missedMatches }));
  });
  const rows = (state.data ?? []).filter(scout => scout.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const gesture = useRef<{ x: number; y: number; handled: boolean } | undefined>(undefined);
  return <>
    <Search value={query} onChange={setQuery} placeholder="Search scouters" />
    <Message {...state} retry={state.reload} empty={state.data && !rows.length ? 'No scouters found' : undefined} />
    {rows.map(scout => <View key={scout.uuid}
      onTouchStart={event => { gesture.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, handled: false }; }}
      onTouchEnd={event => {
        const start = gesture.current;
        if (!start || !onArchive) return;
        const dx = event.nativeEvent.pageX - start.x;
        const dy = event.nativeEvent.pageY - start.y;
        if (dx > -50 || Math.abs(dy) > 35) return;
        start.handled = true;
        onArchive(scout);
      }}>
      <Row title={scout.name} subtitle={scout.reports === undefined ? undefined :
        scout.reports + (scout.reports === 1 ? ' report' : ' reports') + ' · ' + (scout.missed ?? 0) + ' missed'}
        onPress={() => {
          if (!gesture.current?.handled) go({ name: 'scouter-profile', id: scout.uuid, archived });
        }} />
    </View>)}
  </>;
}

function DirectoryDialog({ mode, archived, close, saved }: {
  mode: DirectoryMode; archived: boolean; close: () => void; saved: () => void;
}) {
  const { notice, scheduleState } = useDashboard();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const add = mode.kind === 'add';
  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      if (mode.kind === 'add') await request('/v1/manager/scouterdashboard', { method: 'POST', body: { name: name.trim() } });
      else await archiveScouter(mode.person.uuid, archived);
      saved();
      scheduleState.reload();
      notice(add ? 'Scouter added' : archived ? 'Scouter restored' : 'Scouter archived');
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Dialog open title={add ? 'Add scouter' : archived ? 'Restore scouter?' : 'Archive scouter?'} close={() => { if (!saving) close(); }}>
    <DialogContents>
      {mode.kind === 'add' ? <Field label="Name" value={name} onChangeText={setName} /> : <Text style={styles.text}>{mode.person.name}</Text>}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <Button secondary label="Cancel" disabled={saving} onPress={close} />
        <Button label={add ? 'Add scouter' : archived ? 'Restore' : 'Archive'} disabled={saving || (add && !name.trim())} onPress={() => void save()} />
      </View>
    </DialogContents>
  </Dialog>;
}

function CoverageSchedule({ current }: { current: boolean }) {
  const { event, matches, scheduleState } = useDashboard();
  const [focusedKey, setFocused] = useState<string>();
  const focused = !scheduleState.unconfirmed ? matches.find(match => match.key === focusedKey) : undefined;
  const shifts = useLoad(current ? event?.key ?? null : null, signal => request<{
    data: ShiftRange[];
  }>('/v1/manager/tournament/' + event!.key + '/scoutershifts', { signal }));
  const showCoverage = !scheduleState.unconfirmed && !shifts.loading;
  const groups = useMemo(() => showCoverage ? coverageGroups(matches, shifts.data?.data) : null,
    [showCoverage, matches, shifts.data]);
  return <>
    <Message {...scheduleState} retry={scheduleState.reload}
      empty={!event ? 'Choose a tournament' : !scheduleState.loading && !matches.length ? 'Schedule not available' : undefined} />
    <Message {...shifts} retry={shifts.reload} />
    {scheduleState.unconfirmed && <Message empty="Scouting coverage needs a fresh schedule." />}
    {groups && <CoverageGrid groups={groups} focus={setFocused} />}
    <Dialog open={!!focused} title={focused?.label ?? ''} close={() => setFocused(undefined)}>
      <DialogContents>{focused && (['red', 'blue'] as const).map(color => <View key={color} style={{ gap: 5 }}>
        <Text style={styles.caption}>{color === 'red' ? 'Red' : 'Blue'}</Text>
        {focused[color].map(slot => <Row key={slot.number} card title={String(slot.number)}
          subtitle={slot.scouters.map(scout => scout.name).join(', ') || 'Unassigned'}
          detail={slot.scouters.length ? slot.scouters.filter(scout => scout.scouted).length + '/' + slot.scouters.length : undefined} />)}
      </View>)}</DialogContents>
    </Dialog>
  </>;
}

// Selecting a match only updates the dialog, not every station in the grid.
const CoverageGrid = memo(function CoverageGrid({ groups, focus }: {
  groups: Match[][]; focus: (key: string) => void;
}) {
  return groups.map(group => <View key={group[0].key} style={[styles.card, { gap: 4 }]}>
    <Text style={styles.text}>{group[0].qualification ? 'Quals' : 'Eliminations'} {group[0].number}–{group.at(-1)?.number}</Text>
    {group.map(match => <Pressable accessibilityRole="button" key={match.key} accessibilityLabel={match.label}
      onPress={() => focus(match.key)} onLongPress={() => focus(match.key)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 22 }}>
      <Text style={[styles.caption, { width: 41 }]}>{match.qualification ? 'Q' : 'E'}{match.number}</Text>
      {[...match.red, ...match.blue].map((slot, index) => {
        const coverage = stationCoverage(slot.scouters);
        return <View key={index} style={{ flex: 1, minHeight: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5,
          borderColor: '#898989', backgroundColor: match.phase === 'Completed' ? index < 3 ? colors.red : colors.blue : colors.panel }}>
          <Text style={styles.caption}>{coverage.shown.join(' ')}</Text>
        </View>;
      })}
    </Pressable>)}
  </View>);
});
