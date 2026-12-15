import { stationCoverage } from './coverage-markers';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View, type ListRenderItem } from 'react-native';
import { Image } from 'expo-image';
import { Button, Dialog, IconButton, MatchCard, Message, Page, Row, Search, Segmented, colors, styles } from '../components/ui';
import { Field, DialogContents } from '../components/edit';
import { request, type Match, type Scout, type Slot } from '../lib/api';
import { useDashboard } from '../lib/navigation';
import { useLoad } from '../lib/load';
import { coverageItems, type CoverageItem, type ShiftRange } from './coverage-groups';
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
  return <Page title="Scouting" large wideActions scroll={false}
    action={<View style={{ flexDirection: 'row' }}>
      {tab === 'Scouters' && <IconButton label="Archived scouters" icon="Archive" onPress={() => go({ name: 'scouters', archived: true })} />}
      <IconButton label="Scan QR codes" icon="Scan" onPress={() => go({ name: 'report-scanner' })} />
    </View>}
    sticky={<Segmented items={tabs} selected={tab} onSelect={setTab} />}
    footerStyle={tab === 'Schedule' ? styles.assignmentFooter : undefined}
    footer={admin && tab !== 'Responses' ? <View style={styles.flexText}>
      <Button label={tab === 'Schedule' ? 'Manage assignments' : 'Add scouter'}
        onPress={() => tab === 'Schedule' ? go({ name: 'shifts' }) : setDialog({ kind: 'add' })} />
    </View> : undefined}>
    <View style={[styles.flexText, tab !== 'Schedule' && matrix.hidden]}><CoverageSchedule current={current && tab === 'Schedule'} hasFooter={admin} /></View>
    <ScrollView style={[styles.flexText, tab !== 'Scouters' && matrix.hidden]} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      <Directory archived={false} current={current && tab === 'Scouters'} revision={generation}
        onArchive={admin ? person => setDialog({ kind: 'archive', person }) : undefined} />
    </ScrollView>
    <ScrollView style={[styles.flexText, tab !== 'Responses' && matrix.hidden]} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      <ScouterReports current={current && tab === 'Responses'} />
    </ScrollView>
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

function CoverageSchedule({ current, hasFooter }: { current: boolean; hasFooter: boolean }) {
  const { event, matches, roster, scheduleState, go } = useDashboard();
  const [focusedKey, setFocused] = useState<string>();
  const [showLegend, setShowLegend] = useState(false);
  const openLegend = useCallback(() => setShowLegend(true), []);
  const focused = !scheduleState.unconfirmed ? matches.find(match => match.key === focusedKey) : undefined;
  // Match rows contain the actual coverage. Shift ranges only decorate the group boundaries.
  const shifts = useLoad(current && !scheduleState.unconfirmed && matches.length ? event?.key ?? null : null, signal => request<{
    data: ShiftRange[];
  }>('/v1/manager/tournament/' + event!.key + '/scoutershifts', { signal }));
  const showCoverage = !scheduleState.unconfirmed;
  const entries = useMemo(() => showCoverage ? coverageItems(matches, shifts.data?.data) : [],
    [showCoverage, matches, shifts.data]);
  const renderItem = useCallback<ListRenderItem<CoverageItem>>(({ item }) => item.kind === 'heading'
    ? <CoverageHeading title={item.title} openLegend={openLegend} />
    : <CoverageRow match={item.match} first={item.first} last={item.last} focus={setFocused} />, [openLegend]);
  return <>
    <FlatList testID="scouting-coverage-list" style={styles.flexText} contentContainerStyle={[matrix.list, hasFooter && matrix.listAboveFooter]}
      data={entries} keyExtractor={coverageKey} renderItem={renderItem}
      initialNumToRender={16} maxToRenderPerBatch={12} windowSize={3}
      ListHeaderComponent={<>
        <Message {...scheduleState} retry={scheduleState.reload}
          empty={!event ? 'Choose a tournament' : !scheduleState.loading && !matches.length ? 'Schedule not available' : undefined} />
        {shifts.error && <Message error={shifts.error} retry={shifts.reload} />}
        {scheduleState.unconfirmed && <Message empty="Scouting coverage needs a fresh schedule." />}
      </>} />
    <Dialog open={showLegend} title="How to read this table" close={() => setShowLegend(false)}>
      <DialogContents>
        <LegendRow label="No one assigned" scouters={[]} />
        <LegendRow label="Assigned, not submitted" scouters={[{ name: '', scouted: false }]} />
        <LegendRow label="One of two submitted" scouters={[{ name: '', scouted: true }, { name: '', scouted: false }]} />
        <LegendRow label="All assigned scouters submitted" scouters={[{ name: '', scouted: true }]} complete />
        <Button secondary label="Done" onPress={() => setShowLegend(false)} />
      </DialogContents>
    </Dialog>
    <Dialog open={!!focused} title={focused?.label ?? ''} close={() => setFocused(undefined)} cardOnly>
      {focused && <MatchCard match={focused} names={roster} coverage focus onPress={() => {
        setFocused(undefined);
        go({ name: 'match', key: focused.key });
      }} />}
    </Dialog>
  </>;
}

const stations = ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'] as const;
const markerAssets = {
  assigned: require('../../assets/coverage-assigned.svg'),
  unassigned: require('../../assets/coverage-unassigned.svg'),
  help: require('../../assets/coverage-help.svg'),
};

function CoverageDots({ scouters, alliance }: { scouters: Slot['scouters']; alliance: string }) {
  const shown = scouters.slice(0, scouters.length > 2 ? 1 : 2);
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={matrix.dots}>
    {!shown.length && <Image accessible={false} source={markerAssets.unassigned} style={matrix.dot} contentFit="contain" />}
    {shown.map((scout, i) => <Image key={i} accessible={false} source={markerAssets.assigned}
      style={[matrix.dot, scout.scouted && { backgroundColor: alliance }]} contentFit="contain" />)}
    {scouters.length > 2 && <Text numberOfLines={1} style={matrix.more}>+{scouters.length - 1}</Text>}
  </View>;
}

function LegendRow({ label, scouters, complete }: { label: string; scouters: Slot['scouters']; complete?: boolean }) {
  return <View style={matrix.legendRow}>
    <View style={[matrix.legendSample, complete && { backgroundColor: colors.red }]}><CoverageDots scouters={scouters} alliance={colors.red} /></View>
    <Text style={[styles.text, styles.flexText]}>{label}</Text>
  </View>;
}

const coverageKey = (item: CoverageItem) => item.key;

const CoverageHeading = memo(function CoverageHeading({ title, openLegend }: { title: string; openLegend: () => void }) {
  return <View style={[matrix.sheet, matrix.heading]}>
    <Text style={styles.text}>{title}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Coverage legend" onPress={openLegend} style={matrix.help}>
      <Image source={markerAssets.help} accessible={false} style={matrix.helpIcon} contentFit="contain" />
    </Pressable>
  </View>;
});

// Window individual matches rather than entire shifts. Dialogs remain outside the recycled rows.
const CoverageRow = memo(function CoverageRow({ match, first, last, focus }: {
  match: Match; first: boolean; last: boolean; focus: (key: string) => void;
}) {
  const matchLabel = (match.qualification ? 'Q' : 'E') + match.number;
  return <View style={[matrix.sheet, matrix.row, last && matrix.end]}>
    <Pressable accessibilityRole="button" accessibilityLabel={match.label}
      onPress={() => focus(match.key)} style={matrix.matchNumber}>
      <Text numberOfLines={1} style={matrix.label}>{matchLabel}</Text>
    </Pressable>
    {stations.map((station, i) => {
      const slot = i < 3 ? match.red[i] : match.blue[i - 3];
      const scouters = slot?.scouters ?? [];
      const state = stationCoverage(scouters, slot?.externalReports);
      const complete = scouters.length > 0 && scouters.every(scout => scout.scouted);
      const alliance = i < 3 ? colors.red : colors.blue;
      return <Pressable key={station} accessibilityRole="button" testID={match.key + '-' + station}
        accessibilityLabel={matchLabel + ', ' + station + (slot?.number ? ', team ' + slot.number : '') + ': ' + state.label}
        onPress={() => focus(match.key)} style={[matrix.cell, i === 0 && matrix.left, first && matrix.top,
          complete && { backgroundColor: alliance },
          i === 0 && first && matrix.topLeft, i === 5 && first && matrix.topRight,
          i === 0 && last && matrix.bottomLeft, i === 5 && last && matrix.bottomRight]}>
        <CoverageDots scouters={scouters} alliance={alliance} />
      </Pressable>;
    })}
  </View>;
});

const line = '#d9d9d9';
const matrix = StyleSheet.create({
  hidden: { display: 'none' },
  list: { paddingHorizontal: 26, paddingTop: 10, paddingBottom: 24 },
  listAboveFooter: { paddingBottom: 10 },
  sheet: { backgroundColor: colors.panel, borderColor: colors.border, borderLeftWidth: 1, borderRightWidth: 1, paddingHorizontal: 12 },
  heading: { paddingTop: 2, minHeight: 40, borderTopWidth: 1, borderTopLeftRadius: 7, borderTopRightRadius: 7,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  end: { paddingBottom: 12, marginBottom: 10, borderBottomWidth: 1, borderBottomLeftRadius: 7, borderBottomRightRadius: 7 },
  help: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  helpIcon: { width: 18, height: 18 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  matchNumber: { width: 42, alignItems: 'center', justifyContent: 'center', paddingRight: 4 },
  label: { fontSize: 12, color: colors.text },
  cell: { flex: 1, minWidth: 0, minHeight: 28, alignItems: 'center', justifyContent: 'center',
    borderRightWidth: 1, borderBottomWidth: 1, borderColor: line, backgroundColor: colors.panel, overflow: 'hidden' },
  left: { borderLeftWidth: 1 },
  top: { borderTopWidth: 1 },
  topLeft: { borderTopLeftRadius: 7 },
  topRight: { borderTopRightRadius: 7 },
  bottomLeft: { borderBottomLeftRadius: 7 },
  bottomRight: { borderBottomRightRadius: 7 },
  dots: { flexDirection: 'row', gap: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  more: { color: colors.text, fontSize: 9, lineHeight: 12 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendSample: { width: 38, height: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: line, borderRadius: 4 },
});
