import { useState } from 'react';
import { Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import Slider from '@react-native-community/slider';
import { Button, Dialog, IconButton, Message, Page, Row, Search, Segmented, colors, styles } from '../components/ui';
import { Field, DialogContents } from '../components/edit';
import { request } from '../lib/api';
import { teamSearch, useDashboard } from '../lib/navigation';
import { useLoad } from '../lib/load';
import { TeamRow } from './Home';

type Kind = 'manual' | 'weighted';
type Entry = { uuid: string; name: string; author?: { username?: string }; tournamentKey?: string };
type Scored = { team: number; result: number; breakdown?: { type: string; result: number }[]; unweighted?: { type: string; result: number }[] };
const path = (kind: Kind) => '/v1/manager/' + (kind === 'manual' ? 'mutablepicklists' : 'picklists');
const weightFields = {
  totalPoints: 'Total Points', autoPoints: 'Auto Points', teleopPoints: 'Teleop Points', driverAbility: 'Driver Ability',
  climbResult: 'Climb Result', autoClimb: 'Auto Climb', defenseEffectiveness: 'Defense Effectiveness',
  contactDefenseTime: 'Contact Defense Time', campingDefenseTime: 'Camping Defense Time', totalDefensiveTime: 'Total Defensive Time',
  totalFuelThroughput: 'Total Fuel Throughput', totalFuelFed: 'Total Fuel Fed', feedingRate: 'Feeding Rate',
  scoringRate: 'Scoring Rate', estimatedSuccessfulFuelRate: 'Estimated Successful Fuel Rate', estimatedTotalFuelScored: 'Estimated Total Fuel Scored',
};

export function Picklists({ current }: { current: boolean }) {
  const { event, go, notice } = useDashboard();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('manual');
  const result = useLoad(current ? 'picklists' : null, async signal => {
    const sources = await Promise.allSettled((['manual', 'weighted'] as const).map(async kind =>
      (await request<Entry[]>(path(kind), { signal })).map(entry => ({ ...entry, kind }))));
    if (sources.every(source => source.status === 'rejected')) throw (sources[0] as PromiseRejectedResult).reason;
    return sources.flatMap(source => source.status === 'fulfilled' ? source.value : []);
  });
  const items = result.data?.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  async function create() {
    if (!name.trim() || saving) return;
    setSaving(true);
    const uuid = randomUUID();
    try {
      await request(path(kind), { method: 'POST', body: kind === 'manual' ? { uuid, name: name.trim(), teams: [], tournamentKey: event?.key ?? null }
        : { name: name.trim(), ...Object.fromEntries(Object.keys(weightFields).map(key => [key, key === 'totalPoints' ? 3 : 0])) } });
      setCreating(false);
      notice('Picklist created');
      result.reload();
      if (kind === 'manual') go({ name: 'picklist', id: uuid, kind });
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Page title="Picklists" large compact action={<IconButton label="Create picklist" icon="+" onPress={() => { setName(''); setKind('manual'); setCreating(true); }} />}>
    <Search value={query} onChange={setQuery} placeholder="Search picklists" />
    <Message {...result} retry={result.reload} empty={result.data && !items.length ? 'No picklists found' : undefined} />
    {items.map(entry => <Row key={entry.kind + entry.uuid} title={entry.name} subtitle={entry.author?.username ? 'Created by ' + entry.author.username : (entry.kind === 'manual' ? 'Manual' : 'Weighted')}
      onPress={() => go({ name: 'picklist', id: entry.uuid, kind: entry.kind })} />)}
    <Dialog title="Create Picklist" open={creating} close={() => { if (!saving) setCreating(false); }}>
      <DialogContents>
        <Field label="Name" value={name} onChangeText={setName} />
        <Segmented items={['Manual', 'Weighted']} selected={kind === 'manual' ? 'Manual' : 'Weighted'} onSelect={value => setKind(value === 'Manual' ? 'manual' : 'weighted')} />
        <Button label="Create Picklist" onPress={() => void create()} disabled={saving || !name.trim()} />
      </DialogContents>
    </Dialog>
  </Page>;
}

type PicklistData = Entry & { teams?: number[] } & Record<string, unknown>;
export function Picklist({ id, kind }: { id: string; kind: Kind }) {
  const { back, event, roster, notice } = useDashboard();
  const endpoint = path(kind) + '/' + encodeURIComponent(id);
  const result = useLoad(id, signal => request<PicklistData>(endpoint, { signal }));
  const [teams, setTeams] = useState<number[]>();
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState('');
  const [weightsDialog, setWeightsDialog] = useState(false);
  const [weights, setWeights] = useState<Record<string, number>>();
  const [score, setScore] = useState<Scored>();
  const [name, setName] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const list = teams ?? result.data?.teams ?? [];
  const initialWeights = Object.fromEntries(Object.keys(weightFields).map(key => [key, Number(result.data?.[key] ?? 0)]));
  const currentWeights = weights ?? initialWeights;
  const weightedQuery = new URLSearchParams({ flags: '[]', ...(event ? { tournamentKey: event.key } : {}),
    ...Object.fromEntries(Object.entries(currentWeights).map(([field, weight]) => [field, String(weight)])) }).toString();
  const scores = useLoad(kind === 'weighted' && result.data ? weightedQuery : null,
    signal => request<{ teams: Scored[] }>('/v1/analysis/picklist?' + weightedQuery, { signal }));
  const matches = teamSearch(roster.values(), query).filter(team => !list.includes(team.number)).slice(0, 20);
  function move(index: number, direction: -1 | 1) {
    const next = list.slice();
    const other = index + direction;
    if (other < 0 || other >= next.length) return;
    [next[other], next[index]] = [next[index], next[other]];
    setTeams(next);
  }
  async function save() {
    if (!result.data || saving) return;
    const nextName = (name ?? result.data.name).trim();
    if (!nextName) return;
    setSaving(true);
    try {
      if (kind === 'manual') {
        await request(endpoint, { method: 'PUT', body: { name: nextName, teams: list } });
        result.reload();
      } else {
        await request(path(kind), { method: 'POST', body: { name: nextName, ...currentWeights } });
      }
      setWeightsDialog(false);
      notice(kind === 'manual' ? 'Picklist saved' : 'Weighted picklist shared');
      if (kind === 'weighted') back();
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  async function erase() {
    if (saving) return;
    setSaving(true);
    try {
      await request(endpoint, { method: 'DELETE' });
      setConfirmDelete(false);
      notice('Picklist deleted');
      back();
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Page title={name ?? result.data?.name ?? 'Picklist'} back={back} compact
    action={result.data ? <IconButton label="Picklist settings" icon="⚙" onPress={() => setWeightsDialog(true)} /> : undefined}
    footer={kind === 'manual' && result.data ? <>
      <View style={styles.flexText}><Button secondary label="Add Team" onPress={() => { setQuery(''); setPicker(true); }} /></View>
      <View style={styles.flexText}><Button label="Save" onPress={() => void save()} disabled={saving || (!teams && name === undefined)} /></View>
    </> : undefined}>
    <Message {...result} retry={result.reload} />
    {kind === 'manual' && result.data && <>
      {!list.length && <Message empty="No teams in this picklist" />}
      {list.map((number, index) => <View key={number} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[styles.caption, { width: 25 }]}>{index + 1}</Text>
        <View style={styles.flexText}><TeamRow number={number} /></View>
        {index > 0 && <IconButton label={'Move ' + number + ' up'} icon="↑" onPress={() => move(index, -1)} />}
        {index < list.length - 1 && <IconButton label={'Move ' + number + ' down'} icon="↓" onPress={() => move(index, 1)} />}
        <IconButton label={'Remove ' + number} icon="×" onPress={() => setTeams(list.filter(team => team !== number))} />
      </View>)}
    </>}
    {kind === 'weighted' && <>
      <Message {...scores} retry={scores.reload} empty={scores.data && !scores.data.teams.length ? 'No rankings available' : undefined} />
      {scores.data?.teams.map((item, index) => <View key={item.team} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[styles.caption, { width: 27 }]}>{index + 1}</Text>
        <View style={styles.flexText}><TeamRow number={item.team} detail={item.result?.toFixed(2) ?? '—'} onPress={() => setScore(item)} /></View>
      </View>)}
    </>}
    <Dialog title="Add Team" open={picker} close={() => setPicker(false)}>
      <Search placeholder="Search teams" value={query} onChange={setQuery} />
      <DialogContents>
        {matches.map(team => <TeamRow key={team.number} number={team.number} onPress={() => { setTeams([...list, team.number]); setPicker(false); }} />)}
        {!matches.length && <Message empty="No matching teams" />}
      </DialogContents>
    </Dialog>
    <Dialog title="Picklist Settings" open={weightsDialog} close={() => { if (!saving) setWeightsDialog(false); }}>
      <DialogContents>
        <Field label={kind === 'weighted' ? 'New picklist name' : 'Name'} value={name ?? result.data?.name ?? ''} onChangeText={setName} />
        {kind === 'weighted' && Object.entries(weightFields).map(([field, label]) => <View key={field}>
          <Text style={styles.text}>{label} · {currentWeights[field]}</Text>
          <Slider accessibilityLabel={label} minimumValue={0} maximumValue={5} step={1} minimumTrackTintColor={colors.accent}
            value={currentWeights[field]} onSlidingComplete={value => setWeights(before => ({ ...(before ?? initialWeights), [field]: value }))} />
        </View>)}
        <Button label={kind === 'manual' ? 'Save' : 'Share as New Picklist'} onPress={() => void save()} disabled={saving || !(name ?? result.data?.name)?.trim()} />
        <Button label="Delete Picklist" secondary onPress={() => { setWeightsDialog(false); setConfirmDelete(true); }} />
      </DialogContents>
    </Dialog>
    <Dialog title="Delete Picklist" open={confirmDelete} close={() => { if (!saving) setConfirmDelete(false); }}>
      <Text style={styles.text}>{result.data?.name}</Text>
      <Button label="Delete" onPress={() => void erase()} disabled={saving} />
    </Dialog>
    <Dialog title={score ? 'Team ' + score.team : ''} open={!!score} close={() => setScore(undefined)}>
      <DialogContents>{score?.breakdown?.map((item, index) => <Row key={item.type + index} title={weightFields[item.type as keyof typeof weightFields] ?? item.type} detail={item.result?.toFixed(2) ?? '—'} />)}</DialogContents>
    </Dialog>
  </Page>;
}
