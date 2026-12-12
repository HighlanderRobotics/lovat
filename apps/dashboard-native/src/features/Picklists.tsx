import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { randomUUID } from 'expo-crypto';
import Slider from '@react-native-community/slider';
import { Button, Dialog, DialogBackdrop, Icon, IconButton, Message, Page, Row, Search, TeamLogo, ToastNotice, colors, styles } from '../components/ui';
import { TeamTint } from '../components/TeamTint';
import { Field, DialogContents } from '../components/edit';
import { request } from '../lib/api';
import { teamSearch, useDashboard } from '../lib/navigation';
import { useLoad } from '../lib/load';
import { shareCsv } from '../lib/shareCsv';
import { TeamRow } from './Home';
import { CheckboxRow } from './Settings';
import {
  hasWeights, moveTeam, picklistCsv, readWeights, snapshotPicklist, weightFields,
  type LocalPicklist, type PicklistKind, type ScoredTeam, type Weights,
} from './picklist-model';
import { DesktopPicklistTable } from './DesktopPicklistTable';
import { showWideNavigation } from '../lib/wide-navigation';
import { localPicklists, saveLocalPicklist, scorePicklist, scoreQuery } from './picklist-store';

type RemoteKind = Exclude<PicklistKind, 'local'>;
type Entry = { uuid: string; name: string; author?: { username?: string }; tournamentKey?: string };
type RemotePicklist = Entry & { teams?: number[] } & Record<string, unknown>;
const endpoint = (kind: RemoteKind) => '/v1/manager/' + (kind === 'manual' ? 'mutablepicklists' : 'picklists');
const scoreLabel = (score?: number | null) => score != null && Number.isFinite(score)
  ? score.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—';
const flagFields = {
  rank: 'Tournament Ranking', totalPoints: 'Total Points', autoPoints: 'Auto Points', teleopPoints: 'Teleop Points',
  totalDefenseTime: 'Defense Time', fuelPerSecond: 'Scoring Rate', totalFuelOutputted: 'Total Throughput',
};

export function Picklists({ current }: { current: boolean }) {
  const { profile, go } = useDashboard();
  const [query, setQuery] = useState('');
  const canEdit = profile.role === 'SCOUTING_LEAD';
  const result = useLoad(current ? 'picklists' : null, async signal => {
    const local = (await localPicklists(profile.id)).map(list => ({
      ...list, author: { username: profile.username ?? profile.email }, kind: 'local' as const,
    }));
    if (!profile.team) return { rows: local };
    const shared = await Promise.allSettled((['manual', 'weighted'] as const).map(async kind =>
      (await request<Entry[]>(endpoint(kind), { signal })).map(entry => ({ ...entry, kind }))));
    const remote = shared.flatMap(source => source.status === 'fulfilled' ? source.value : []);
    return { rows: [...local, ...remote], error: shared.some(source => source.status === 'rejected')
      ? 'Some shared picklists could not be loaded.' : undefined };
  });
  const items = result.data?.rows.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  return <Page title="Picklists" large compact action={canEdit ? <IconButton label="Create picklist" icon="+" onPress={() => go({ name: 'picklist-edit' })} /> : undefined}>
    <Search value={query} onChange={setQuery} placeholder="Search picklists" />
    <Message {...result} retry={result.reload} error={result.error ?? result.data?.error}
      empty={result.data && !items.length ? query.trim() ? 'No matching picklists' : 'No picklists yet' : undefined} />
    {items.map(entry => <Row key={entry.kind + entry.uuid} title={entry.name}
      subtitle={entry.author?.username ? 'Created by ' + entry.author.username : 'Shared with team'}
      onPress={() => go({ name: 'picklist', id: entry.uuid, kind: entry.kind })} />)}
  </Page>;
}

export function PicklistEditor({ draft }: { draft?: LocalPicklist }) {
  const { event, profile, back, go, notice } = useDashboard();
  const [name, setName] = useState(draft?.name ?? '');
  const [weights, setWeights] = useState<Weights>(draft?.weights ?? readWeights(undefined));
  const [busy, setBusy] = useState(false);
  const key = draft?.tournamentKey ?? event?.key;
  const query = key && hasWeights(weights) ? scoreQuery(key, weights, draft?.flags ?? []) : null;
  const rankings = useLoad(query, signal => scorePicklist(query!, signal));
  if (profile.role !== 'SCOUTING_LEAD') return <Page title="Picklist" back={back}><Message empty="Read-only access" /></Page>;
  async function save() {
    if (!name.trim() || !key || !rankings.data || busy) return;
    setBusy(true);
    const uuid = draft?.uuid ?? randomUUID();
    try {
      const next = snapshotPicklist({
        uuid, name: name.trim(), weights, tournamentKey: key, flags: draft?.flags, snapshot: [], updatedAt: '',
      }, rankings.data, draft?.manualOrder);
      await saveLocalPicklist(profile.id, uuid, next);
      notice(draft ? 'Picklist updated' : 'Picklist created');
      go({ name: 'picklist', id: uuid, kind: 'local' }, { replace: true });
    } catch (error) { notice((error as Error).message, true); }
    finally { setBusy(false); }
  }
  return <Page title={draft ? 'Edit Picklist' : 'Create Picklist'} back={back}
    footer={<View style={styles.flexText}><Button label={draft ? 'Save changes' : 'Create Picklist'} onPress={() => void save()}
      disabled={!name.trim() || !rankings.data || busy} /></View>}>
    <Field label="Name" placeholder="Name" value={name} onChangeText={setName} />
    {(Object.entries(weightFields) as [keyof Weights, string][]).map(([metric, label]) => <WeightSlider key={metric} label={label}
      weight={weights[metric]} set={value => setWeights(values => ({ ...values, [metric]: value }))} />)}
    <Text style={styles.section}>Weighted ranking preview</Text>
    <Message {...rankings} retry={rankings.reload}
      empty={!key ? 'Choose a tournament' : !hasWeights(weights) ? 'Set at least one weight above zero' :
        rankings.data && !rankings.data.length ? 'No team data to rank' : undefined} />
    {rankings.data?.map((item, index) => <Row key={item.team} title={String(item.team)} detail={scoreLabel(item.result)}
      leading={<Text style={[styles.caption, { width: 28 }]}>{index + 1}</Text>} />)}
  </Page>;
}

function WeightSlider({ label, weight, set }: { label: string; weight: number; set: (weight: number) => void }) {
  const [display, show] = useState(weight);
  return <View style={{ minHeight: 52, gap: 3 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={styles.caption}>{label}</Text><Text style={[styles.caption, { color: colors.accent }]}>{display}x</Text>
    </View>
    <Slider accessibilityLabel={label} minimumValue={0} maximumValue={10} step={1} minimumTrackTintColor={colors.accent}
      maximumTrackTintColor="#424242" thumbTintColor={colors.text} value={weight} onValueChange={show}
      onSlidingComplete={value => { show(value); set(value); }} />
  </View>;
}

const sheetIcons = {
  share: require('../../assets/picklist-share.svg'),
  edit: require('../../assets/picklist-edit.svg'),
  unlock: require('../../assets/picklist-unlock.svg'),
  duplicate: require('../../assets/picklist-duplicate.svg'),
  export: require('../../assets/picklist-export.svg'),
  delete: require('../../assets/picklist-delete.svg'),
  close: require('../../assets/picklist-close.svg'),
};
type MenuItem = { icon: keyof typeof sheetIcons; label: string; action: () => void };

function SettingsSheet({ title, close, actions }: { title: string; close: () => void; actions: MenuItem[] }) {
  return <Modal visible transparent animationType="slide" onRequestClose={close}>
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <DialogBackdrop label="Dismiss settings" close={close} />
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.panel, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, borderTopLeftRadius: 18, borderTopRightRadius: 18 }}>
        <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: '#666', alignSelf: 'center' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, marginTop: 8 }}>
          <Text style={[styles.text, styles.flexText]} numberOfLines={1}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={close}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={sheetIcons.close} style={{ width: 20, height: 20 }} contentFit="contain" />
          </Pressable>
        </View>
        {actions.map(action => <Pressable key={action.label} accessibilityRole="button" onPress={action.action}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image source={sheetIcons[action.icon]} style={{ width: 20, height: 20 }} contentFit="contain" />
          <Text style={[styles.text, action.icon === 'delete' && { color: '#ff8581' }]}>{action.label}</Text>
        </Pressable>)}
      </SafeAreaView>
      <ToastNotice />
    </View>
  </Modal>;
}

const rowHeight = 62;
function DragHandle({ number, index, length, start, move, end }: {
  number: number; index: number; length: number; start: (y: number) => void;
  move: (index: number, y: number) => void; end: () => void;
}) {
  const current = useRef({ index, length, start, move, end });
  current.current = { index, length, start, move, end };
  const gesture = useRef({ index: 0 });
  const controller = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: (event, state) => {
      gesture.current = { index: current.current.index };
      current.current.start(state.y0 || event.nativeEvent.pageY);
    },
    onPanResponderMove: (_, state) => current.current.move(gesture.current.index + state.dy / rowHeight, state.moveY),
    onPanResponderRelease: () => current.current.end(),
    onPanResponderTerminate: () => current.current.end(),
    onPanResponderTerminationRequest: () => false,
  })).current;
  return <View {...controller.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={'Reorder team ' + number}
    accessibilityValue={{ min: 1, max: length, now: index + 1 }}
    accessibilityActions={[{ name: 'decrement', label: 'Move up' }, { name: 'increment', label: 'Move down' }]}
    onAccessibilityAction={event => {
      current.current.move(index + (event.nativeEvent.actionName === 'decrement' ? -1 : 1), -1);
      current.current.end();
    }}
    style={{ width: 26, alignItems: 'center', justifyContent: 'center', minHeight: 52 }}>
    <Text style={[styles.text, { fontSize: 20 }]}>⠿</Text>
  </View>;
}

export function Picklist({ id, kind, current }: { id: string; kind: PicklistKind; current: boolean }) {
  const { back, go, event, roster, profile, notice } = useDashboard();
  const admin = profile.role === 'SCOUTING_LEAD';
  const { width } = useWindowDimensions();
  const result = useLoad(current ? kind + ':' + id : null, async signal => {
    if (kind !== 'local') return { remote: await request<RemotePicklist>(endpoint(kind) + '/' + encodeURIComponent(id), { signal }) };
    const local = (await localPicklists(profile.id)).find(list => list.uuid === id);
    if (!local) throw new Error('Picklist unavailable.');
    return { local };
  });
  const [saved, setSaved] = useState<LocalPicklist>();
  const [order, setOrder] = useState<number[]>();
  const [menu, showMenu] = useState(false);
  const [confirm, setConfirm] = useState<'unlock' | 'reset' | 'delete'>();
  const [filter, setFilter] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [teamQuery, setTeamQuery] = useState('');
  const [flagDialog, showFlags] = useState(false);
  const [chosenFlags, setFlags] = useState<string[]>();
  const [pendingFlags, setPendingFlags] = useState<string[]>([]);
  const [rename, setRename] = useState<string>();
  const [remove, setRemove] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState<number>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const drag = useRef<{ frame?: number; index: number; scrollOrigin: number; y: number } | undefined>(undefined);
  const offset = useRef(0);
  const viewport = useRef(0);
  const loaded = result.data?.local;
  const local = saved && (!loaded || saved.updatedAt > loaded.updatedAt) ? saved : loaded;
  const remote = result.data?.remote;
  const data = local ?? remote;
  const key = data?.tournamentKey ?? event?.key;
  const weights = local?.weights ?? readWeights(remote);
  const flags = chosenFlags ?? local?.flags ?? [];
  const weighted = !!data && kind !== 'manual' && !!key && hasWeights(weights);
  const query = current && weighted ? scoreQuery(key!, weights, flags) : null;
  const rankings = useLoad(query, signal => scorePicklist(query!, signal));
  const scores = rankings.data ?? local?.snapshot ?? [];
  const scored = new Map(scores.map(row => [row.team, row]));
  const unlocked = kind === 'manual' || !!local?.manualOrder;
  const baseline = local?.manualOrder ?? remote?.teams ?? scores.map(row => row.team);
  const ordered = order ?? baseline;
  const visible = ordered.filter(number => !filter?.trim() || (number + ' ' + (roster.get(number)?.name ?? '')).toLowerCase().includes(filter.trim().toLowerCase()));

  const canReorder = admin && unlocked && !filter?.trim();
  const canAddTeam = admin && unlocked;
  const openTeam = (number: number) => go({ name: 'picklist-team', title: data?.name ?? 'Picklist', number, score: scored.get(number) });
  const desktopTable = DesktopPicklistTable.available && ordered.length > 0 && showWideNavigation(width, { name: 'picklist', id, kind })
    ? <DesktopPicklistTable visible={visible} ordered={ordered} roster={roster} scores={scored} flags={flagFields}
      openTeam={openTeam} manual={unlocked} edit={admin && unlocked ? {
        move: canReorder && !busy ? (source, target) =>
          setOrder(previous => {
            const current = previous ?? baseline;
            const next = moveTeam(current, source, current.indexOf(target));
            return next === current ? previous : next;
          }) : undefined,
        remove: canReorder && !busy ? setRemove : undefined,
      } : undefined} /> : null;

  useEffect(() => () => { if (drag.current?.frame) cancelAnimationFrame(drag.current.frame); }, []);

  function draft(name = data?.name ?? 'Picklist'): LocalPicklist {
    return { uuid: local?.uuid ?? randomUUID(), name, weights, flags, snapshot: scores, tournamentKey: key,
      manualOrder: unlocked ? ordered : undefined, updatedAt: new Date().toISOString() };
  }
  async function perform(action: () => Promise<void>) {
    if (busy || !data) return;
    setBusy(true);
    try { await action(); }
    catch (error) { notice((error as Error).message, true); }
    finally { setBusy(false); }
  }
  async function saveOrder() {
    await perform(async () => {
      if (kind === 'manual') {
        await request(endpoint('manual') + '/' + encodeURIComponent(id), { method: 'PUT', body: { name: data!.name, teams: ordered } });
        result.reload();
      } else if (local) {
        const next = snapshotPicklist(draft(), scores, ordered);
        await saveLocalPicklist(profile.id, next.uuid, next);
        setSaved(next);
      }
      setOrder(undefined);
      notice('Order saved');
    });
  }
  async function duplicate(suffix = 'copy', manualOrder = unlocked ? ordered : undefined) {
    const next = snapshotPicklist({ ...draft(data!.name + ' ' + suffix), uuid: randomUUID() }, scores, manualOrder);
    await saveLocalPicklist(profile.id, next.uuid, next);
    showMenu(false);
    setConfirm(undefined);
    go({ name: 'picklist', id: next.uuid, kind: 'local' }, { replace: suffix === 'manual' });
    notice(suffix === 'manual' ? 'Picklist unlocked' : 'Picklist duplicated');
  }
  function ask(action: 'unlock' | 'reset' | 'delete') { showMenu(false); setConfirm(action); }
  async function apply() {
    await perform(async () => {
      if (confirm === 'delete' && local) {
        await saveLocalPicklist(profile.id, local.uuid);
        setConfirm(undefined); back(); notice('Picklist deleted');
      } else if (confirm && local && confirm !== 'delete') {
        if (confirm === 'reset' && !rankings.data) throw new Error('Load the weighted ranking before resetting this picklist.');
        const next = snapshotPicklist(draft(), scores, confirm === 'unlock' ? ordered : undefined);
        await saveLocalPicklist(profile.id, next.uuid, next);
        setSaved(next); setOrder(undefined); setFilter(undefined); setConfirm(undefined);
      } else if (confirm === 'unlock') await duplicate('manual', ordered);
    });
  }
  function move(number: number, approximate: number, y: number) {
    const state = drag.current;
    if (state && y >= 0) { state.index = approximate; state.y = y; }
    const scrollRows = state ? (offset.current - state.scrollOrigin) / rowHeight : 0;
    const target = Math.max(0, Math.min(ordered.length - 1, Math.round(approximate + scrollRows)));
    setOrder(previous => moveTeam(previous ?? baseline, number, target));
  }
  function start(number: number, y: number) {
    setDragging(number);
    drag.current = { scrollOrigin: offset.current, y, index: ordered.indexOf(number) };
    const tick = () => {
      const now = drag.current;
      if (!now) return;
      const amount = now.y < 88 ? -7 : now.y > viewport.current ? 7 : 0;
      if (amount) scroll.current?.scrollTo({ y: Math.max(0, offset.current + amount), animated: false });
      move(number, now.index, now.y);
      now.frame = requestAnimationFrame(tick);
    };
    if (viewport.current > 0) drag.current.frame = requestAnimationFrame(tick);
  }
  function finish() {
    if (drag.current?.frame) cancelAnimationFrame(drag.current.frame);
    drag.current = undefined; setDragging(undefined);
  }
  const menuItems: MenuItem[] = [];
  if (admin && data) {
    if (local && !unlocked) menuItems.push({ icon: 'share', label: 'Share to team', action: () => void perform(async () => {
      await request(endpoint('weighted'), { method: 'POST', body: { name: local.name, ...weights } });
      showMenu(false); notice('Shared with team');
    }) });
    if (kind === 'manual') menuItems.push({ icon: 'edit', label: 'Rename picklist', action: () => { showMenu(false); setRename(data.name); } });
    else menuItems.push({ icon: 'edit', label: local ? 'Edit picklist' : 'Edit a local copy', action: () => {
      showMenu(false); go({ name: 'picklist-edit', draft: local ? draft() : { ...draft(data.name + ' copy'), uuid: randomUUID() } });
    } });
    if (kind !== 'manual') menuItems.push({ icon: 'unlock', label: unlocked ? 'Reset to weighted mode' : 'Unlock Picklist',
      action: () => ask(unlocked ? 'reset' : 'unlock') });
    menuItems.push({ icon: 'duplicate', label: 'Duplicate', action: () => void perform(() => duplicate()) });
  }
  menuItems.push({ icon: 'export', label: 'Export as CSV', action: () => void perform(async () => {
    showMenu(false); await shareCsv(data!.name, picklistCsv(ordered, scores, number => roster.get(number)?.name ?? ''));
  }) });
  if (kind !== 'manual') menuItems.push({ icon: 'edit', label: 'Metric tags', action: () => { showMenu(false); setPendingFlags(flags); showFlags(true); } });
  menuItems.push({ icon: 'edit', label: 'Search teams', action: () => { showMenu(false); setFilter(''); } });
  if (admin && local) menuItems.push({ icon: 'delete', label: 'Delete', action: () => ask('delete') });

  return <Page title={data?.name ?? 'Picklist'} back={back}
    action={data ? <IconButton label="Picklist settings" icon="PicklistSettings" onPress={() => showMenu(true)} /> : undefined}
    scrollProps={{ ref: scroll, scrollEnabled: dragging === undefined, scrollEventThrottle: 16,
      onLayout: event => { viewport.current = event.nativeEvent.layout.y + event.nativeEvent.layout.height - 36; },
      onScroll: event => { offset.current = event.nativeEvent.contentOffset.y; } }}
    footer={admin && unlocked && data ? <>
      {canAddTeam && <View style={styles.flexText}><Button secondary label="Add team" onPress={() => { setTeamQuery(''); setPicking(true); }} /></View>}
      <View style={styles.flexText}><Button label="Save order" disabled={busy || !order || data === undefined} onPress={() => void saveOrder()} /></View>
    </> : undefined}>
    <Message {...result} retry={result.reload} />
    {data && <>
      {filter !== undefined && <Search value={filter} onChange={setFilter} placeholder="Search teams" autoFocus />}
      {admin && local?.manualOrder && <Pressable accessibilityRole="button" onPress={() => ask('reset')}>
        <Text style={[styles.text, { color: colors.accent, textDecorationLine: 'underline' }]}>Reset to weighted mode</Text>
      </Pressable>}
      {!desktopTable && <View style={{ flexDirection: 'row', paddingHorizontal: 5, alignItems: 'center' }}>
        {!unlocked && <Text style={[styles.caption, { width: 50 }]}>Rank</Text>}
        <Text style={[styles.caption, styles.flexText]}>Team</Text><Text style={[styles.caption, { marginRight: 24 }]}>Score</Text>
      </View>}
      {!unlocked && <Message {...rankings} loading={rankings.loading && !scores.length} retry={rankings.reload}
        empty={!key ? 'Choose a tournament' : !rankings.loading && !ordered.length ? 'No team data' : undefined} />}
      {desktopTable ?? visible.map(number => {
        const index = ordered.indexOf(number);
        const team = roster.get(number) ?? { number, name: '' };
        const score = scored.get(number);
        return <View key={number} style={{ flexDirection: 'row', alignItems: 'center', height: 52 }}>
          {!unlocked && <Text style={[styles.section, { width: 42, textAlign: 'center', fontSize: 27 }]}>{index + 1}</Text>}
          <View style={[styles.card, { flex: 1, flexDirection: 'row', paddingHorizontal: 6, paddingVertical: 0, opacity: dragging === number ? 0.65 : 1 }]}>
            <TeamTint number={number} />
            {canReorder && <DragHandle number={number} index={index} length={ordered.length} start={y => start(number, y)}
              move={(target, y) => move(number, target, y)} end={finish} />}
            <Pressable accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 52 }}
              onPress={() => openTeam(number)}>
              <TeamLogo team={team} />
              <View style={styles.flexText}>
                <Text style={styles.text}>{number}</Text>
                <Text style={[styles.caption, { lineHeight: 14 }]} numberOfLines={1}>{team.name || String(number)}</Text>
                {!!score?.flags?.length && <Text style={[styles.caption, { color: colors.accent, lineHeight: 13, fontSize: 10 }]}
                  numberOfLines={1}>{score.flags.map(flag => (flag.type === 'rank' ? '#' : '') + scoreLabel(flag.result)).join(' · ')}</Text>}
              </View>
              <Text style={[styles.section, { fontSize: 26, marginHorizontal: 4 }]}>{scoreLabel(score?.result)}</Text>
              <Icon name="Chevron" />
            </Pressable>
            {canReorder && <Pressable accessibilityRole="button" accessibilityLabel={'Remove team ' + number} hitSlop={7}
              onPress={() => setRemove(number)}
              style={{ paddingHorizontal: 5, justifyContent: 'center' }}><Text style={styles.caption}>×</Text></Pressable>}
          </View>
        </View>;
      })}
      {!visible.length && (unlocked || !!filter?.trim() && ordered.length > 0) && <Message empty={filter?.trim() ? 'No matching teams' : 'No teams in this picklist'} />}
    </>}
    {menu && data && <SettingsSheet title={data.name} actions={menuItems} close={() => showMenu(false)} />}
    <Dialog open={!!confirm} title={confirm === 'delete' ? 'Delete picklist?' : confirm === 'reset' ? 'Reset manual order?' : 'Unlock teams?'}
      close={() => { if (!busy) setConfirm(undefined); }}>
      <Text style={styles.text}>{confirm === 'delete' ? 'This removes this local picklist.' :
        confirm === 'reset' ? 'Your manual order will be replaced by the current weighted order.' :
          'This will allow teams to be moved up and down the picklist. It will remove the weighted sort that is currently applied.'}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <Button secondary label="Cancel" onPress={() => setConfirm(undefined)} disabled={busy} />
        <Button label={confirm === 'delete' ? 'Delete' : confirm === 'reset' ? 'Reset' : 'Unlock'} onPress={() => void apply()} disabled={busy} />
      </View>
    </Dialog>
    <Dialog open={rename !== undefined} title="Rename picklist" close={() => { if (!busy) setRename(undefined); }}>
      <Field label="Name" value={rename ?? ''} onChangeText={setRename} />
      <Button label="Rename" disabled={!rename?.trim() || busy} onPress={() => void perform(async () => {
        await request(endpoint('manual') + '/' + encodeURIComponent(id), {
          method: 'PUT', body: { name: rename!.trim(), teams: baseline },
        });
        setRename(undefined); result.reload(); notice('Picklist renamed');
      })} />
    </Dialog>
    <Dialog open={remove !== undefined} title={'Remove team ' + (remove ?? '') + '?'} close={() => setRemove(undefined)}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <Button secondary label="Cancel" onPress={() => setRemove(undefined)} />
        <Button label="Remove" onPress={() => { setOrder(ordered.filter(number => number !== remove)); setRemove(undefined); }} />
      </View>
    </Dialog>
    <Dialog open={picking} title="Add team" close={() => setPicking(false)}>
      <Search value={teamQuery} onChange={setTeamQuery} placeholder="Search teams" autoFocus />
      <DialogContents>{teamSearch(roster.values(), teamQuery).filter(team => !ordered.includes(team.number)).slice(0, 35).map(team =>
        <TeamRow key={team.number} number={team.number} onPress={() => { setOrder([...ordered, team.number]); setPicking(false); }} />)}</DialogContents>
    </Dialog>
    <Dialog open={flagDialog} title="Metric tags" close={() => showFlags(false)}>
      <DialogContents>
        {Object.entries(flagFields).map(([key, label]) =>
          <CheckboxRow key={key} label={label} checked={pendingFlags.includes(key)}
            toggle={() => setPendingFlags(values => values.includes(key) ? values.filter(flag => flag !== key) : [...values, key])} />)}
        <Button label="Apply" onPress={() => {
          if (!local || !admin) { setFlags(pendingFlags); showFlags(false); return; }
          void perform(async () => {
            const next = { ...local, flags: pendingFlags, updatedAt: new Date().toISOString() };
            await saveLocalPicklist(profile.id, local.uuid, next);
            setSaved(next); showFlags(false);
          });
        }} />
      </DialogContents>
    </Dialog>
  </Page>;
}
