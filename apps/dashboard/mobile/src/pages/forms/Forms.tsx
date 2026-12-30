import { PostMatchQuestions } from '../../components/forms/PostMatchQuestions';
import { ListSeparator } from '../../components/ListSeparator';
import * as workspaceApi from '../../lib/api/workspace';
import * as scouting from '../../lib/api/scouting';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Button, Dialog, IconButton, Message, Page, Row, Search, Segmented, styles } from '../../components/ui';
import { Field, DialogContents } from '../../components/edit';
import { workspacePage, type Resource } from '../../lib/api';
import { useLoad } from '../../lib/data/load';
import { usePagedRows } from '../../lib/data/usePagedRows';
import { useDashboard } from '../../lib/navigation/navigation';
import { targets, type Form, type FormTarget, type Question, type Template } from '../../features/forms/form-model';
import { CheckboxRow } from '../../components/CheckboxRow';
import { TeamRow } from '../../components/competition/TeamRow';
import { QuestionEditor, QuestionPreview } from '../../components/forms/FormQuestions';
import { removeQuestionDefinitions, saveQuestionDefinition } from '../../features/forms/form-questions';
import { ResponseList } from '../../components/forms/FormResponseList';
import { FormMatchAssignments } from '../../components/forms/FormMatchAssignments';
import { FormSavedDraft } from '../../components/forms/FormSavedDraft';
import { useFormSave } from '../../features/forms/useFormSave';
import { QuestionCard, RadioCard, TemplatePicker } from '../../components/forms/FormTemplates';

export function Forms({ current }: { current: boolean }) {
  const { profile } = useDashboard();
  const identity = JSON.stringify([profile.id, profile.team?.team.number, profile.role]);
  return <FormsLibrary key={identity} identity={identity} current={current} />;
}

function FormsLibrary({ identity, current }: { identity: string; current: boolean }) {
  const { go, profile, formsRevision, invalidateForms } = useDashboard();
  const [query, setQuery] = useState('');
  const [postMatch, setPostMatch] = useState(false);
  const search = query.trim().toLowerCase();
  const result = usePagedRows(JSON.stringify([identity, formsRevision]), current,
    (skip, signal) => workspacePage<Form>('forms', skip, signal));
  const rows = useMemo(() => search ? result.rows.filter(row => row.value.name.toLowerCase().includes(search)) : result.rows,
    [result.rows, search]);
  // Search is over the whole catalog, not just pages already scrolled past.
  const { loadMore, next, loading, error } = result;
  const hasMore = next !== null;
  useEffect(() => {
    if (current && (search || result.rows.length === 0) && next !== null && !loading && !error) loadMore();
  }, [current, search, result.rows.length, next, loading, error, loadMore]);
  const canCreate = profile.role === 'SCOUTING_LEAD';
  return <Page title="Forms" large compact scroll={false} wideActions={canCreate}
    action={<View style={{ flexDirection: 'row' }}>
      <IconButton label="Refresh forms" icon="Refresh" onPress={invalidateForms} spinning={loading} />
      {canCreate && <IconButton label="Create form" icon="Add" onPress={() => go({ name: 'create-form' })} />}
    </View>}
    sticky={<Search value={query} onChange={setQuery} placeholder="Search forms" />}>
    <FlatList key={formsRevision} data={rows} style={styles.flexText} contentContainerStyle={[styles.body, styles.compact, { gap: 0 }]}
      testID="forms-library-list" keyExtractor={row => row.id} initialNumToRender={12} maxToRenderPerBatch={8}
      onEndReached={() => { if (!error) loadMore(); }} onEndReachedThreshold={0.4}
      onScroll={({ nativeEvent: { contentSize, layoutMeasurement, contentOffset } }) => {
        // RN web may not fire onEndReached when it remeasures variable-height rows.
        if (!error && layoutMeasurement.height > 0 &&
            contentSize.height - layoutMeasurement.height - contentOffset.y <= layoutMeasurement.height * 0.4) loadMore();
      }} scrollEventThrottle={48}
      ItemSeparatorComponent={ListSeparator}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={<Row title="Post-match questions" subtitle="Private to your team · Up to 5 questions" onPress={() => setPostMatch(true)} />}
      ListFooterComponent={<>
        <Message loading={loading} error={error} retry={loadMore}
          empty={!loading && !hasMore && !error && !rows.length ? 'No forms found' : undefined} />
        {!loading && !error && hasMore && <Button label="Load more forms" secondary onPress={loadMore} />}
      </>}
      renderItem={({ item: { value: form, id } }) =>
        <Row title={form.name} subtitle={['Created by ' + (form.owner || 'Unknown'), form.responses.length + ' responses'].join(' · ')}
          onPress={() => go({ name: 'form', id })} />} />
    {postMatch && <PostMatchQuestions close={() => setPostMatch(false)} canEdit={canCreate} />}
  </Page>;
}


export function CreateForm({ current }: { current: boolean }) {
  const { profile, back, go, notice } = useDashboard();
  const journal = useFormSave(null, current);
  const [name, setName] = useState('');
  const [target, setTarget] = useState<FormTarget>('team');
  const [source, setSource] = useState<'own' | 'template'>('own');
  const [template, setTemplate] = useState<Template>();
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  async function create() {
    if (source === 'template' && !template) { setChoosing(true); return; }
    if (saving || journal.locked || !journal.admin || !name.trim()) return;
    setSaving(true);
    const id = 'local:' + randomUUID();
    try {
      const questions = source === 'template' ? (template?.questions ?? []).map(question => ({ ...question, id: randomUUID() })) : [];
      const saved = await journal.save({ revision: 'new', value: {
        id, name: name.trim(), description: '', target, owner: profile.username ?? profile.email,
        questions, version: 0, acceptResponses: false, committed: false, responses: [], assignments: {}, shifts: [],
      } });
      notice(saved.cleaned ? 'Form created' : 'Form created. The local retry entry could not be cleared.');
      if (journal.isActive()) go({ name: 'form', id: saved.result.id }, { replace: true });
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  async function recover(discard: boolean) {
    try {
      if (discard) { await journal.discard(); notice('Saved draft discarded'); }
      else {
        const saved = await journal.save();
        notice(saved.cleaned ? 'Form created' : 'Form created. The local retry entry could not be cleared.');
        if (journal.isActive()) go({ name: 'form', id: saved.result.id }, { replace: true });
      }
    } catch (error) { notice((error as Error).message, true); }
  }
  return <Page title="Create a form" back={back} footer={<View style={styles.flexText}><Button label="Create form" onPress={() => void create()}
    disabled={saving || journal.locked || !journal.admin || (!name.trim() && !(source === 'template' && !template))} /></View>}>
    <FormSavedDraft journal={journal} retry={() => void recover(false)} onDiscard={() => void recover(true)} />
    <Field label="Name" placeholder="Name" value={name} onChangeText={setName} />
    <Text style={[styles.text, { marginTop: 6 }]}>Source</Text>
    <RadioCard title="Create your own" detail="Make your own form from scratch" selected={source === 'own'} onPress={() => setSource('own')} />
    <RadioCard title="Find a template" detail={template?.name ?? 'Search our collection of templates'}
      selected={source === 'template'} onPress={() => { setSource('template'); setChoosing(true); }} />
    <Text style={[styles.text, { marginTop: 6 }]}>Target</Text>
    {(Object.keys(targets) as FormTarget[]).map(value => <RadioCard key={value} title={targets[value].label}
      detail={targets[value].description} selected={target === value} onPress={() => {
        setTarget(value);
        if (template?.target !== value) setTemplate(undefined);
      }} />)}
    {choosing && <TemplatePicker initialTarget={target} close={() => setChoosing(false)} select={value => {
      setTemplate(value); setTarget(value.target); setChoosing(false);
      if (!name.trim()) setName(value.name);
    }} />}
  </Page>;
}

const blankQuestion = (): Question => ({ id: randomUUID(), kind: '', title: '', hint: '', required: false, minimum: 0, maximum: 10, maxPhotos: 1, options: [] });
export function FormPage({ id, current }: { id: string; current: boolean }) {
  const { back, go, notice, roster, matches, scheduleState } = useDashboard();
  const journal = useFormSave(id, current);
  const canEdit = journal.admin && !journal.locked;
  const result = useLoad(current ? id : null, signal => workspaceApi.readForm(id, signal));
  const [local, setLocal] = useState<Resource<Form>>();
  const [tab, setTab] = useState('Questions');
  const [question, setQuestion] = useState<Question>();
  const [preview, setPreview] = useState<Question[]>();
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmQuestions, setConfirmQuestions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [manage, setManage] = useState(false);
  const [team, setTeam] = useState<number>();
  const [selection, setSelection] = useState<string[]>([]);
  const [filter, setFilter] = useState('All');
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const scouts = useLoad(tab === 'Assignments' ? 'scouters' : null,
    signal => scouting.scouters(false, signal));
  useEffect(() => { if (!current) setLocal(undefined); }, [current]);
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
  async function update(value: Form, message: string, throwFailure = false) {
    if (!record || saving || !canEdit) {
      const error = new Error('Review the saved edit before making another change.');
      if (throwFailure) throw error;
      notice(error.message, true);
      return;
    }
    setSaving(true);
    try {
      const saved = await journal.save({ value, revision: record.revision });
      setLocal(saved.result); setQuestion(undefined); setSelected([]); setManage(false); setTeam(undefined);
      notice(saved.cleaned ? message : 'Saved to the server. The local retry entry could not be cleared.');
    }
    catch (error) { if (throwFailure) throw error; notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  async function recover(discard: boolean) {
    try {
      if (discard) { await journal.discard(); notice('Saved edit discarded'); }
      else {
        const saved = await journal.save();
        notice(saved.cleaned ? 'Form edit saved' : 'Saved to the server. The local retry entry could not be cleared.');
      }
      setLocal(undefined);
      setSelected([]);
      setQuestion(undefined);
      setTeam(undefined);
      setManage(false);
      setConfirmQuestions(false);
      result.reload();
    } catch (error) { notice((error as Error).message, true); }
  }
  const selectedQuestion = selected.length === 1 ? form?.questions.find(item => item.id === selected[0]) : undefined;
  return <Page title={form?.name ?? 'Form'} back={selected.length ? () => setSelected([]) : back}
    wideActions={!!form && canEdit && tab === 'Questions'}
    action={form ? <View style={{ flexDirection: 'row' }}>
      {tab === 'Questions' && <IconButton label="Preview form" icon="QuestionPreview" onPress={() => go({ name: 'form-preview', id: form.id })} />}
      {canEdit && <IconButton label="Form settings" icon="Settings" onPress={() => go({ name: 'form-settings', id: form.id })} />}
    </View> : undefined}
    footerStyle={tab === 'Assignments' ? styles.assignmentFooter : undefined}
    footer={form && canEdit && tab === 'Questions' ? selected.length ? <>
      {selectedQuestion && <>
        <View style={styles.flexText}><Button secondary label="Edit" onPress={() => setQuestion(selectedQuestion)} /></View>
        <View style={styles.flexText}><Button secondary label="Preview" onPress={() => setPreview([selectedQuestion])} /></View>
      </>}
      <View style={styles.flexText}><Button secondary label="Delete" onPress={() => setConfirmQuestions(true)} /></View>
    </> : <View style={styles.flexText}><Button label="Add new question" onPress={() => setQuestion(blankQuestion())} /></View> :
      form && canEdit && tab === 'Assignments' ? <View style={styles.flexText}><Button label="Manage assignments" onPress={() => {
        setAssignmentSearch(''); setManage(true); setTeam(undefined);
      }} /></View> : undefined}>
    <FormSavedDraft journal={journal} retry={() => void recover(false)} onDiscard={() => void recover(true)} />
    <Message {...result} retry={result.reload} />
    {form && <>
      <Segmented items={['Questions', 'Assignments', 'Responses']} selected={tab} onSelect={value => { setSelected([]); setTab(value); }} />
      {tab === 'Questions' && <>
        {form.questions.map(item => <QuestionCard key={item.id} question={item} selected={selected.includes(item.id)}
          onLongPress={canEdit ? () => setSelected([item.id]) : undefined}
          onPress={() => {
            if (!canEdit) setPreview([item]);
            else if (selected.length) setSelected(selected.includes(item.id) ? selected.filter(id => id !== item.id) : [...selected, item.id]);
            else setQuestion(item);
          }} />)}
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
        </> : form.target !== 'team' ? <FormMatchAssignments form={form} matches={matches} scouts={scouts.data ?? []}
          state={scheduleState} manage={manage} closeManage={() => setManage(false)} saving={saving}
          save={shifts => void update({ ...form, shifts }, 'Assignments saved')} /> : <Message empty="No teams available" />}
      </>}
      {tab === 'Responses' && <ResponseList form={form} />}
    </>}
    {question && form && <QuestionEditor initial={question} form={form.name} busy={saving || journal.busy} close={() => setQuestion(undefined)}
      save={draft => update(saveQuestionDefinition(form, draft, randomUUID), 'Question saved', true)} />}
    <Dialog open={!!preview} title="Question preview" close={() => setPreview(undefined)} cardOnly dismissLabel="Dismiss question preview">
      {preview && <DialogContents>
        {!preview.length && <Message empty="No questions yet" />}
        {preview.map(item => <QuestionPreview key={item.id} question={item} />)}
      </DialogContents>}
    </Dialog>
    <Dialog open={confirmQuestions} title="Delete selected questions?" close={() => { if (!saving) setConfirmQuestions(false); }}>
      <Text style={styles.text}>Remove {selected.length} {selected.length === 1 ? 'question' : 'questions'}? Existing responses keep their original definition.</Text>
      <Button label="Delete questions" disabled={saving} onPress={() => {
        if (!form) return;
        try {
          const next = removeQuestionDefinitions(form, selected);
          void update(next, 'Questions deleted', true).then(() => setConfirmQuestions(false), cause => notice((cause as Error).message, true));
        } catch (cause) { notice((cause as Error).message, true); }
      }} />
      <Button secondary label="Cancel" disabled={saving} onPress={() => setConfirmQuestions(false)} />
    </Dialog>
    <Dialog open={manage && form?.target === 'team'} title={team === undefined ? 'Manage Assignments' : 'Team ' + team}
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
          <Button label="Save Assignment" disabled={!canEdit || saving || !scouts.data} onPress={() => {
            if (!form || team === undefined) return;
            const assignments = { ...form.assignments };
            if (selection.length) assignments[String(team)] = selection;
            else delete assignments[String(team)];
            void update({ ...form, assignments }, 'Assignment saved');
          }} />
        </>}
      </DialogContents>
    </Dialog>
  </Page>;
}
