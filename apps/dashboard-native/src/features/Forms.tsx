import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Button, Dialog, IconButton, Message, Page, Row, Search, Segmented, colors, styles } from '../components/ui';
import { Field, DialogContents } from '../components/edit';
import { request, resourcePath, workspace, type Resource } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';

const targets = ['Team', 'Team in a match', 'Alliance in a match'];
const kinds = ['team', 'match', 'alliance'] as const;
type Target = typeof kinds[number];
const types = ['Rating', 'Photo', 'Single select', 'Multiple Select', 'Short Answer Text'] as const;
type Question = { id: string; kind: typeof types[number] | ''; title: string; hint: string; required: boolean; minimum: number; maximum: number; maxPhotos: number; options: { id: string; label: string; hint: string }[] };
type Response = { id: string; version: number; team: number | null; match: string | null; alliance: 'red' | 'blue' | null; scouter: string; receivedAt: string; voided?: boolean; answers: Record<string, string | number | string[] | null>; questions: Question[] };
type Form = { id: string; name: string; description: string; target: Target; owner: string; questions: Question[]; version: number; acceptResponses: boolean; committed: boolean; responses: Response[]; assignments: Record<string, string[]>; shifts: { id: string; name: string; start: number; end: number }[] };

async function saveForm(form: Form, revision: string) {
  return request<Resource<Form>>(resourcePath('forms', form.id), { method: 'PUT', body: form,
    headers: { 'If-Match': JSON.stringify(revision), 'Idempotency-Key': randomUUID() } });
}

export function Forms({ current }: { current: boolean }) {
  const { go } = useDashboard();
  const [query, setQuery] = useState('');
  const result = useLoad(current ? 'forms' : null, signal => workspace<Form>('forms', signal));
  const rows = result.data?.filter(row => row.value.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  return <Page title="Forms" large compact action={<IconButton label="Create form" icon="+" onPress={() => go({ name: 'create-form' })} />}>
    <Search value={query} onChange={setQuery} placeholder="Search forms" />
    <Message {...result} retry={result.reload} empty={result.data && !rows.length ? 'No forms found' : undefined} />
    {rows.map(({ value: form, id }) => <Row key={id} title={form.name} subtitle={form.owner || targets[kinds.indexOf(form.target)]}
      detail={String(form.responses.length)} onPress={() => go({ name: 'form', id })} />)}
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
        questions: [], version: 1, acceptResponses: false, committed: false, responses: [], assignments: {}, shifts: [] }, 'new');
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
  const { back, notice, go } = useDashboard();
  const result = useLoad(id, signal => request<Resource<Form>>(resourcePath('forms', id), { signal }));
  const [local, setLocal] = useState<Resource<Form>>();
  const [tab, setTab] = useState('Questions');
  const [question, setQuestion] = useState<Question>();
  const [settings, setSettings] = useState<{ name: string; description: string; acceptResponses: boolean }>();
  const [response, setResponse] = useState<Response>();
  const [saving, setSaving] = useState(false);
  const record = local ?? result.data;
  const form = record?.value;
  async function update(value: Form, message: string) {
    if (!record || saving) return;
    setSaving(true);
    try { setLocal(await saveForm(value, record.revision)); setQuestion(undefined); setSettings(undefined); notice(message); }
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
  return <Page title={form?.name ?? 'Form'} back={back} compact action={form ? <IconButton label="Form settings" icon="⚙" onPress={() => setSettings(form)} /> : undefined}
    footer={form && tab === 'Questions' ? <View style={styles.flexText}><Button label="Create Question" onPress={() => setQuestion(blankQuestion())} /></View> :
      form && tab === 'Assignments' ? <View style={styles.flexText}><Button label="View Scouters" secondary onPress={() => go({ name: 'scouters', archived: false })} /></View> : undefined}>
    <Message {...result} retry={result.reload} />
    {form && <>
      <Segmented items={['Questions', 'Assignments', 'Responses']} selected={tab} onSelect={setTab} />
      {tab === 'Questions' && <>
        {form.questions.map(item => <Row key={item.id} card title={item.title} subtitle={optional(item)} onPress={() => setQuestion(item)} />)}
        {!form.questions.length && <Message empty="No questions yet" />}
      </>}
      {tab === 'Assignments' && <>
        <Message empty={!Object.keys(form.assignments).length && !form.shifts.length ? 'No assignments yet' : undefined} />
        {Object.entries(form.assignments).map(([team, scouters]) => <Row key={team} title={team} detail={scouters.join(', ')} card />)}
        {form.shifts.map(shift => <Row key={shift.id} title={shift.name} detail={shift.start + '–' + shift.end} card />)}
      </>}
      {tab === 'Responses' && <>
        <Message empty={form.responses.every(item => item.voided) ? 'No responses yet' : undefined} />
        {form.responses.filter(item => !item.voided).map(item => <Row key={item.id} card
          title={item.team ? String(item.team) : item.alliance === 'red' ? 'Red' : item.alliance === 'blue' ? 'Blue' : 'Response'}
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
        <Button label="Save Settings" disabled={!settings.name.trim() || saving} onPress={() => void update({ ...form, name: settings.name.trim(), description: settings.description, acceptResponses: settings.acceptResponses }, 'Settings saved')} />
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
          ...form, version: form.version + 1, questions: form.questions.some(item => item.id === question.id) ? form.questions.map(item => item.id === question.id ? question : item) : [...form.questions, question],
        }, 'Question saved')} />
      </DialogContents>}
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
