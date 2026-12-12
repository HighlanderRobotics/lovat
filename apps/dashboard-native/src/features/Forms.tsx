import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Button, Dialog, IconButton, Message, Page, Row, Search, Segmented, colors, styles } from '../components/ui';
import { Field, DialogContents } from '../components/edit';
import { request, resourcePath, workspace, type Resource } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import { types, type Form, type Question, type Response } from './form-model';
import { CheckboxRow } from './Settings';
import { TeamRow } from './Home';
import type { Scout } from '../lib/api';

const targets = ['Team', 'Team in a match', 'Alliance in a match'];
const kinds = ['team', 'match', 'alliance'] as const;


async function saveForm(form: Form, revision: string) {
  return request<Resource<Form>>(resourcePath('forms', form.id), { method: 'PUT', body: form,
    headers: { 'If-Match': JSON.stringify(revision), 'Idempotency-Key': randomUUID() } });
}

export function Forms({ current }: { current: boolean }) {
  const { go, profile } = useDashboard();
  const [query, setQuery] = useState('');
  const result = useLoad(current ? 'forms' : null, signal => workspace<Form>('forms', signal));
  const rows = result.data?.filter(row => row.value.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  return <Page title="Forms" large compact action={profile.role === 'SCOUTING_LEAD' ? <IconButton label="Create form" icon="+" onPress={() => go({ name: 'create-form' })} /> : undefined}>
    <Search value={query} onChange={setQuery} placeholder="Search forms" />
    <Message {...result} retry={result.reload} empty={result.data && !rows.length ? 'No forms found' : undefined} />
    {rows.map(({ value: form, id }) => <Row key={id} title={form.name} subtitle={['Created by ' + (form.owner || 'Unknown'), form.responses.length + ' responses'].join(' · ')} onPress={() => go({ name: 'form', id })} />)}
  </Page>;
}

export function CreateForm() {
  const { profile, back, notice } = useDashboard();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [target, setTarget] = useState(targets[0]);
  const [saving, setSaving] = useState(false);
  async function create() {
    if (saving || !name.trim()) return;
    setSaving(true);
    const id = 'local:' + randomUUID();
    try {
      await saveForm({ id, name: name.trim(), description: description.trim(), target: kinds[targets.indexOf(target)], owner: profile.username ?? profile.email,
        questions: [], version: 0, acceptResponses: false, committed: false, responses: [], assignments: {}, shifts: [] }, 'new');
      notice('Form created');
      back();
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Page title="Create Form" back={back} compact footer={<View style={styles.flexText}><Button label="Create Form" onPress={() => void create()} disabled={!name.trim() || saving} /></View>}>
    <Field label="Name" value={name} onChangeText={setName} />
    <Field label="Description" value={description} onChangeText={setDescription} multiline />
    <Text style={styles.section}>Target</Text>
    {targets.map(item => <Row key={item} card title={item} detail={target === item ? '✓' : undefined} onPress={() => setTarget(item)} />)}
  </Page>;
}

const blankQuestion = (): Question => ({ id: randomUUID(), kind: '', title: '', hint: '', required: false, minimum: 0, maximum: 10, maxPhotos: 1, options: [] });
export function FormPage({ id }: { id: string }) {
  const { back, notice, roster, matches, profile } = useDashboard();
  const canEdit = profile.role === 'SCOUTING_LEAD';
  const result = useLoad(id, signal => request<Resource<Form>>(resourcePath('forms', id), { signal }));
  const [local, setLocal] = useState<Resource<Form>>();
  const [tab, setTab] = useState('Questions');
  const [question, setQuestion] = useState<Question>();
  const [settings, setSettings] = useState<{ name: string; description: string; acceptResponses: boolean }>();
  const [response, setResponse] = useState<Response>();
  const [saving, setSaving] = useState(false);
  const [manage, setManage] = useState(false);
  const [team, setTeam] = useState<number>();
  const [selection, setSelection] = useState<string[]>([]);
  const [filter, setFilter] = useState('All');
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const scouts = useLoad(tab === 'Assignments' ? 'scouters' : null,
    signal => request<Scout[]>('/v1/manager/scoutershift/scouters?archived=false', { signal }));
  const record = local ?? result.data;
  const form = record?.value;
  const teamRows = [...roster.values()].map(item => {
    const assigned = form?.assignments[String(item.number)] ?? [];
    const submitted = form?.responses.some(response => !response.voided && response.team === item.number) ?? false;
    return { ...item, assigned, submitted };
  });
  const list = teamRows.filter(item => filter === 'All' || (filter === 'Assigned' && item.assigned.length) ||
    (filter === 'Submitted' && item.submitted) || (filter === 'Unassigned' && !item.assigned.length));
  const scoutName = (id: string) => scouts.data?.find(scout => scout.uuid === id)?.name ?? id;
  async function update(value: Form, message: string) {
    if (!record || saving) return;
    setSaving(true);
    try { setLocal(await saveForm(value, record.revision)); setQuestion(undefined); setSettings(undefined); setManage(false); setTeam(undefined); notice(message); }
    catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  const optional = (item: Question) => item.kind + (item.required ? '' : ' · Optional');
  const select = question?.kind === 'Single select' || question?.kind === 'Multiple Select';
  const validQuestion = question && question.kind && !!question.title.trim() &&
    (!select || (question.options.length >= 2 && question.options.every(item => item.label.trim()) &&
      new Set(question.options.map(option => option.label.trim().toLowerCase())).size === question.options.length)) &&
    (question.kind !== 'Rating' || question.minimum < question.maximum) &&
    (question.kind !== 'Photo' || question.maxPhotos >= 1) &&
    (question.kind !== 'Multiple Select' || (question.minimum >= 0 && question.maximum >= 1 && question.minimum <= question.maximum && question.maximum <= question.options.length));
  return <Page title={form?.name ?? 'Form'} back={back} compact action={form && canEdit ? <IconButton label="Form settings" icon="⚙" onPress={() => setSettings(form)} /> : undefined}
    footer={form && canEdit && tab === 'Questions' ? <View style={styles.flexText}><Button label="Create Question" onPress={() => setQuestion(blankQuestion())} /></View> :
      form && canEdit && tab === 'Assignments' && form.target === 'team' ? <View style={styles.flexText}><Button label="Manage assignments" onPress={() => { setAssignmentSearch(''); setManage(true); setTeam(undefined); }} /></View> : undefined}>
    <Message {...result} retry={result.reload} />
    {form && <>
      <Segmented items={['Questions', 'Assignments', 'Responses']} selected={tab} onSelect={setTab} />
      {tab === 'Questions' && <>
        {form.questions.map(item => <Row key={item.id} card title={item.title} subtitle={optional(item)} onPress={canEdit ? () => setQuestion(item) : undefined} />)}
        {!form.questions.length && <Message empty="No questions yet" />}
      </>}
      {tab === 'Assignments' && <>
        {form.target === 'team' && teamRows.length > 0 ? <>
          <Text style={styles.section}>Coverage</Text>
          <Row title={teamRows.filter(item => item.submitted).length + '/' + teamRows.length + ' teams scouted'} card />
          <Row title={teamRows.filter(item => item.assigned.length).length + '/' + teamRows.length + ' teams assigned'} card />
          <Text style={styles.section}>Schedule</Text>
          <Segmented items={['All', 'Assigned', 'Submitted', 'Unassigned']} selected={filter} onSelect={setFilter} />
          <Message {...scouts} retry={scouts.reload} empty={!list.length ? 'No matching teams' : undefined} />
          {list.map(item => <TeamRow key={item.number} number={item.number} detail={item.assigned.length ? item.assigned.map(scoutName).join(', ') : 'Unassigned'}
            onPress={canEdit ? () => { setTeam(item.number); setSelection(item.assigned); setManage(true); } : undefined} />)}
        </> : <>
          <Message empty={!form.shifts.length ? 'No assignments yet' : undefined} />
          {form.shifts.map(shift => <Row key={shift.id} title={shift.name} detail={shift.start + '–' + shift.end} card />)}
        </>}
      </>}
      {tab === 'Responses' && <>
        <Message empty={form.responses.every(item => item.voided) ? 'No responses yet' : undefined} />
        {form.responses.filter(item => !item.voided).map(item => <Row key={item.id} card
          title={item.team ? String(item.team) : item.alliance
            ? (item.alliance === 'red' ? 'Red' : 'Blue') + (matches.find(match => match.key === item.match)?.[item.alliance].map(slot => slot.number).join(',').replace(/^(.+)$/, ' ($1)') ?? '')
            : 'Response'}
          subtitle={item.match?.split('_')[1]?.toUpperCase()}
          detail={new Date(item.receivedAt).toLocaleString(undefined, { year: '2-digit', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
          onPress={() => setResponse(item)} />)}
      </>}
    </>}
    <Dialog open={!!settings} title="Form Settings" close={() => { if (!saving) setSettings(undefined); }}>
      {settings && form && <DialogContents>
        <Field label="Name" value={settings.name} onChangeText={name => setSettings({ ...settings, name })} />
        <Field label="Description" value={settings.description} onChangeText={description => setSettings({ ...settings, description })} multiline />
        <Row title="Target" detail={targets[kinds.indexOf(form.target)]} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={[styles.text, styles.flexText]}>Accept Responses</Text>
          <Switch accessibilityLabel="Accept responses" value={settings.acceptResponses} trackColor={{ true: colors.accent }} onValueChange={acceptResponses => setSettings({ ...settings, acceptResponses })} /></View>
        <Button label="Save Settings" disabled={!settings.name.trim() || saving || (settings.acceptResponses && !form.questions.length)} onPress={() => void update({ ...form, name: settings.name.trim(), description: settings.description, acceptResponses: settings.acceptResponses }, 'Settings saved')} />
      </DialogContents>}
    </Dialog>
    <Dialog open={!!question} title={form?.questions.some(item => item.id === question?.id) ? 'Edit Question' : 'Create Question'} close={() => { if (!saving) setQuestion(undefined); }}>
      {question && form && <DialogContents>
        <Field label="Question title" value={question.title} onChangeText={title => setQuestion({ ...question, title })} />
        <Field label="Hint" value={question.hint} onChangeText={hint => setQuestion({ ...question, hint })} />
        {types.map(kind => <Row key={kind} title={kind} detail={question.kind === kind ? '✓' : undefined} onPress={() => setQuestion({ ...question, kind, maximum: kind === 'Multiple Select' && question.kind !== kind ? 1 : question.maximum })} />)}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={[styles.text, styles.flexText]}>Required</Text>
          <Switch accessibilityLabel="Required" value={question.required} onValueChange={required => setQuestion({ ...question, required })} /></View>
        {(question.kind === 'Rating' || question.kind === 'Multiple Select') && <>
          <Field label="Minimum" keyboardType="number-pad" value={String(question.minimum)} onChangeText={value => { if (/^\d*$/.test(value)) setQuestion({ ...question, minimum: Number(value) }); }} />
          <Field label="Maximum" keyboardType="number-pad" value={String(question.maximum)} onChangeText={value => { if (/^\d*$/.test(value)) setQuestion({ ...question, maximum: Number(value) }); }} />
        </>}
        {question.kind === 'Photo' && <Field label="Maximum photos" keyboardType="number-pad" value={String(question.maxPhotos)}
          onChangeText={value => { if (/^\d*$/.test(value)) setQuestion({ ...question, maxPhotos: Number(value) }); }} />}
        {select && <>
          {question.options.map((option, index) => <View key={option.id} style={{ gap: 4 }}>
            <Field label={'Option ' + (index + 1)} value={option.label}
              onChangeText={label => setQuestion({ ...question, options: question.options.map(item => item.id === option.id ? { ...item, label } : item) })} />
            <Field label="Hint" value={option.hint} onChangeText={hint => setQuestion({ ...question, options: question.options.map(item => item.id === option.id ? { ...item, hint } : item) })} />
            <Button secondary label="Remove option" onPress={() => setQuestion({ ...question, options: question.options.filter(item => item.id !== option.id) })} />
          </View>)}
          <Button secondary label="Add Option" onPress={() => setQuestion({ ...question, options: [...question.options, { id: randomUUID(), label: '', hint: '' }] })} />
        </>}
        <Button label="Save Question" disabled={!validQuestion || saving} onPress={() => void update({
          ...form, version: form.version + 1, committed: true, questions: form.questions.some(item => item.id === question.id) ? form.questions.map(item => item.id === question.id ? question : item) : [...form.questions, question],
        }, 'Question saved')} />
      </DialogContents>}
    </Dialog>
    <Dialog open={manage} title={team === undefined ? 'Manage Assignments' : 'Team ' + team}
      close={() => { if (!saving) { setManage(false); setTeam(undefined); } }}>
      <DialogContents>
        {team === undefined ? <>
          <Search placeholder="Search teams" value={assignmentSearch} onChange={setAssignmentSearch} />
          {teamRows.filter(item => (item.number + ' ' + item.name).toLowerCase().includes(assignmentSearch.trim().toLowerCase())).map(item =>
            <TeamRow key={item.number} number={item.number} detail={item.assigned.length ? item.assigned.map(scoutName).join(', ') : 'Unassigned'}
              onPress={() => { setTeam(item.number); setSelection(item.assigned); }} />)}
        </> : <>
          <Message {...scouts} retry={scouts.reload} empty={scouts.data && !scouts.data.length ? 'No active scouters' : undefined} />
          {scouts.data?.map(item => <CheckboxRow key={item.uuid} label={item.name} checked={selection.includes(item.uuid)}
            toggle={() => setSelection(ids => ids.includes(item.uuid) ? ids.filter(id => id !== item.uuid) : [...ids, item.uuid])} />)}
          <Button label="Save Assignment" disabled={saving || !scouts.data} onPress={() => {
            if (!form || team === undefined) return;
            const assignments = { ...form.assignments };
            if (selection.length) assignments[String(team)] = selection;
            else delete assignments[String(team)];
            void update({ ...form, assignments }, 'Assignment saved');
          }} />
        </>}
      </DialogContents>
    </Dialog>
    <Dialog open={!!response} title="Response" close={() => setResponse(undefined)}>
      <DialogContents>{response?.questions.map(item => {
        const answer = response.answers[item.id];
        const option = (value: string) => item.options.find(choice => choice.id === value)?.label ?? value;
        return <View style={styles.card} key={item.id}><Text style={styles.text}>{item.title}</Text>
          <Text style={styles.caption}>{Array.isArray(answer) ? answer.map(option).join(', ') : typeof answer === 'string' ? option(answer) : answer ?? '—'}</Text></View>;
      })}</DialogContents>
    </Dialog>
  </Page>;
}
