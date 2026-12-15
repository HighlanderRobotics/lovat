import { useState } from 'react';
import { Modal, Pressable, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { launchImageLibraryAsync } from 'expo-image-picker';
import Slider from '@react-native-community/slider';
import { randomUUID } from 'expo-crypto';
import { Button, Dialog, IconButton, Message, Page, Row, Segmented, colors, styles } from '../components/ui';
import { DialogContents, Field } from '../components/edit';
import { types, type Question } from './form-model';
import { setQuestionType, validateQuestion } from './form-questions';

const questionIcons = {
  Rating: require('../../assets/question-rating.svg'),
  Photo: require('../../assets/question-photo.svg'),
  'Single select': require('../../assets/question-single-select.svg'),
  'Multiple Select': require('../../assets/question-multi-select.svg'),
  'Short Answer Text': require('../../assets/question-short-answer.svg'),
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Slider style={styles.flexText} accessibilityLabel="Rating" minimumValue={min} maximumValue={max} step={1}
          minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.border}
          value={answer ?? Math.floor((min + max) / 2)} onValueChange={setAnswer} />
        <Text style={styles.caption}>{answer ?? '—'}</Text>
      </View>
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
        return <Pressable key={option.id} accessibilityRole={multiple ? 'checkbox' : 'radio'}
          accessibilityState={{ checked, disabled }} disabled={disabled}
          onPress={() => select(multiple ? checked ? chosen.filter(id => id !== option.id) : [...chosen, option.id] : [option.id])}
          style={{ minHeight: 35, flexDirection: 'row', gap: 9, alignItems: 'center', opacity: disabled ? 0.45 : 1 }}>
          <View style={{ width: 19, height: 19, borderRadius: multiple ? 4 : 10, borderWidth: checked && !multiple ? 5 : 1,
            borderColor: checked ? colors.accent : colors.secondary, backgroundColor: multiple && checked ? colors.accent : 'transparent',
            alignItems: 'center', justifyContent: 'center' }}>
            {multiple && checked && <Text style={{ color: '#211631', fontSize: 12 }}>✓</Text>}
          </View>
          <View style={styles.flexText}><Text style={styles.text}>{option.label.trim() || 'Option label'}</Text>
            {!!option.hint && <Text style={styles.caption}>{option.hint}</Text>}</View>
        </Pressable>;
      })}
    </>}
  </View>;
}

function Stepper({ label, value, step, min, max }: { label: string; value: number; step: (value: number) => void; min: number; max: number }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 44 }}>
    <Text style={[styles.caption, styles.flexText]}>{label}</Text>
    {([-1, 1] as const).map(direction => {
      const leaving = value + direction;
      const disabled = leaving < min || leaving > max;
      return <View key={direction} style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        {direction === 1 && <Text style={[styles.section, { width: 42, textAlign: 'center' }]}>{value}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel={(direction === -1 ? 'Decrease ' : 'Increase ') + label.toLowerCase()}
          disabled={disabled} onPress={() => step(leaving)} style={{ width: 44, height: 44, borderRadius: 8,
            backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : 1 }}>
          <Text style={[styles.text, { fontSize: 23, lineHeight: 28 }]}>{direction === -1 ? '−' : '+'}</Text>
        </Pressable>
      </View>;
    })}
  </View>;
}

export function QuestionEditor({ initial, form, save, close, busy }: {
  initial: Question; form: string; save: (question: Question) => Promise<void>; close: () => void; busy: boolean;
}) {
  const [tab, setTab] = useState('Type');
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [editing, setEditing] = useState<Question['options'][number]>();
  const [error, setError] = useState<string>();
  const [remove, setRemove] = useState<string>();
  const multiple = draft.kind === 'Multiple Select';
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
        {tab === 'Type' ? types.map(kind =>
          <Pressable key={kind} accessibilityRole="radio" accessibilityState={{ checked: draft.kind === kind }}
            onPress={() => { setError(undefined); setDraft(setQuestionType(draft, kind)); }}
            style={[styles.card, { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 13, minHeight: 54, borderRadius: 12 },
              draft.kind === kind && { borderColor: colors.accent, backgroundColor: '#34313d' }]}>
            <QuestionIcon kind={kind} selected={draft.kind === kind} /><Text style={styles.text}>{kind}</Text>
          </Pressable>) : <>
          <Field label="Title" placeholder="Question title" value={draft.title} onChangeText={title => { setError(undefined); setDraft({ ...draft, title }); }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44 }}>
            <Switch accessibilityLabel="Required" value={draft.required} trackColor={{ true: colors.accent }}
              onValueChange={required => setDraft({ ...draft, required })} />
            <Text style={styles.text}>Required</Text>
          </View>
          <Field label="Hint" placeholder="Hint" value={draft.hint} onChangeText={hint => setDraft({ ...draft, hint })} />
          {draft.kind === 'Rating' && <>
            <Stepper label="Minimum value" value={draft.minimum} min={Math.max(-1000, draft.maximum - 100)} max={draft.maximum - 1}
              step={minimum => setDraft({ ...draft, minimum })} />
            <Stepper label="Maximum value" value={draft.maximum} min={draft.minimum + 1} max={Math.min(1000, draft.minimum + 100)}
              step={maximum => setDraft({ ...draft, maximum })} />
          </>}
          {draft.kind === 'Photo' && <Stepper label="Maximum photos" value={draft.maxPhotos} min={1} max={10}
            step={maxPhotos => setDraft({ ...draft, maxPhotos })} />}
          {multiple && <>
            <Text style={styles.caption}>Selection limits</Text>
            <Stepper label="Minimum selections" value={draft.minimum} min={0} max={Math.min(draft.maximum, draft.options.length)}
              step={minimum => setDraft({ ...draft, minimum })} />
            <Stepper label="Maximum selections" value={draft.maximum} min={Math.max(1, draft.minimum)} max={Math.max(2, draft.options.length)}
              step={maximum => setDraft({ ...draft, maximum })} />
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
      <Dialog title="Question preview" open={preview} close={() => setPreview(false)}>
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
