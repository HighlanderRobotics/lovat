import { useRef, useState } from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { Image } from 'expo-image';
import { randomUUID } from 'expo-crypto';
import Svg, { Polyline } from 'react-native-svg';
import { Button, Dialog, IconButton, Message, Page, Row, Search, Segmented, TeamLogo, colors, styles } from '../components/ui';
import { DialogContents, Field } from '../components/edit';
import { request, resourcePath, workspace, type Resource } from '../lib/api';
import { useLoad } from '../lib/load';
import { teamSearch, useDashboard } from '../lib/navigation';
import { TeamRow } from './Home';

type Phase = 'auto' | 'transition' | 'inactive' | 'active' | 'endgame' | 'teleop';
type Stroke = { id: string; points: [number, number][]; width: number; color: string };
type Plan = {
  id: string; eventId: string; matchKey: string | null; label: string; private: boolean; participants: number[];
  notes: Record<string, string>; boards: Partial<Record<Phase, Stroke[]>>; updatedAt: string;
};
const phases = { auto: 'Auto', transition: 'Transition', inactive: 'Inactive', active: 'Active', endgame: 'Endgame' };
const pretty = (value?: number | null) => value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 1 });

export function Strategy() {
  const { go, profile } = useDashboard();
  return <Page title="Strategy" large>
    <Text style={styles.section}>Match Strategy</Text>
    <Row title="Match Plans" card onPress={() => go({ name: 'strategy-plan' })} />
    {profile.role === 'SCOUTING_LEAD' && <Row title="Quick Whiteboard" card onPress={() => go({ name: 'quick-board' })} />}
    <Text style={styles.section}>Analysis</Text>
    <Row title="Predicted Qualification Rankings" card onPress={() => go({ name: 'predicted-rankings' })} />
    <Row title="Match Predictor" card onPress={() => go({ name: 'predictor' })} />
    <Row title="Alliance Viewer" card onPress={() => go({ name: 'alliance-viewer' })} />
    <Row title="Alliance Selections" card onPress={() => go({ name: 'alliances' })} />
    <Row title="Export Data" card onPress={() => go({ name: 'export-data' })} />
  </Page>;
}

export function MatchPlans() {
  const { profile, matches, roster, back, go } = useDashboard();
  const [query, setQuery] = useState('');
  const own = profile.team?.team.number;
  const rows = matches.filter(match => [...match.red, ...match.blue].some(slot => slot.number === own))
    .filter(match => match.label.toLowerCase().includes(query.trim().toLowerCase()));
  return <Page title="Match Plans" back={back} compact>
    <Search placeholder="Search match plans" value={query} onChange={setQuery} />
    {rows.map(match => <Row key={match.key} title={match.label} subtitle={[...match.red, ...match.blue].map(slot => roster.get(slot.number)?.number ?? slot.number).join(', ')}
      card onPress={() => go({ name: 'match-strategy', key: match.key })} />)}
    {!rows.length && <Message empty="No match plans" />}
  </Page>;
}

type Forecast = { teamNumber: number; rankingPoints: number | null; matchesPlayed: number; wins: number; losses: number; ties: number };
export function PredictedRankings() {
  const { event, back, roster } = useDashboard();
  const [query, setQuery] = useState('');
  const result = useLoad(event?.key ?? null, signal => request<Forecast[]>(
    '/v1/analysis/qualrankingprediction?' + new URLSearchParams({ tournamentKey: event!.key }), { signal }));
  const numbers = new Set(teamSearch(roster.values(), query).map(team => team.number));
  const rows = (result.data ?? []).map((team, index) => ({ ...team, rank: index + 1 }))
    .filter(row => !query.trim() || numbers.has(row.teamNumber) || String(row.teamNumber).includes(query.trim()));
  return <Page title="Predicted Qual Rankings" back={back} compact>
    <Search placeholder="Search teams" value={query} onChange={setQuery} />
    <Message {...result} retry={result.reload} empty={result.data && !rows.length ? 'No rankings available' : undefined} />
    {rows.map(row => <View key={row.teamNumber} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={[styles.caption, { width: 28 }]}>{row.rank}</Text>
      <View style={styles.flexText}><TeamRow number={row.teamNumber} detail={[row.wins, row.losses, row.ties].join('–')} /></View>
    </View>)}
  </Page>;
}

type AllianceAnalysis = { totalPoints?: number | null; teams?: { team: number; averagePoints?: number | null }[] };
type Prediction = { redWinning: number | null; blueWinning: number | null; redAlliance: AllianceAnalysis; blueAlliance: AllianceAnalysis };
export function Predictor({ allianceOnly }: { allianceOnly: boolean }) {
  const { back, roster } = useDashboard();
  const [slots, setSlots] = useState<(number | null)[]>(Array(allianceOnly ? 3 : 6).fill(null));
  const [picker, setPicker] = useState<number>();
  const [query, setQuery] = useState('');
  const ready = slots.every(number => number != null);
  const params = new URLSearchParams(Object.fromEntries(slots.map((number, index) => [
    allianceOnly ? 'team' + (index + 1) : (index < 3 ? 'red' : 'blue') + (index % 3 + 1), String(number),
  ])));
  const data = useLoad<Prediction | AllianceAnalysis>(ready ? params.toString() : null, signal => request(
    '/v1/analysis/' + (allianceOnly ? 'alliance' : 'matchprediction') + '?' + params, { signal }));
  const predicted = data.data && 'redAlliance' in data.data ? data.data : undefined;
  const solo = data.data && !('redAlliance' in data.data) ? data.data : undefined;
  const show = (offset: number, color?: 'red' | 'blue') => <View style={{ gap: 6 }}>
    {!!color && <Text style={styles.caption}>{color === 'red' ? 'Red' : 'Blue'}</Text>}
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {slots.slice(offset, offset + 3).map((number, index) => {
        const team = number == null ? undefined : roster.get(number) ?? { number, name: '' };
        return <Pressable key={index} accessibilityRole="button" accessibilityLabel={team ? 'Change team ' + team.number : 'Choose team'}
          style={[styles.card, { minHeight: 90, flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 0, backgroundColor: color ? colors[color] : colors.panel }]}
          onPress={() => { setQuery(''); setPicker(offset + index); }}>
          {team ? <><TeamLogo team={team} /><Text style={styles.text}>{team.number}</Text><Text numberOfLines={1} style={styles.caption}>{team.name}</Text></> : <Text style={[styles.text, { textAlign: 'center' }]}>Choose Team</Text>}
        </Pressable>;
      })}
    </View>
  </View>;
  return <Page title={allianceOnly ? 'Alliance Viewer' : 'Match Predictor'} back={back}>
    {show(0, allianceOnly ? undefined : 'red')}
    {!allianceOnly && show(3, 'blue')}
    <Message {...data} retry={data.reload} />
    {predicted && <>
      <View style={{ flexDirection: 'row', gap: 4, marginVertical: 9 }}>
        {(['red', 'blue'] as const).map(side => {
          const chance = predicted[side === 'red' ? 'redWinning' : 'blueWinning'];
          return <View key={side} style={[styles.card, { flexGrow: chance ?? 0.5, flexBasis: 0, minWidth: 58, backgroundColor: colors[side], alignItems: 'center' }]}>
            <Text style={styles.text}>{chance == null ? '—' : pretty(chance * 100) + '%'}</Text>
          </View>;
        })}
      </View>
      <Row card title="Red" detail={pretty(predicted.redAlliance.totalPoints)} />
      <Row card title="Blue" detail={pretty(predicted.blueAlliance.totalPoints)} />
    </>}
    {solo && <>
      <Row card title="Total Points" detail={pretty(solo.totalPoints)} />
      {solo.teams?.map(team => <TeamRow key={team.team} number={team.team} detail={pretty(team.averagePoints)} />)}
    </>}
    <Dialog open={picker !== undefined} close={() => setPicker(undefined)} title="Select Team">
      <Search placeholder="Search teams" value={query} onChange={setQuery} />
      <DialogContents>
        {teamSearch(roster.values(), query).filter(team => !slots.includes(team.number)).slice(0, 30).map(team => <TeamRow key={team.number} number={team.number} onPress={() => {
          setSlots(slots.map((value, index) => index === picker ? team.number : value)); setPicker(undefined);
        }} />)}
        {picker !== undefined && slots[picker] != null && <Button label="Remove Team" secondary onPress={() => {
          setSlots(slots.map((value, index) => index === picker ? null : value)); setPicker(undefined);
        }} />}
      </DialogContents>
    </Dialog>
  </Page>;
}

type AllianceNotes = { revision: string; teams: number[]; notes: Record<string, string> };

export function MatchStrategy({ matchKey }: { matchKey: string }) {
  const { back, event, matches, notice, profile, roster, go } = useDashboard();
  const match = matches.find(row => row.key === matchKey);
  const own = profile.team?.team.number;
  const ally = match?.blue.some(slot => slot.number === own) ? 'blue' : 'red';
  const opponent = ally === 'red' ? 'blue' : 'red';
  const [tab, setTab] = useState('Overview');
  const [editor, setEditor] = useState<{ team: number; body: string }>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<AllianceNotes>();
  const path = '/v1/manager/alliance-notes/' + encodeURIComponent(matchKey);
  const notes = useLoad(tab === 'Notes' ? path : null, signal => request<AllianceNotes>(path, { signal }));
  const plans = useLoad(tab === 'Whiteboards' ? matchKey : null, signal => workspace<Plan>('strategies', signal));
  const plan = plans.data?.find(row => row.value.matchKey === matchKey)?.value;
  const actual = saved ?? notes.data;
  async function save() {
    if (!editor || !actual || saving) return;
    setSaving(true);
    try {
      setSaved(await request<AllianceNotes>(path, { method: 'PUT', body: editor,
        headers: { 'If-Match': JSON.stringify(actual.revision) } }));
      setEditor(undefined);
      notice('Note saved');
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Page title={match?.label ?? 'Match Strategy'} back={back}>
    {!match && <Message empty="Match unavailable" />}
    {match && <>
      {([ally, opponent] as const).map((side, index) => <View key={side} style={{ gap: 6 }}>
        {index === 1 && <Text style={[styles.caption, { alignSelf: 'center' }]}>vs</Text>}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {match[side].map(slot => {
            const team = roster.get(slot.number) ?? { number: slot.number, name: '' };
            return <Pressable key={slot.number} accessibilityRole="button" style={[styles.card, { flex: 1,
              minHeight: 85, paddingHorizontal: 3, gap: 3, borderColor: index === 0 && slot.number === own ? colors.accent : colors.border, alignItems: 'center' }]}
              onPress={() => go({ name: 'team', number: slot.number })}>
              <TeamLogo team={team} />
              <Text style={styles.text}>{slot.number}</Text>
              <Text numberOfLines={1} style={styles.caption}>{team.name}</Text>
            </Pressable>;
          })}
        </View>
      </View>)}
      <Segmented items={['Overview', 'Whiteboards', 'Notes']} selected={tab} onSelect={setTab} />
      {tab === 'Overview' && <>
        <Row card title={event?.name ?? 'Match'} detail={match.phase} />
        {match.scores && <Row card title="Score" detail={(match.scores.red.score ?? '—') + ' – ' + (match.scores.blue.score ?? '—')} />}
        <Button secondary label="Match Reports" onPress={() => go({ name: 'match', key: match.key })} />
      </>}
      {tab === 'Whiteboards' && <>
        <Message {...plans} retry={plans.reload} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(phases) as (keyof typeof phases)[]).map(phase => {
            const savedStrokes = plan?.boards[phase] ?? (phase === 'active' ? plan?.boards.teleop : undefined) ?? [];
            return <Pressable key={phase} accessibilityRole="button" style={[styles.card, { width: '48%', gap: 5, alignItems: 'center' }]}
              onPress={() => go({ name: 'match-board', key: matchKey, phase })}>
              <View style={{ width: '100%', aspectRatio: 1.88 }}>
                <Image source={require('../../assets/field.svg')} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="fill" />
                <Svg width="100%" height="100%" viewBox="0 0 188 100" preserveAspectRatio="none">
                  {savedStrokes.map(stroke => <Polyline key={stroke.id} fill="none" stroke={stroke.color} strokeWidth={stroke.width / 2}
                    strokeLinecap="round" points={stroke.points.map(([x, y]) => (x * 188) + ',' + (y * 100)).join(' ')} />)}
                </Svg>
              </View>
              <Text style={styles.text}>{phases[phase]}</Text>
            </Pressable>;
          })}
        </View>
      </>}
      {tab === 'Notes' && <>
        <Message {...notes} retry={notes.reload} />
        {actual?.teams.map(team => <View key={team} style={[styles.card, { gap: 6 }]}>
          <Row title={String(team)} subtitle={roster.get(team)?.name} onPress={() => setEditor({ team, body: actual.notes[String(team)] ?? '' })} />
          {!!actual.notes[String(team)] && <Text style={styles.text}>{actual.notes[String(team)]}</Text>}
        </View>)}
      </>}
    </>}
    <Dialog open={!!editor} title={editor ? 'Team ' + editor.team : ''} close={() => { if (!saving) setEditor(undefined); }}>
      {editor && <DialogContents>
        <Field label="Notes" multiline value={editor.body} onChangeText={body => setEditor({ ...editor, body })} />
        <Button label="Save Note" disabled={saving} onPress={() => void save()} />
      </DialogContents>}
    </Dialog>
  </Page>;
}

export function Whiteboard({ matchKey, initialPhase }: { matchKey?: string; initialPhase?: string }) {
  const { event, matches, profile, roster, back, notice } = useDashboard();
  const match = matches.find(row => row.key === matchKey);
  const [local, setLocal] = useState<Resource<Plan>>();
  const [phase, setPhase] = useState<keyof typeof phases>(initialPhase && initialPhase in phases ? initialPhase as keyof typeof phases : 'auto');
  const [draft, setDraft] = useState<Partial<Record<Phase, Stroke[]>>>({});
  const [writing, setWriting] = useState<Stroke>();
  const [saving, setSaving] = useState(false);
  const [drawColor, setColor] = useState('#b59aff');
  const [dirty, setDirty] = useState(false);
  const [leave, setLeave] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 1, height: 1 });
  const stroke = useRef<Stroke | undefined>(undefined);
  const newId = useRef<string | undefined>(undefined);
  const editable = profile.role === 'SCOUTING_LEAD';
  const result = useLoad(matchKey ?? null, async signal => {
    const rows = await workspace<Plan>('strategies', signal);
    return rows.find(row => row.value.matchKey === matchKey && row.value.eventId === event?.key);
  });
  const record = local ?? result.data;
  const own = profile.team?.team.number;
  const friend = match?.blue.some(slot => slot.number === own) ? 'blue' : 'red';
  const enemy = friend === 'red' ? 'blue' : 'red';
  const active = draft[phase] ?? record?.value.boards[phase] ?? (phase === 'active' ? record?.value.boards.teleop : undefined) ?? [];
  const point = (event: GestureResponderEvent): [number, number] => [
    Math.max(0, Math.min(1, event.nativeEvent.locationX / dimensions.width)),
    Math.max(0, Math.min(1, event.nativeEvent.locationY / dimensions.height)),
  ];
  function replace(strokes: Stroke[]) {
    setDraft(previous => ({ ...previous, [phase]: strokes }));
    if (matchKey) setDirty(true);
  }
  async function save() {
    if (!matchKey || !event || !match || saving || !dirty) return;
    const id = record?.id ?? (newId.current ??= 'local:' + randomUUID());
    const plan: Plan = record?.value ?? { id, eventId: event.key, matchKey, label: match.label, private: false,
      participants: [...match.red, ...match.blue].map(team => team.number), notes: {}, boards: { auto: [], teleop: [], endgame: [] }, updatedAt: '' };
    const updated = { ...plan, boards: { ...plan.boards, ...draft }, updatedAt: new Date().toISOString() };
    setSaving(true);
    try {
      const saved = await request<Resource<Plan>>(resourcePath('strategies', id), { method: 'PUT', body: updated,
        headers: { 'If-Match': JSON.stringify(record?.revision ?? 'new'), 'Idempotency-Key': randomUUID() } });
      setLocal(saved); setDirty(false); notice('Whiteboard saved');
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  const enabled = editable && !result.loading && !result.error && !saving && (!matchKey || !!match);
  return <Page title={match?.label ?? 'Quick Whiteboard'} back={() => dirty ? setLeave(true) : back()} compact
    footer={editable && matchKey ? <View style={styles.flexText}><Button label="Save Whiteboard" disabled={!dirty || saving} onPress={() => void save()} /></View> : undefined}>
    <Message {...result} retry={result.reload} />
    {match && <View style={{ gap: 4 }}>
      {([friend, enemy] as const).map((side, index) => <View key={side} style={{ gap: 4 }}>
        {index === 1 && <Text style={[styles.caption, { textAlign: 'center' }]}>vs</Text>}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {match[side].map(slot => <View key={slot.number} style={[styles.card, { flex: 1, backgroundColor: colors[side], alignItems: 'center' }]}>
            <TeamLogo team={roster.get(slot.number) ?? { number: slot.number, name: '' }} /><Text style={styles.text}>{slot.number}</Text>
          </View>)}
        </View>
      </View>)}
    </View>}
    {!!matchKey && <Segmented items={Object.values(phases)} selected={phases[phase]} onSelect={label => {
      const next = (Object.keys(phases) as (keyof typeof phases)[]).find(key => phases[key] === label);
      if (next) setPhase(next);
    }} />}
    {!result.loading && !result.error && <View style={{ aspectRatio: 1.88, backgroundColor: colors.field, borderRadius: 8, overflow: 'hidden' }}
      onLayout={event => setDimensions(event.nativeEvent.layout)}
      onStartShouldSetResponder={() => enabled}
      onResponderGrant={event => { stroke.current = { id: randomUUID(), color: drawColor, width: 3, points: [point(event)] }; setWriting(stroke.current); }}
      onResponderMove={event => {
        if (!stroke.current || stroke.current.points.length >= 4096) return;
        stroke.current = { ...stroke.current, points: [...stroke.current.points, point(event)] };
        setWriting(stroke.current);
      }}
      onResponderRelease={() => { if (stroke.current && active.length < 500) replace([...active, stroke.current]); stroke.current = undefined; setWriting(undefined); }}
      onResponderTerminate={() => { stroke.current = undefined; setWriting(undefined); }}>
      <View pointerEvents="none" style={{ flex: 1 }}>
        <Image source={require('../../assets/field.svg')} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="fill" />
        <Svg width="100%" height="100%">
          {[...active, ...(writing ? [writing] : [])].map(item => <Polyline key={item.id} fill="none" stroke={item.color} strokeWidth={item.width}
            strokeLinecap="round" strokeLinejoin="round" points={(item.points.length === 1 ? [...item.points, item.points[0]] : item.points)
              .map(([x, y]) => (x * dimensions.width) + ',' + (y * dimensions.height)).join(' ')} />)}
        </Svg>
      </View>
    </View>}
    {enabled && <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {['#b59aff', '#e37272', '#74a2e8', '#ffffff'].map(color => <Pressable key={color} accessibilityRole="button" accessibilityLabel={'Ink ' + color}
        accessibilityState={{ selected: drawColor === color }} onPress={() => setColor(color)} style={{ padding: 9 }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color, borderWidth: drawColor === color ? 3 : 0, borderColor: colors.border }} /></Pressable>)}
      <View style={styles.flexText} /><IconButton label="Undo" icon="↶" onPress={() => { if (active.length) replace(active.slice(0, -1)); }} />
    </View>}
    <Dialog title="Discard Whiteboard Changes?" open={leave} close={() => setLeave(false)}>
      <Button label="Discard Changes" secondary onPress={back} />
      <Button label="Keep Editing" onPress={() => setLeave(false)} />
    </Dialog>
  </Page>;
}
