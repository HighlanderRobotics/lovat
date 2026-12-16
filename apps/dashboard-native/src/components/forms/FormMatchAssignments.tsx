import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Button, Dialog, Icon, Message, Row, Search, Segmented, colors, styles } from '../ui';
import { DialogContents, Field } from '../edit';
import type { Match, Scout } from '../../lib/api';
import type { Form, FormShift } from '../../features/forms/form-model';
import { assignmentCoverage, describeShift, formSchedule, formStations, validateFormShifts } from '../../features/forms/form-schedule';
import { CheckboxRow } from '../CheckboxRow';

const filters = ['All', 'Missing Submission', 'Unassigned'];
type ScheduleRow = ReturnType<typeof formSchedule>[number];

function Heading({ title, open, onPress }: { title: string; open: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onPress}
    style={{ flexDirection: 'row', minHeight: 36, justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12 }}>
    <Text style={styles.text}>{title}</Text><Icon name={open ? 'Expand' : 'Next'} size={16} color={colors.secondary} />
  </Pressable>;
}

function CoverageCard({ label, submitted, assigned, total }: ReturnType<typeof assignmentCoverage>[number]) {
  const percent = (count: number) => total ? count * 100 / total : 0;
  const summary = (count: number, status: string) => (label === 'coverage' ? Math.round(percent(count)) + '%' : count + '/' + total) + ' ' + label + ' ' + status;
  return <View style={[styles.card, { minHeight: 67, justifyContent: 'center', gap: 3, borderRadius: 12, paddingHorizontal: 15 }]}>
    {[[submitted, 'scouted', colors.accent], [assigned, 'assigned', '#a3a3a3']].map(([count, status, color]) =>
      <View key={status} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1, height: 4, backgroundColor: '#444', borderRadius: 2 }}>
          <View style={{ height: 4, backgroundColor: String(color), borderRadius: 2, width: percent(Number(count)) + '%' }} />
        </View>
        <Text style={[styles.caption, { width: 142 }]}>{summary(Number(count), String(status))}</Text>
      </View>)}
  </View>;
}

function Markers({ station }: { station: ScheduleRow['stations'][number] }) {
  const people = station.assigned;
  const count = people.length > 2 ? 1 : people.length;
  const text = people.length ? people.slice(0, count).map(person => person.submitted ? '⊙' : '⊖').join('') +
    (people.length > 2 ? ' +' + (people.length - 1) : '') : '◌';
  return <Text accessibilityLabel={people.length ? people.filter(person => person.submitted).length + ' of ' + people.length + ' submitted' : 'Unassigned'}
    style={{ fontSize: 12, color: colors.text }}>{text}</Text>;
}

export function FormMatchAssignments({ form, matches, scouts, state, manage, closeManage, save, saving }: {
  form: Form; matches: Match[]; scouts: Scout[]; state: { loading: boolean; error?: string; reload: () => void };
  manage: boolean; closeManage: () => void; save: (shifts: FormShift[]) => void; saving: boolean;
}) {
  const [coverageOpen, setCoverage] = useState(true);
  const [scheduleOpen, setSchedule] = useState(true);
  const [filter, setFilter] = useState(filters[0]);
  const [focused, setFocused] = useState<ScheduleRow>();
  const rows = useMemo(() => formSchedule(form, matches, scouts), [form, matches, scouts]);
  const coverage = assignmentCoverage(rows).filter(item => form.target !== 'alliance' || item.label !== 'teams');
  const groups = new Map<string, { shift: FormShift; rows: ScheduleRow[] }>();
  for (const row of rows) {
    if (!row.shift) continue;
    if (filter === 'Unassigned' && row.stations.every(station => station.assigned.length > 0)) continue;
    if (filter === 'Missing Submission' && !row.stations.some(station => station.assigned.some(person => !person.submitted))) continue;
    const group = groups.get(row.shift.id) ?? { shift: row.shift, rows: [] };
    group.rows.push(row);
    groups.set(row.shift.id, group);
  }
  return <>
    <Message {...state} retry={state.reload} empty={!state.loading && !state.error && !form.shifts.length ? 'No assignments yet' : undefined} />
    {!state.loading && !state.error && !!form.shifts.length && <>
      <Heading title="Coverage" open={coverageOpen} onPress={() => setCoverage(!coverageOpen)} />
      {coverageOpen && coverage.map(item => <CoverageCard key={item.label} {...item} />)}
      <Heading title="Schedule" open={scheduleOpen} onPress={() => setSchedule(!scheduleOpen)} />
      {scheduleOpen && <>
        <Segmented items={filters} selected={filter} onSelect={setFilter} />
        {!groups.size && <Message empty="No matching matches" />}
        {[...groups.values()].map(group => <View key={group.shift.id} style={[styles.card, { gap: 6 }]}>
          <Text style={styles.text}>{describeShift(group.shift)}</Text>
          {group.rows.map(row => <Pressable key={row.match.key} accessibilityRole="button" accessibilityLabel={row.match.label}
            onPress={() => setFocused(row)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 22 }}>
            <Text style={[styles.caption, { width: 45, textAlign: 'right', paddingRight: 8 }]}>{row.match.qualification ? 'Q' : 'E'}{row.match.number}</Text>
            {row.stations.map(station => <View key={station.key} style={{ minHeight: 22, flex: 1, alignItems: 'center', justifyContent: 'center',
              borderWidth: 0.5, borderColor: '#898989', backgroundColor: row.match.phase === 'Completed' ? colors[station.side] : colors.panel }}>
              <Markers station={station} />
            </View>)}
          </Pressable>)}
        </View>)}
      </>}
    </>}
    <Dialog open={!!focused} title={focused?.match.label ?? ''} close={() => setFocused(undefined)}>
      <DialogContents>{focused?.stations.map(station => <Row key={station.key} card
        title={station.teams.map(team => team.number).join(', ')}
        subtitle={station.assigned.map(person => person.name).join(', ') || 'Unassigned'}
        detail={station.assigned.length ? station.assigned.filter(person => person.submitted).length + '/' + station.assigned.length : undefined} />)}
      </DialogContents>
    </Dialog>
    {manage && <ShiftAssignments form={form} scouts={scouts} save={save} close={closeManage} saving={saving} />}
  </>;
}

function ShiftAssignments({ form, scouts, save, close, saving }: {
  form: Form; scouts: Scout[]; save: (shifts: FormShift[]) => void; close: () => void; saving: boolean;
}) {
  const [shifts, setShifts] = useState(form.shifts);
  const [draft, setDraft] = useState<FormShift>();
  const [station, setStation] = useState<string>();
  const [query, setQuery] = useState('');
  const [issue, setIssue] = useState<string>();
  const [removed, setRemoved] = useState<string>();
  const stations = formStations(form.target);
  const all = form.eligibleScouterIds?.length ? scouts.filter(scout => form.eligibleScouterIds?.includes(scout.uuid)) : scouts;
  const names = new Map(scouts.map(scout => [scout.uuid, scout.name]));
  const stationName = (key: string) => key === 'red' ? 'Red' : key === 'blue' ? 'Blue' : key;
  function openEditor(value: FormShift) {
    setDraft(value); setStation(undefined); setQuery(''); setIssue(undefined);
  }
  function newShift() {
    const latest = Math.max(0, ...shifts.filter(shift => shift.level === 'qualification').map(shift => shift.end));
    openEditor({ id: randomUUID(), name: '', start: latest + 1, end: latest + 1, level: 'qualification', slots: {} });
  }
  function acceptDraft() {
    if (!draft) return;
    const next = [...shifts.filter(shift => shift.id !== draft.id), draft].sort((a, b) => b.level.localeCompare(a.level) || a.start - b.start);
    const problem = validateFormShifts(next, form.target);
    if (problem) { setIssue(problem); return; }
    setShifts(next); setDraft(undefined); setIssue(undefined);
  }
  const leave = () => {
    if (saving) return;
    if (removed) setRemoved(undefined);
    else if (station) setStation(undefined);
    else if (draft) setDraft(undefined);
    else close();
  };
  return <Dialog open title={removed ? 'Delete shift?' : station ? stationName(station) : draft ? 'Edit shift' : 'Manage assignments'} close={leave}>
    <DialogContents>
      {removed ? <>
        <Button label="Delete shift" onPress={() => { setShifts(rows => rows.filter(shift => shift.id !== removed)); setRemoved(undefined); }} />
        <Button secondary label="Cancel" onPress={leave} />
      </> : draft && station ? <>
        <Search value={query} onChange={setQuery} placeholder="Search scouters" />
        {all.filter(scout => scout.name.toLowerCase().includes(query.trim().toLowerCase())).map(scout => {
          // Legacy shifts can store scouter names. Keep the existing record until
          // the person is explicitly moved or removed.
          const checked = (draft.slots[station] ?? []).some(person => person === scout.uuid || person === scout.name);
          const available = (draft.slots[station] ?? []).filter(person => person !== scout.uuid && person !== scout.name);
          return <CheckboxRow key={scout.uuid} label={scout.name} checked={checked}
            toggle={() => setDraft({ ...draft, slots: { ...draft.slots, [station]: checked ? available : [...available, scout.uuid] } })} />;
        })}
        {!all.length && <Message empty="No eligible scouters" />}
        <Button label="Done" onPress={() => setStation(undefined)} />
      </> : draft ? <>
        <Field label="Shift name" value={draft.name} onChangeText={name => setDraft({ ...draft, name })} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={styles.flexText}><Field label="Start match" keyboardType="number-pad" value={draft.start ? String(draft.start) : ''}
            onChangeText={value => { if (/^\d*$/.test(value)) setDraft({ ...draft, start: Number(value) }); }} /></View>
          <View style={styles.flexText}><Field label="End match" keyboardType="number-pad" value={draft.end ? String(draft.end) : ''}
            onChangeText={value => { if (/^\d*$/.test(value)) setDraft({ ...draft, end: Number(value) }); }} /></View>
        </View>
        <Text style={styles.caption}>Competition level</Text>
        <Segmented items={['Qualifications', 'Eliminations']} selected={draft.level === 'qualification' ? 'Qualifications' : 'Eliminations'}
          onSelect={value => setDraft({ ...draft, level: value === 'Qualifications' ? 'qualification' : 'elimination' })} />
        {stations.map(({ key }) => <Row key={key} card title={stationName(key)} subtitle={(draft.slots[key] ?? []).map(id => names.get(id) ?? id).join(', ') || 'Unassigned'}
          onPress={() => { setStation(key); setQuery(''); }} />)}
        <Message error={issue} />
        <Button label="Save shift" onPress={acceptDraft} />
        <Button secondary label="Cancel" onPress={leave} />
      </> : <>
        {shifts.map(shift => <View key={shift.id} style={[styles.card, { gap: 6 }]}>
          <Row title={describeShift(shift)} onPress={() => openEditor(shift)} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Button secondary label="Duplicate" disabled={saving} onPress={() => {
              const start = Math.max(...shifts.filter(item => item.level === shift.level).map(item => item.end)) + 1;
              openEditor({ ...shift, id: randomUUID(), start, end: start + shift.end - shift.start });
            }} />
            <Button secondary label="Delete shift" disabled={saving} onPress={() => setRemoved(shift.id)} />
          </View>
        </View>)}
        {!shifts.length && <Message empty="No shifts yet" />}
        <Button secondary label="Add shift" disabled={saving} onPress={newShift} />
        <Button label="Save assignments" disabled={saving} onPress={() => save(shifts)} />
      </>}
    </DialogContents>
  </Dialog>;
}
