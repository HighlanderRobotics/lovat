import * as workspaceApi from '../../lib/api/workspace';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Switch } from '@highlanderrobotics/magnolia-react-native/v2';
import { randomUUID } from 'expo-crypto';
import { Button, Dialog, Message, Page, Row, styles } from '../../components/ui';
import { Field } from '../../components/edit';
import { type Resource } from '../../lib/api';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
import { shareJson } from '../../lib/shareCsv';
import { targets, type Form, type Template } from '../../features/forms/form-model';
import { useFormSave } from '../../features/forms/useFormSave';
import { FormSavedDraft } from '../../components/forms/FormSavedDraft';
import { SavedWorkspaceEdit } from '../../components/SavedWorkspaceEdit';
import { useTemplateSave } from '../../features/workspace/usePublicationSaves';
import { QuestionPreview } from '../../components/forms/FormQuestions';

type FormFields = Pick<Form, 'name' | 'description' | 'acceptResponses'>;
export function FormSettings({ id, current }: { id: string; current: boolean }) {
  const { profile, back, go, notice, invalidateForms } = useDashboard();
  const journal = useFormSave(id, current);
  const creation = useFormSave(null, current);
  const publication = useTemplateSave(id, current);
  const admin = journal.admin && !journal.locked;
  const result = useLoad(id, signal => workspaceApi.readForm(id, signal));
  const [stored, setStored] = useState<Resource<Form>>();
  const [draft, setDraft] = useState<FormFields>();
  const [confirm, setConfirm] = useState<'publish' | 'delete'>();
  const [busy, setBusy] = useState(false);
  const record = stored ?? result.data;
  const form = record?.value;
  const value = draft ?? (form ? { name: form.name, description: form.description, acceptResponses: form.acceptResponses } : undefined);
  const dirty = !!draft && form && (draft.name.trim() !== form.name || draft.description !== form.description || draft.acceptResponses !== form.acceptResponses);
  async function perform(action: () => Promise<void>) {
    if (busy || !record || !admin) return;
    setBusy(true);
    try { await action(); }
    catch (cause) { notice((cause as Error).message, true); }
    finally { setBusy(false); }
  }
  async function save() {
    await perform(async () => {
      if (!value || !form || !record || !value.name.trim()) return;
      const next = { ...form, name: value.name.trim(), description: value.description, acceptResponses: value.acceptResponses,
        version: value.acceptResponses && form.version === 0 ? 1 : form.version,
        committed: form.committed || value.acceptResponses };
      const saved = await journal.save({ value: next, revision: record.revision });
      setStored(saved.result);
      setDraft(undefined);
      notice(saved.cleaned ? 'Settings saved' : 'Saved to the server. The local retry entry could not be cleared.');
      if (journal.isActive()) back();
    });
  }
  async function duplicate() {
    await perform(async () => {
      if (!form || creation.locked) return;
      const uuid = 'local:' + randomUUID();
      const next = {
        ...form, id: uuid, name: form.name + ' copy', owner: profile.username ?? profile.email,
        questions: form.questions.map(question => ({ ...question, id: randomUUID() })),
        acceptResponses: false, committed: false, responses: [], assignments: {}, shifts: [], eligibleScouterIds: [], version: 0,
      };
      const saved = await creation.save({ revision: 'new', value: next });
      notice(saved.cleaned ? 'Form duplicated' : 'Form duplicated. The local retry entry could not be cleared.');
      if (creation.isActive()) go({ name: 'form', id: saved.result.id }, { replace: true });
    });
  }
  async function apply() {
    await perform(async () => {
      if (!form || !record) return;
      if (confirm === 'delete') {
        await workspaceApi.deleteForm(form.id, record.revision, randomUUID());
        invalidateForms();
        setConfirm(undefined); notice('Form deleted'); go({ name: 'root', tab: 'Forms' });
      } else if (confirm === 'publish' && form.questions.length && !publication.locked) {
        const template: Template = { id: randomUUID(), name: form.name, target: form.target, creator: profile.username ?? profile.email,
          version: form.version, questions: form.questions };
        setConfirm(undefined);
        const saved = await publication.save({ revision: 'new', value: template });
        notice(saved.cleaned ? 'Template published' : 'Template published. The local retry entry could not be cleared.');
      }
    });
  }

  async function recover(discard: boolean) {
    try {
      if (discard) { await journal.discard(); notice('Saved edit discarded'); }
      else {
        const saved = await journal.save();
        notice(saved.cleaned ? 'Form edit saved' : 'Saved to the server. The local retry entry could not be cleared.');
      }
      setDraft(undefined);
      setStored(undefined);
      result.reload();
    } catch (error) { notice((error as Error).message, true); }
  }

  async function recoverCreation(discard: boolean) {
    try {
      if (discard) { await creation.discard(); notice('Saved draft discarded'); }
      else {
        const saved = await creation.save();
        notice(saved.cleaned ? 'Form created' : 'Form created. The local retry entry could not be cleared.');
        if (creation.isActive()) go({ name: 'form', id: saved.result.id }, { replace: true });
      }
    } catch (error) { notice((error as Error).message, true); }
  }

  async function recoverPublication(discard: boolean) {
    try {
      if (discard) { await publication.discard(); notice('Saved template discarded'); }
      else {
        const saved = await publication.save();
        notice(saved.cleaned ? 'Template published' : 'Template published. The local retry entry could not be cleared.');
      }
    } catch (error) { notice((error as Error).message, true); }
  }

  return <Page title="Form settings" back={() => { if (!busy) back(); }} footer={admin && form ? <View style={[styles.flexText, { gap: 8 }]}>
    <Button label="Save changes" disabled={!dirty || !value?.name.trim() || busy || (!!value?.acceptResponses && !form.questions.length)}
      onPress={() => void save()} />
    <Button secondary label="Export form data" disabled={busy} onPress={() =>
      void perform(() => shareJson(form.name, JSON.stringify(form, null, 2)))} />
  </View> : undefined}>
    <FormSavedDraft journal={journal} retry={() => void recover(false)} onDiscard={() => void recover(true)} />
    <FormSavedDraft journal={creation} retry={() => void recoverCreation(false)} onDiscard={() => void recoverCreation(true)} />
    <SavedWorkspaceEdit admin={publication.admin} pending={publication.pending} busy={publication.busy} label="template publication"
      onRetry={() => void recoverPublication(false)} onDiscard={() => void recoverPublication(true)}>
      {template => <>
        <Text style={styles.section}>{template.name}</Text>
        {template.questions.map(question => <QuestionPreview key={question.id} question={question} />)}
      </>}
    </SavedWorkspaceEdit>
    <Message {...result} retry={result.reload} />
    {value && form && <>
      <Field label="Name" value={value.name} editable={admin} onChangeText={name => setDraft({ ...value, name })} />
      <Field label="Description" value={value.description} editable={admin} onChangeText={description => setDraft({ ...value, description })} multiline />
      <Row title="Target" detail={targets[form.target].label} />
      <Switch label="Accept responses" checked={value.acceptResponses} disabled={busy || !admin || !form.questions.length}
        onCheckedChange={acceptResponses => setDraft({ ...value, acceptResponses })} />
      {admin && <>
        <Button secondary label="Duplicate form" disabled={busy || creation.locked} onPress={() => void duplicate()} />
        <Button secondary label="Publish as template" disabled={busy || publication.locked || !form.questions.length} onPress={() => setConfirm('publish')} />
        <Button secondary label="Delete form" disabled={busy} onPress={() => setConfirm('delete')} />
      </>}
    </>}
    <Dialog title={confirm === 'delete' ? 'Delete form?' : 'Publish template?'} open={!!confirm} close={() => { if (!busy) setConfirm(undefined); }}>
      <Text style={styles.text}>{confirm === 'delete' ? 'This removes ' + form?.name + ' and its responses.' : form?.name}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 7 }}>
        <Button secondary label="Cancel" disabled={busy} onPress={() => setConfirm(undefined)} />
        <Button label={confirm === 'delete' ? 'Delete form' : 'Publish template'} disabled={busy} onPress={() => void apply()} />
      </View>
    </Dialog>
  </Page>;
}
