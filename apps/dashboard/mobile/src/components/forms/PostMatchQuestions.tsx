import { useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { randomUUID } from 'expo-crypto';
import { Button, Message, Page, Segmented, styles } from '../ui';
import { QuestionEditor } from './FormQuestions';
import { QuestionCard } from './FormTemplates';
import { workspace, saveWorkspaceResource } from '../../lib/api/workspace';
import { request } from '../../lib/api/client';
import type { Resource } from '../../lib/api/types';
import type { Question } from '../../features/forms/form-model';

type Definition = { id: 'post-match'; questions: Question[] };
type Response = { uuid: string; teamNumber: number; tournamentKey: string; matchType: string; matchNumber: number; questions: Question[]; answers: Record<string, string | number | string[]> };
const blank = (): Question => ({ id: randomUUID(), kind: '', title: '', hint: '', required: false, minimum: 0, maximum: 10, maxPhotos: 1, options: [] });
const format = (q: Question, answer: Response['answers'][string] | undefined) =>
  answer === undefined ? 'Not answered' : Array.isArray(answer) ? answer.map(id => q.options.find(o => o.id === id)?.label ?? id).join(', ') : q.options.find(o => o.id === answer)?.label ?? String(answer);

export function PostMatchQuestions({ close, canEdit }: { close: () => void; canEdit: boolean }) {
  const [record, setRecord] = useState<Resource<Definition>>();
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState<Question>();
  const [tab, setTab] = useState('Questions');
  const [responses, setResponses] = useState<Response[]>([]);
  const [next, setNext] = useState<number | null>(0);
  const [loadingResponses, setLoadingResponses] = useState(false);
  async function load() {
    setLoaded(false); setError(undefined);
    try { setRecord((await workspace<Definition>('post-match'))[0]); setLoaded(true); }
    catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { void load(); }, []);
  async function loadResponses(skip: number) {
    setLoadingResponses(true); setError(undefined);
    try {
      const page = await request<{ items: Response[]; nextSkip: number | null }>('/v1/manager/post-match-responses?take=25&skip=' + skip);
      setResponses(previous => skip === 0 ? page.items : [...previous, ...page.items]);
      setNext(page.nextSkip);
    } catch (e) { setError((e as Error).message); }
    finally { setLoadingResponses(false); }
  }
  const questions = record?.value.questions ?? [];
  async function save(questions: Question[]) {
    if (!canEdit || !loaded || busy || questions.length > 5) throw new Error('Reload the questions before saving.');
    setBusy(true); setError(undefined);
    try {
      setRecord(await saveWorkspaceResource('post-match', { id: 'post-match' as const, questions }, record?.revision ?? 'new', randomUUID()));
      setQuestion(undefined);
    } catch (e) { setError((e as Error).message); throw e; }
    finally { setBusy(false); }
  }
  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={styles.fill}>
      <Page title="Post-match questions" back={close}>
        <Text style={styles.caption}>Only your team can see these questions and answers.</Text>
        <Segmented items={['Questions', 'Responses']} selected={tab} onSelect={value => {
          setTab(value); setError(undefined);
          if (value === 'Responses') void loadResponses(0);
        }} />
        <Message error={error} loading={tab === 'Questions' ? !loaded && !error : loadingResponses} retry={tab === 'Questions' ? load : () => void loadResponses(0)} />
        {tab === 'Questions' && loaded && <>
          <Text style={styles.caption}>{questions.length}/5 questions</Text>
          {questions.map(item => <View key={item.id} style={{ gap: 4 }}>
            <QuestionCard question={item} onPress={canEdit ? () => setQuestion(item) : undefined} />
            {canEdit && <Button secondary label="Remove question" disabled={busy} onPress={() => void save(questions.filter(q => q.id !== item.id)).catch(() => {})} />}
          </View>)}
          {canEdit && <Button label="Add new question" disabled={busy || questions.length >= 5} onPress={() => setQuestion(blank())} />}
        </>}
        {tab === 'Responses' && <>
          {!responses.length && !loadingResponses && !error && <Message empty="No responses yet" />}
          {responses.map(item => <View key={item.uuid} style={styles.card}>
            <Text style={styles.text}>Team {item.teamNumber} · {item.tournamentKey} · {item.matchType} {item.matchNumber}</Text>
            {item.questions.map(q => <View key={q.id}>
              <Text style={styles.caption}>{q.title}</Text><Text style={styles.text}>{format(q, item.answers[q.id])}</Text>
            </View>)}
          </View>)}
          {next !== null && next > 0 && <Button secondary label="Load more" disabled={loadingResponses} onPress={() => void loadResponses(next)} />}
        </>}
      </Page>
      {question && <QuestionEditor initial={question} form="Post-match" busy={busy} allowPhotos={false} close={() => setQuestion(undefined)}
        save={draft => save(questions.some(q => q.id === draft.id) ? questions.map(q => q.id === draft.id ? draft : q) : [...questions, draft])} />}
    </SafeAreaView>
  </Modal>;
}
