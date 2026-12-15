import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { Button as MagnoliaButton, Icon as MagnoliaIcon, IconButton as MagnoliaIconButton } from '@highlanderrobotics/magnolia-react-native/v2';
import { randomUUID } from 'expo-crypto';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Button, Dialog, Message, TeamLogo, colors, styles } from '../components/ui';
import { Field } from '../components/edit';
import { WhiteboardMarkerControls, type MarkerDirection } from './WhiteboardMarkerControls';
import { ApiError, request, saveWorkspaceResource, workspace, type Profile, type Resource } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import { boardPoint, eraseBoardAt, phases, readBoard, type Board, type Marker, type Phase, type Plan, type Point, type Stroke } from './strategy-board';

const fieldWidth = 367.628;
const fieldHeight = 748;
const selectedColors = ['#dddddd', '#ff3b40', '#ffd500', '#22c45b', '#008cff'];
const additionalColors = ['#ffffff', '#bdbdbd', '#757575', '#000000', '#ff3b40', '#ff8c00', '#ffd500', '#b4d932',
  '#22c45b', '#00bfa5', '#00bcd4', '#008cff', '#3747dc', '#7c4dff', '#b842d1', '#ff4081'];
const undoIcon = require('../../assets/whiteboard-undo.svg');
const redoIcon = require('../../assets/whiteboard-redo.svg');
const eraserIcon = require('../../assets/whiteboard-eraser.svg');

import { apiOrigin } from '../lib/api-origin';
import { acknowledgeBoardSave, boardStorageKey, prepareBoardSave, queueBoard, readBoardQueue, rejectBoardSave, migrateWhiteboardDraft,
  type BoardQueue, type BoardScope } from './whiteboard-save';
type Interaction = { kind: 'marker'; team: number; board: Board } | { kind: 'ink'; stroke: Stroke } | { kind: 'erase'; board: Board };
type History = { past: Board[]; future: Board[] };
const shortHex = /^#[0-9a-f]{6}$/i;

export function FieldBoard({ width, height, strokes, children }: {
  width: number; height: number; strokes: Stroke[]; children?: ReactNode;
}) {
  return <View style={{ width, height, backgroundColor: colors.bg, overflow: 'hidden' }}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={require('../../assets/field.svg')} contentFit="contain" accessibilityLabel="2026 competition field"
        style={{ position: 'absolute', width: height, height: width, left: (width - height) / 2, top: (height - width) / 2,
          transform: [{ rotate: '-90deg' }] }} />
      <Svg width={width} height={height} viewBox={`0 0 ${fieldWidth} ${fieldHeight}`} preserveAspectRatio="none">
        {strokes.map(stroke => stroke.points.length === 1
          ? <Circle key={stroke.id} cx={stroke.points[0][0] * fieldWidth} cy={stroke.points[0][1] * fieldHeight} r={stroke.width / 2} fill={stroke.color} />
          : <Polyline key={stroke.id} points={stroke.points.map(([x, y]) => (x * fieldWidth) + ',' + (y * fieldHeight)).join(' ')}
            stroke={stroke.color} strokeWidth={stroke.width} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
      </Svg>
    </View>
    {children}
  </View>;
}

export function Whiteboard({ matchKey, initialPhase, current }: { matchKey?: string; initialPhase?: string; current: boolean }) {
  const { event, matches, profile, roster, back, notice } = useDashboard();
  const size = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const match = matches.find(row => row.key === matchKey);
  const phase: Phase = initialPhase && Object.hasOwn(phases, initialPhase) ? initialPhase as Phase : 'auto';
  const canEdit = profile.role === 'SCOUTING_LEAD' && (!matchKey || !!match);
  const red = match?.red.map(slot => slot.number) ?? [];
  const blue = match?.blue.map(slot => slot.number) ?? [];
  const own = profile.team?.team.number;
  const scope: BoardScope | undefined = matchKey && event && own != null ? {
    origin: apiOrigin, account: profile.id, team: own, event: event.key, match: matchKey, phase,
  } : undefined;
  const storage = scope && boardStorageKey(scope);
  const allowed = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    allowed.current = current && canEdit ? storage : undefined;
    return () => { allowed.current = undefined; };
  }, [current, canEdit, storage]);
  const resource = useLoad(matchKey && event ? JSON.stringify([event.key, matchKey, storage, canEdit]) : null, async signal => {
    const rows = await workspace<Plan>('strategies', signal);
    const record = rows.find(row => row.value.matchKey === matchKey && row.value.eventId === event?.key);
    if (!storage || !scope || !canEdit) return { record, queue: {} as BoardQueue };
    const raw = await AsyncStorage.getItem(storage);
    if (raw != null || !record || !scope.account || signal.aborted) return { record, queue: readBoardQueue(raw, scope) };
    // Legacy records only identify account/match/phase. A matching server-issued
    // revision binds one to this board; an unverified legacy draft is left alone.
    const oldKey = ['lovat.dashboard.board-draft', scope.account, scope.match, scope.phase].join(':');
    const legacy = await AsyncStorage.getItem(oldKey);
    if (!legacy || signal.aborted) return { record, queue: {} as BoardQueue };
    const migrated = migrateWhiteboardDraft(legacy, record.revision, scope, randomUUID);
    if (migrated.latest) {
      await AsyncStorage.setItem(storage, JSON.stringify(migrated));
      await AsyncStorage.removeItem(oldKey).catch(() => {});
    }
    return { record, queue: migrated };
  });
  const [record, setRecord] = useState<Resource<Plan>>();
  const [draft, setDraft] = useState<Board>();
  const [queue, setQueue] = useState<BoardQueue>({});
  const [live, setLive] = useState<Board>();
  const [ink, setInk] = useState(selectedColors[0]);
  const [eraser, setEraser] = useState(false);
  const [palette, setPalette] = useState(false);
  const [custom, setCustom] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();
  const conflict = queue.conflict === true;
  const [reload, showReload] = useState(false);
  const [exitAfterSave, setExitAfterSave] = useState(false);
  const [history, setHistory] = useState<History>({ past: [], future: [] });
  const active = useRef<Interaction | undefined>(undefined);
  const queueRef = useRef<BoardQueue>({});
  const dispatching = useRef(false);
  const savedRevision = useRef('new');
  const localWrites = useRef<Promise<unknown>>(Promise.resolve());
  const leaving = useRef(false);
  const width = Math.max(0, Math.min(size.width - 26, fieldWidth, (size.height - safe.top - safe.bottom - 105) * fieldWidth / fieldHeight));
  const height = width * fieldHeight / fieldWidth;
  const board = (canEdit ? draft : undefined) ?? readBoard(record?.value, phase, red, blue);

  useEffect(() => {
    if (!resource.data || leaving.current) return;
    const { record, queue: cached } = resource.data;
    setRecord(record);
    savedRevision.current = record?.revision ?? 'new';
    const staleUnsent = !cached.command && !!cached.latest && cached.latest.baseRevision !== savedRevision.current;
    const restored = staleUnsent ? { ...cached, conflict: true } : cached;
    queueRef.current = restored;
    setQueue(restored);
    setDraft(restored.latest?.board ?? readBoard(record?.value, phase, red, blue));
    setFailure(restored.latest && !restored.conflict ? 'You have a saved whiteboard draft. Review it, then tap Retry to sync.' : undefined);
    // The match and phase are fixed for this route. Do not reload the board mid-stroke.
  }, [resource.data]);

  function persist(next: BoardQueue) {
    queueRef.current = next;
    setQueue(next);
    if (!storage) return Promise.resolve();
    const write = localWrites.current.catch(() => {}).then(() => next.latest
      ? AsyncStorage.setItem(storage, JSON.stringify(next))
      : AsyncStorage.removeItem(storage));
    localWrites.current = write;
    return write;
  }

  useEffect(() => {
    if (!resource.data || !queue.latest || !match || !event || !scope || !storage || !current || !canEdit || saving || failure || conflict) return;
    const timer = setTimeout(async () => {
      if (dispatching.current || allowed.current !== storage || leaving.current) return;
      const base: Plan = record?.value ?? {
        id: 'match:' + match.key, eventId: event.key, matchKey: match.key, label: match.label, private: false,
        participants: [...red, ...blue], notes: {}, boards: { auto: [], teleop: [], endgame: [] }, updatedAt: '',
      };
      const prepared = prepareBoardSave(queueRef.current, base, savedRevision.current, phase);
      dispatching.current = true;
      setSaving(true);
      try {
        // Persist one immutable command before making the request. New drawing updates only latest.
        await persist(prepared);
        if (prepared.conflict || !prepared.command || allowed.current !== storage) return;
        const actor = await request<Profile | null>('/v1/manager/profile');
        if (allowed.current !== storage || actor?.id !== scope.account || actor.role !== 'SCOUTING_LEAD' || actor.team?.team.number !== scope.team) {
          throw new Error('Your account or access changed. No board update was sent.');
        }
        const { command } = prepared;
        const result = await saveWorkspaceResource('strategies', command.plan, command.revision, command.key);
        setRecord(result);
        savedRevision.current = result.revision;
        await persist(acknowledgeBoardSave(queueRef.current, command.key, result.revision));
      } catch (error) {
        if (prepared.command && error instanceof ApiError && (error.status === 412 || error.status === 409)) {
          await persist(rejectBoardSave(queueRef.current, prepared.command.key)).catch(() => {});
        } else {
          setFailure(error instanceof Error ? error.message : 'Could not save the whiteboard.');
        }
      } finally {
        dispatching.current = false;
        setSaving(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [resource.data, queue, match?.key, event?.key, record, storage, saving, failure, conflict, canEdit, current]);

  function change(next: Board, addHistory = true) {
    if (!canEdit || conflict || leaving.current) return;
    if (addHistory) setHistory(previous => ({ past: [...previous.past.slice(-49), board], future: [] }));
    setDraft(next);
    if (storage) {
      const updated = queueBoard(queueRef.current, {
        board: next, commandId: randomUUID(), baseRevision: savedRevision.current, updatedAt: new Date().toISOString(),
      });
      void persist(updated).catch(() => setFailure('Could not keep the whiteboard draft on this device.'));
    }
  }

  function undo(direction: 'past' | 'future') {
    const next = history[direction].at(-1);
    if (!next) return;
    const other = direction === 'past' ? 'future' : 'past';
    setHistory({ ...history, [direction]: history[direction].slice(0, -1), [other]: [...history[other], board] });
    change(next, false);
  }

  function leave() {
    if (canEdit && queueRef.current.latest && !failure && !conflict) { setExitAfterSave(true); return; }
    leaving.current = true;
    back();
  }
  useEffect(() => {
    if (!exitAfterSave || (queue.latest && !failure && !conflict)) return;
    leaving.current = true;
    back();
  }, [exitAfterSave, queue.latest, failure, conflict, back]);
  useEffect(() => {
    if (!current) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => listener.remove();
    // Navigation updates the handler when this route is on top.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, back, failure, conflict, canEdit]);

  function pendingDiscard() {
    if (!storage || allowed.current !== storage || dispatching.current) return;
    const saved = queueRef.current;
    dispatching.current = true;
    void persist({}).then(() => {
      setFailure(undefined); setDraft(undefined); setHistory({ past: [], future: [] });
      showReload(false); resource.reload();
    }, error => {
      queueRef.current = saved;
      setQueue(saved);
      notice((error as Error).message, true);
    }).finally(() => { dispatching.current = false; });
  }

  const enabled = canEdit && !resource.loading && !resource.error && !conflict && !exitAfterSave;
  const point = (gesture: GestureResponderEvent): Point => boardPoint(gesture.nativeEvent.locationX, gesture.nativeEvent.locationY, width, height);
  function begin(event: GestureResponderEvent) {
    if (!enabled) return;
    const p = point(event);
    const size = Math.min(54, width * 0.16);
    const marker = board.markers.find(item => Math.abs((item.x - p[0]) * width) <= size / 2 &&
      Math.abs((item.y - p[1]) * height) <= size / 2);
    if (marker) active.current = { kind: 'marker', team: marker.team, board };
    else if (eraser) {
      const next = { ...board, strokes: eraseBoardAt(board.strokes, p) };
      active.current = { kind: 'erase', board: next };
      setLive(next);
    } else if (board.strokes.length < 500) {
      active.current = { kind: 'ink', stroke: { id: randomUUID(), color: ink, width: 3, points: [p] } };
      setLive({ ...board, strokes: [...board.strokes, active.current.stroke] });
    }
  }

  function move(event: GestureResponderEvent) {
    const action = active.current;
    if (!action) return;
    const p = point(event);
    if (action.kind === 'marker') {
      action.board = { ...action.board, markers: action.board.markers.map(item => item.team === action.team ? { team: item.team, x: p[0], y: p[1] } : item) };
      setLive(action.board);
    } else if (action.kind === 'erase') {
      action.board = { ...action.board, strokes: eraseBoardAt(action.board.strokes, p) };
      setLive(action.board);
    } else {
      const last = action.stroke.points.at(-1)!;
      if (action.stroke.points.length >= 4096 || Math.hypot(last[0] - p[0], last[1] - p[1]) < 0.002) return;
      action.stroke = { ...action.stroke, points: [...action.stroke.points, p] };
      setLive({ ...board, strokes: [...board.strokes, action.stroke] });
    }
  }

  function finish() {
    const action = active.current;
    active.current = undefined;
    setLive(undefined);
    if (!action) return;
    if (action.kind === 'ink') change({ ...board, strokes: [...board.strokes, action.stroke] });
    else if (action.kind === 'marker' ? action.board !== board : action.board.strokes.length !== board.strokes.length) change(action.board);
  }

  function nudge(marker: Marker, direction: MarkerDirection) {
    if (!current || !enabled || active.current) return;
    const [x, y] = boardPoint(marker.x + (direction === 'left' ? -0.02 : direction === 'right' ? 0.02 : 0),
      marker.y + (direction === 'up' ? -0.02 : direction === 'down' ? 0.02 : 0), 1, 1);
    if (x === marker.x && y === marker.y) return;
    change({ ...board, markers: board.markers.map(item => item.team === marker.team ? { ...item, x, y } : item) });
  }

  const tool = (label: string, icon: ReactNode, action: () => void, selected = false) =>
    <MagnoliaIconButton label={label} icon={icon} variant="secondary" style={selected ? { borderWidth: 1, borderColor: colors.accent } : undefined} size="medium"
      accessibilityState={{ selected }} onPress={action} />;
  const exit = () => tool('Exit whiteboard', <MagnoliaIcon name="x" />, leave);

  const showBoard = !resource.loading && !resource.error && (!matchKey || !!match);
  return <View style={[styles.fill, { alignItems: 'center', justifyContent: 'center', gap: 4 }]}>
    {showBoard ? <View testID="whiteboard-drawing-area" onStartShouldSetResponder={() => enabled} onResponderGrant={begin} onResponderMove={move} onResponderRelease={finish}
      onResponderTerminate={() => { active.current = undefined; setLive(undefined); }} style={{ borderColor: colors.border, borderWidth: 1 }}>
      <FieldBoard width={width} height={height} strokes={(live ?? board).strokes}>
        {(live ?? board).markers.map(marker => {
          const diameter = Math.min(54, width * 0.16);
          return <View key={marker.team}
            pointerEvents="none" style={{ position: 'absolute', left: marker.x * width - diameter / 2, top: marker.y * height - diameter / 2,
              width: diameter, height: diameter, borderRadius: 8, borderWidth: 4, borderColor: red.includes(marker.team) ? '#a72d31' : '#3436b2',
              backgroundColor: colors.panel, overflow: 'hidden' }}>
            <WhiteboardMarkerControls team={marker.team} enabled={enabled && current} onNudge={direction => nudge(marker, direction)}>
              <TeamLogo team={roster.get(marker.team) ?? { number: marker.team, name: '' }} />
            </WhiteboardMarkerControls>
          </View>;
        })}
      </FieldBoard>
    </View> : <View style={{ width: '86%' }}>
      <Message {...resource} retry={resource.reload} empty={matchKey && !match && !resource.loading ? 'Match unavailable' : undefined} />
    </View>}
    {enabled && <View style={{ width: '100%', paddingHorizontal: 10, gap: 2 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {(['past', 'future'] as const).map(direction => <MagnoliaButton key={direction} variant="tertiary" size="medium"
          disabled={!history[direction].length} onPress={() => undo(direction)}
          icon={<Image source={direction === 'past' ? undoIcon : redoIcon} style={{ width: 24, height: 24 }} contentFit="contain" />}>
          {direction === 'past' ? 'Undo' : 'Redo'}
        </MagnoliaButton>)}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        {selectedColors.map(color => <Swatch key={color} color={color} size={Math.min(40, Math.max(26, Math.floor((size.width - 166) / 5)))}
          selected={!eraser && ink === color} choose={() => { setInk(color); setEraser(false); }} />)}
        {tool('More colors', <MagnoliaIcon name="ellipsis" />, () => setPalette(true))}
        {tool('Eraser', <Image source={eraserIcon} tintColor={colors.text}
          style={{ width: 24, height: 24 }} contentFit="contain" />, () => setEraser(!eraser), eraser)}
        {exit()}
      </View>
    </View>}
    {exitAfterSave ? <Text style={styles.caption}>Saving whiteboard…</Text> : !enabled && exit()}
    {canEdit && !!failure && <View style={{ position: 'absolute', bottom: 86, left: 12, right: 12 }}>
      <Message error={failure} retry={() => {
        void persist(queueRef.current).then(() => setFailure(undefined), () => {});
      }} />
    </View>}
    {canEdit && conflict && <View style={{ position: 'absolute', bottom: 86, left: 12, right: 12, gap: 5 }}>
      <Text style={[styles.card, styles.text]}>This whiteboard changed on another device. Your draft is kept here.</Text>
      <Button label="Load shared board" onPress={() => showReload(true)} />
    </View>}
    <Dialog open={reload} title="Load shared whiteboard?" close={() => showReload(false)}>
      <Text style={styles.text}>Discard this device’s unsaved changes and load the team’s latest board.</Text>
      <Button label="Load shared board" onPress={() => {
        if (dispatching.current) return;
        pendingDiscard();
      }} />
      <Button label="Cancel" secondary onPress={() => showReload(false)} />
    </Dialog>
    <Dialog open={palette} title="Color palette" close={() => setPalette(false)}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {additionalColors.map(color => <Swatch key={color} color={color} selected={!eraser && ink === color}
          choose={() => { setInk(color); setEraser(false); setPalette(false); }} />)}
      </View>
      <Field label="Custom color" placeholder="#b59aff" value={custom} onChangeText={setCustom} autoCapitalize="none" />
      <Button label="Use color" disabled={!shortHex.test(custom.trim())} onPress={() => {
        setInk(custom.trim()); setEraser(false); setPalette(false);
      }} />
    </Dialog>
  </View>;
}

function Swatch({ color, selected, choose, size = 38 }: { color: string; selected: boolean; choose: () => void; size?: number }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={'Ink ' + color} accessibilityState={{ selected }} onPress={choose}
    hitSlop={4} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: selected ? 2 : 1,
      borderColor: selected ? colors.accent : '#ffffff45' }} />;
}
