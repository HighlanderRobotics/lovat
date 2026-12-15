import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Animated, PanResponder, Pressable, Text, View } from 'react-native';
import { Button, Dialog, IconButton, Message, Page, Row, Search, colors, styles } from '../components/ui';
import { DialogContents, Field } from '../components/edit';
import { request, type Scout } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';

type WireShift = {
  uuid: string;
  startMatchOrdinalNumber: number;
  endMatchOrdinalNumber: number;
  team1: Scout[]; team2: Scout[]; team3: Scout[];
  team4: Scout[]; team5: Scout[]; team6: Scout[];
};
type Shift = { id?: string; start: string; end: string; stations: Scout[][] };
const stationKeys = ['team1', 'team2', 'team3', 'team4', 'team5', 'team6'] as const;
const stationPairs = [[3, 0], [4, 1], [5, 2]] as const;
const names = ['Red 1', 'Red 2', 'Red 3', 'Blue 1', 'Blue 2', 'Blue 3', 'Unassigned'];
const emptyShift = (): Shift => ({ start: '', end: '', stations: names.map(() => []) });

export function Shifts({ current }: { current: boolean }) {
  const { back, event, go, profile, scheduleState } = useDashboard();
  const canEdit = profile.role === 'SCOUTING_LEAD';
  const path = event ? '/v1/manager/tournament/' + event.key + '/scoutershifts' : null;
  const result = useLoad(current ? path : null, signal => request<{ hash: string; data: WireShift[] }>(path!, { signal }));
  const shifts = result.data?.data ?? [];
  return <Page title="Scouter Shifts" back={back} footer={event && canEdit ? <View style={styles.flexText}><Button label="Add Shift" onPress={() => go({ name: 'shift-edit' })} /></View> : undefined}>
    <Message {...result} retry={result.reload} empty={event ? result.data && !shifts.length ? 'No shifts scheduled' : undefined : 'Choose a tournament'} />
    {shifts.map(row => <Row key={row.uuid} card title={'Matches ' + row.startMatchOrdinalNumber + '–' + row.endMatchOrdinalNumber}
      subtitle={stationKeys.reduce((sum, key) => sum + row[key].length, 0) + ' assigned'}
      onPress={canEdit ? () => go({ name: 'shift-edit', id: row.uuid }) : undefined} />)}
    <Button label="View Schedule" secondary onPress={() => { scheduleState.reload(); back(); }} />
  </Page>;
}

type Landing = { x: number; y: number; width: number; height: number };
function DragCard({ scout, begin, hover, drop, onPress }: {
  scout: Scout; begin: () => void; hover: (x: number, y: number) => void;
  drop: (x: number, y: number) => void; onPress: () => void;
}) {
  const offset = useRef(new Animated.ValueXY()).current;
  const dragging = useRef(false);
  const callbacks = useRef({ begin, hover, drop, onPress });
  callbacks.current = { begin, hover, drop, onPress };
  const handlers = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: () => true,
    onPanResponderGrant: () => { dragging.current = false; callbacks.current.begin(); },
    onPanResponderMove: (_, gesture) => {
      if (Math.abs(gesture.dx) + Math.abs(gesture.dy) < 6 && !dragging.current) return;
      dragging.current = true;
      offset.setValue({ x: gesture.dx, y: gesture.dy });
      callbacks.current.hover(gesture.moveX, gesture.moveY);
    },
    onPanResponderRelease: (_, gesture) => {
      offset.setValue({ x: 0, y: 0 });
      if (dragging.current) callbacks.current.drop(gesture.moveX, gesture.moveY);
      else { callbacks.current.drop(-1, -1); callbacks.current.onPress(); }
    },
    onPanResponderTerminate: () => { offset.setValue({ x: 0, y: 0 }); callbacks.current.drop(-1, -1); },
    onPanResponderTerminationRequest: () => !dragging.current,
  }), [offset]);
  const initials = scout.name.trim().split(/\s+/u).filter(Boolean).slice(0, 2).map(name => Array.from(name)[0]).join('').toUpperCase();
  return <Animated.View {...handlers.panHandlers}
    style={{ zIndex: 9, elevation: 6, transform: offset.getTranslateTransform(), minWidth: 0 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Move ' + scout.name} onPress={onPress}
      style={[styles.card, { minHeight: 46, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, paddingVertical: 5 }]}>
      <View aria-hidden style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.field,
        alignItems: 'center', justifyContent: 'center' }}>
        <Text style={styles.caption}>{initials}</Text>
      </View>
      <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.text, styles.flexText, { minWidth: 0 }]}>{scout.name}</Text>
      <Text aria-hidden style={styles.caption}>⋮⋮</Text>
    </Pressable>
  </Animated.View>;
}

export function ShiftEditor({ id }: { id?: string }) {
  const { event, back, notice, profile, scheduleState } = useDashboard();
  const canEdit = profile.role === 'SCOUTING_LEAD';
  const path = event ? '/v1/manager/tournament/' + event.key + '/scoutershifts' : null;
  const result = useLoad(canEdit ? path : null, signal => request<{ data: WireShift[] }>(path!, { signal }));
  const scouts = useLoad(canEdit ? 'activeScouters' : null, signal => request<Scout[]>('/v1/manager/scoutershift/scouters?archived=false', { signal }));
  const [draft, setDraft] = useState<Shift>();
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState('');
  const [moving, setMoving] = useState<Scout>();
  const [landing, setLanding] = useState(-1);
  const targets = useRef<(ComponentRef<typeof View> | null)[]>([]);
  const bounds = useRef<(Landing | undefined)[]>([]);
  const original = result.data?.data.find(shift => shift.uuid === id);
  const shift = draft ?? (original ? { id, start: String(original.startMatchOrdinalNumber), end: String(original.endMatchOrdinalNumber),
    stations: [...stationKeys.map(key => original[key]), []] } : emptyShift());
  const start = Number(shift.start);
  const end = Number(shift.end);
  const valid = start >= 1 && end >= start && !result.data?.data.some(row => row.uuid !== id
    && row.startMatchOrdinalNumber <= end && row.endMatchOrdinalNumber >= start);
  const available = scouts.data?.filter(scout => !shift.stations.flat().some(person => person.uuid === scout.uuid)
    && scout.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const targetAt = (x: number, y: number) => bounds.current.findIndex(item =>
    item && item.x <= x && x <= item.x + item.width && item.y <= y && y <= item.y + item.height);
  function move(scout: Scout, target: number) {
    setMoving(undefined);
    if (target === -1) return;
    setDraft({ ...shift, stations: shift.stations.map((station, index) => index === target
      ? station.some(item => item.uuid === scout.uuid) ? station : [...station, scout]
      : station.filter(item => item.uuid !== scout.uuid)) });
  }
  async function submit(remove = false) {
    if (!canEdit || !path || saving || (!remove && !valid)) return;
    setSaving(true);
    try {
      if (remove && id) await request('/v1/manager/scoutershifts/' + id, { method: 'DELETE' });
      else await request(id ? '/v1/manager/scoutershifts/' + id : path, { method: 'POST', body: {
        startMatchOrdinalNumber: start, endMatchOrdinalNumber: end,
        ...Object.fromEntries(stationKeys.map((key, index) => [key, shift.stations[index].map(scout => scout.uuid)])),
      } });
      scheduleState.reload();
      notice(remove ? 'Shift deleted' : 'Shift saved');
      back();
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  const showEditor = !!result.data && (!id || !!original);
  const station = (index: number) => <View key={names[index]} testID={'shift-station-' + index}
    ref={view => { targets.current[index] = view; }} collapsable={false}
    style={{ flex: 1, gap: 4, minWidth: 0, minHeight: 65, borderRadius: 7, borderWidth: 1, padding: 7,
      borderColor: landing === index ? colors.accent : index < 3 ? colors.red : index < 6 ? colors.blue : colors.border }}>
    <Text style={styles.caption}>{names[index]}</Text>
    {shift.stations[index].map(scout => <DragCard key={scout.uuid} scout={scout} begin={() => {
      bounds.current = [];
      targets.current.forEach((target, number) => target?.measureInWindow((x, y, width, height) => { bounds.current[number] = { x, y, width, height }; }));
    }} hover={(x, y) => setLanding(targetAt(x, y))} drop={(x, y) => { move(scout, targetAt(x, y)); setLanding(-1); }}
      onPress={() => setMoving(scout)} />)}
    {index === 6 && <Button secondary label="Add Scouter" onPress={() => { setQuery(''); setPicking(true); }} />}
  </View>;
  if (!canEdit) return <Page title="Scouting assignments" back={back}><Message empty="Read-only access" /></Page>;
  return <Page title={id ? 'Edit Shift' : 'Add Shift'} back={back} compact
    action={id && original ? <IconButton label="Delete shift" icon="Delete" tone="danger" onPress={() => setDeleting(true)} /> : undefined}
    footer={showEditor ? <View style={styles.flexText}><Button label="Save Shift" disabled={saving || !valid} onPress={() => void submit()} /></View> : undefined}>
    <Message {...result} retry={result.reload} empty={result.data && id && !original ? 'Shift unavailable' : undefined} />
    {showEditor && <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={styles.flexText}><Field label="Start match" keyboardType="number-pad" value={shift.start}
          onChangeText={value => { if (/^\d*$/.test(value)) setDraft({ ...shift, start: value }); }} /></View>
        <View style={styles.flexText}><Field label="End match" keyboardType="number-pad" value={shift.end}
          onChangeText={value => { if (/^\d*$/.test(value)) setDraft({ ...shift, end: value }); }} /></View>
      </View>
      {!!shift.start && !!shift.end && !valid && <Text style={[styles.caption, { color: '#f0a09e' }]}>Enter a match range that does not overlap another shift.</Text>}
      {stationPairs.map(pair => <View key={pair[0]} style={{ flexDirection: 'row', gap: 8 }}>{pair.map(station)}</View>)}
      <View style={{ flexDirection: 'row' }}>{station(6)}</View>
    </>}
    <Dialog open={picking} title="Add Scouter" close={() => setPicking(false)}>
      <Search value={query} onChange={setQuery} placeholder="Search scouters" />
      <DialogContents>
        <Message {...scouts} retry={scouts.reload} empty={scouts.data && !available.length ? 'No matching scouters' : undefined} />
        {available.map(scout => <Row key={scout.uuid} title={scout.name} onPress={() => { move(scout, 6); setPicking(false); }} />)}
      </DialogContents>
    </Dialog>
    <Dialog open={!!moving} title={moving?.name ?? ''} close={() => setMoving(undefined)}>
      {names.map((name, index) => <Row key={name} title={name} onPress={() => { if (moving) move(moving, index); }} />)}
    </Dialog>
    <Dialog open={deleting} title="Delete Shift?" close={() => { if (!saving) setDeleting(false); }}>
      <Button label="Delete Shift" disabled={saving} onPress={() => void submit(true)} />
    </Dialog>
  </Page>;
}
