import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { Checkbox, Radio, Slider, Stepper, Switch } from '@highlanderrobotics/magnolia-react-native/v2';
import { randomUUID } from 'expo-crypto';
import { Button, Dialog, IconButton, Message, Page, Segmented, colors, styles } from '../ui';
import { DialogContents, Field } from '../edit';
import { types, type Question } from '../../features/forms/form-model';
import { ratingBounds, setQuestionType, setRatingBound, validateQuestion } from '../../features/forms/form-questions';

const questionIcons = {
  Rating: require('../../../assets/forms/question-rating.svg'),
  Photo: require('../../../assets/forms/question-photo.svg'),
  'Single select': require('../../../assets/forms/question-single-select.svg'),
  'Multiple Select': require('../../../assets/forms/question-multi-select.svg'),
  'Short Answer Text': require('../../../assets/forms/question-short-answer.svg'),
};

export function QuestionIcon({ kind, selected = false }: { kind: Question['kind']; selected?: boolean }) {
  if (!kind) return null;
  return <Image accessible={false} source={questionIcons[kind]} style={{ width: 24, height: 24 }}
    tintColor={selected ? colors.accent : colors.text} contentFit="contain" />;
}

export function QuestionPreview({ question }: { question: Question }) {
  const [answer, setAnswer] = useState<number>();
  const [chosen, select] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const min = Number.isFinite(question.minimum) ? question.minimum : 0;
  const max = question.maximum > min ? question.maximum : min + 1;
  const limit = Math.max(1, Math.min(10, Math.trunc(question.maxPhotos) || 1));
  const multiple = question.kind === 'Multiple Select';
  const selections = Math.max(1, question.maximum);
  async function pickPhoto() {
    setBusy(true); setError(undefined);
    try {
      const result = await launchImageLibraryAsync({
        mediaTypes: ['images'], allowsMultipleSelection: limit > 1, selectionLimit: limit,
        quality: 0.45,
      });
      if (!result.canceled) {
        if (result.assets.length > limit) setError('Select up to ' + limit + (limit === 1 ? ' photo.' : ' photos.'));
        else setPhotos(result.assets.map(asset => asset.uri));
      }
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  return <View style={[styles.card, { padding: 12, borderRadius: 11, gap: 8 }]}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <QuestionIcon kind={question.kind} />
      <View style={styles.flexText}><Text style={styles.text}>{question.title.trim() || 'Question title'}</Text>
        <Text style={styles.caption}>{question.kind + (question.required ? '' : ' · Optional')}</Text></View>
    </View>
    {!!question.hint && <Text style={styles.caption}>{question.hint}</Text>}
    {question.kind === 'Rating' && <View style={{ gap: 4 }}>
      <Slider label="Rating" min={min} max={max} step={1} value={answer ?? Math.floor((min + max) / 2)}
        formatValue={String} onValueChange={setAnswer} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={styles.caption}>{min}</Text><Text style={styles.caption}>{max}</Text>
      </View>
    </View>}
    {question.kind === 'Photo' && <>
      {!!photos.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
        {photos.map(uri => <Image key={uri} source={{ uri }} accessibilityLabel="Preview attachment"
          style={{ width: 66, height: 66, borderRadius: 6 }} contentFit="cover" />)}
      </View>}
      <Button secondary label={photos.length ? 'Choose different photos' : 'Add photos'} disabled={busy} onPress={() => void pickPhoto()} />
      <Text style={styles.caption}>Up to {limit} {limit === 1 ? 'photo' : 'photos'}</Text>
      <Message error={error} />
    </>}
    {question.kind === 'Short Answer Text' && <Field label="Answer" placeholder="Type your answer" multiline value={text} onChangeText={setText} />}
    {(question.kind === 'Single select' || multiple) && <>
      {multiple && <Text style={styles.caption}>Select {question.minimum}–{selections} options.</Text>}
      {question.options.map(option => {
        const checked = chosen.includes(option.id);
        const disabled = multiple && !checked && chosen.length >= selections;
        const label = option.label.trim() || 'Option label';
        return <View key={option.id}>
          {multiple ? <Checkbox label={label} checked={checked} disabled={disabled}
            onCheckedChange={next => select(current => next
              ? current.includes(option.id) || current.length >= selections ? current : [...current, option.id]
              : current.filter(id => id !== option.id))} />
            : <Radio label={label} value={option.id} checked={checked} onValueChange={id => select([id])} />}
          {!!option.hint && <Text style={[styles.caption, { marginLeft: 36 }]}>{option.hint}</Text>}
        </View>;
      })}
    </>}
  </View>;
}

function NumberOption({ label, value, min, max, onValueChange }: {
  label: string; value: number; min: number; max: number; onValueChange: (value: number) => void;
}) {
  const lower = Math.max(0, min);
  const upper = Math.max(lower, max);
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
    <Text style={[styles.caption, styles.flexText]}>{label}</Text>
    <Stepper label={label.toLowerCase()} value={value} min={lower} max={upper}
      onValueChange={next => onValueChange(Math.max(lower, Math.min(upper, next)))} />
  </View>;
}

export function QuestionEditor({ initial, form, save, close, busy, allowPhotos = true }: {
  initial: Question; form: string; save: (question: Question) => Promise<void>; close: () => void; busy: boolean; allowPhotos?: boolean;
}) {
  const [tab, setTab] = useState('Type');
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [editing, setEditing] = useState<Question['options'][number]>();
  const [error, setError] = useState<string>();
  const [remove, setRemove] = useState<string>();
  const multiple = draft.kind === 'Multiple Select';
  const rating = ratingBounds(draft.minimum, draft.maximum);
  const select = draft.kind === 'Single select' || multiple;
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const back = () => { if (!busy) close(); };

  function saveOption() {
    if (!editing?.label.trim()) return;
    const exists = draft.options.find(option => option.id === editing.id);
    const next = exists ? draft.options.map(option => option.id === editing.id ? editing : option) : [...draft.options, editing];
    setDraft({ ...draft, options: next, maximum: multiple && draft.maximum === draft.options.length && !exists ? next.length : draft.maximum });
    setEditing(undefined);
  }

  return <Modal visible animationType="slide" onRequestClose={back}>
    <SafeAreaView style={styles.fill}>
      <Page title={form + ' - Questions'} back={back} action={<IconButton icon="QuestionPreview" label="Preview question" onPress={() => setPreview(true)} />}
        footer={<View style={styles.flexText}><Button label="Save changes" disabled={!dirty || busy} onPress={() => {
          const issue = validateQuestion(draft);
          setError(issue);
          if (issue) setTab(draft.kind ? 'Options' : 'Type');
          else void save(draft).catch(cause => setError((cause as Error).message));
        }} /></View>}>
        <Segmented items={['Type', 'Options']} selected={tab} onSelect={value => { if (draft.kind || value === 'Type') setTab(value); }} />
        {!!error && <Message error={error} />}
        {tab === 'Type' ? types.filter(kind => allowPhotos || kind !== 'Photo').map(kind =>
          <Pressable key={kind} accessibilityRole="radio" accessibilityState={{ checked: draft.kind === kind }}
            onPress={() => { setError(undefined); setDraft(setQuestionType(draft, kind)); }}
            style={[styles.card, { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 13, minHeight: 54, borderRadius: 12 },
              draft.kind === kind && { borderColor: colors.accent, backgroundColor: '#34313d' }]}>
            <QuestionIcon kind={kind} selected={draft.kind === kind} /><Text style={styles.text}>{kind}</Text>
          </Pressable>) : <>
          <Field label="Title" placeholder="Question title" value={draft.title} onChangeText={title => { setError(undefined); setDraft({ ...draft, title }); }} />
          <Switch label="Required" checked={draft.required}
            onCheckedChange={required => setDraft(current => ({ ...current, required }))} />
          <Field label="Hint" placeholder="Hint" value={draft.hint} onChangeText={hint => setDraft({ ...draft, hint })} />
          {draft.kind === 'Rating' && <>
            {draft.minimum < 0 && <Text style={styles.caption}>Adjust the old range before saving. Existing responses stay unchanged.</Text>}
            <NumberOption label="Minimum value" value={rating.min} min={Math.max(0, rating.max - 100)} max={rating.max - 1}
              onValueChange={value => setDraft(current => setRatingBound(current, 'minimum', value))} />
            <NumberOption label="Maximum value" value={rating.max} min={rating.min + 1} max={Math.min(1000, rating.min + 100)}
              onValueChange={value => setDraft(current => setRatingBound(current, 'maximum', value))} />
          </>}
          {draft.kind === 'Photo' && <NumberOption label="Maximum photos" value={draft.maxPhotos} min={1} max={10}
            onValueChange={maxPhotos => setDraft({ ...draft, maxPhotos })} />}
          {multiple && <>
            <Text style={styles.caption}>Selection limits</Text>
            <NumberOption label="Minimum selections" value={draft.minimum} min={0} max={Math.min(draft.maximum, draft.options.length)}
              onValueChange={minimum => setDraft({ ...draft, minimum })} />
            <NumberOption label="Maximum selections" value={draft.maximum} min={Math.max(1, draft.minimum)} max={Math.max(2, draft.options.length)}
              onValueChange={maximum => setDraft({ ...draft, maximum })} />
          </>}
          {select && <>
            <Text style={styles.caption}>Options</Text>
            {draft.options.map(option => <View key={option.id} style={[styles.card, { flexDirection: 'row', alignItems: 'center' }]}>
              <Pressable accessibilityRole="button" style={styles.flexText} onPress={() => setEditing({ ...option })}>
                <Text style={styles.text}>{option.label}</Text>
                {!!option.hint && <Text style={styles.caption}>{option.hint}</Text>}
              </Pressable>
              <IconButton icon="Rename" label={'Edit ' + option.label} onPress={() => setEditing({ ...option })} />
              <IconButton icon="Close" label={'Remove ' + option.label} onPress={() => setRemove(option.id)} />
            </View>)}
            <Button secondary label="Add option" onPress={() => setEditing({ id: randomUUID(), label: '', hint: '' })} />
          </>}
        </>}
      </Page>
      <Dialog title="Question preview" open={preview} close={() => setPreview(false)} cardOnly dismissLabel="Dismiss question preview">
        {preview && <DialogContents><QuestionPreview question={draft} /></DialogContents>}
      </Dialog>
      <Dialog title={draft.options.some(option => option.id === editing?.id) ? 'Edit option' : 'Add option'} open={!!editing} close={() => setEditing(undefined)}>
        {editing && <DialogContents>
          <Field label="Option label" value={editing.label} placeholder="Option label" onChangeText={label => setEditing({ ...editing, label })} />
          <Field label="Hint" value={editing.hint} placeholder="Hint" onChangeText={hint => setEditing({ ...editing, hint })} />
          <Button label="Save option" disabled={!editing.label.trim()} onPress={saveOption} />
        </DialogContents>}
      </Dialog>
      <Dialog title="Remove option?" open={!!remove} close={() => setRemove(undefined)}>
        <Text style={styles.text}>{draft.options.find(option => option.id === remove)?.label}</Text>
        <Button label="Remove" onPress={() => {
          const options = draft.options.filter(option => option.id !== remove);
          const maximum = multiple ? Math.max(1, Math.min(draft.maximum, options.length)) : draft.maximum;
          setDraft({ ...draft, options, maximum, minimum: multiple ? Math.min(draft.minimum, maximum) : draft.minimum });
          setRemove(undefined);
        }} />
        <Button secondary label="Cancel" onPress={() => setRemove(undefined)} />
      </Dialog>
    </SafeAreaView>
  </Modal>;
}
