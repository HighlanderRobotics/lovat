import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { Dialog, Message, Page, Row, Search, styles } from '../components/ui';
import { request, resourcePath, type Match, type Resource } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import { displayAnswer } from './form-analysis';
import type { Form, Response } from './form-model';
import { QuestionIcon } from './FormQuestions';
import { robotPhoto } from './robot-photos';

function responseMatch(response: Response, matches: Match[]) {
  return matches.find(match => match.key === response.match || match.label === response.match);
}

function responseTitle(response: Response, matches: Match[]) {
  const match = responseMatch(response, matches);
  const matchLabel = (match?.key ?? response.match)?.split('_')[1]?.toUpperCase() ?? response.match;
  if (response.alliance) {
    const alliance = response.alliance === 'red' ? 'Red' : 'Blue';
    const lineup = match?.[response.alliance].map(team => team.number).join(', ');
    return alliance + (lineup ? ' (' + lineup + ')' : '') + (matchLabel ? ' in ' + matchLabel : '');
  }
  if (response.team != null) {
    const index = match ? [...match.red, ...match.blue].findIndex(item => item.number === response.team) : -1;
    const station = index >= 0 ? ' (' + (index < 3 ? 'R' : 'B') + (index % 3 + 1) + ')' : '';
    return response.team + station + (matchLabel ? ' in ' + matchLabel : '');
  }
  return 'Response';
}

function uploadTime(dateString: string) {
  const date = new Date(dateString);
  if (!Number.isFinite(date.getTime())) return undefined;
  return date.toLocaleString(undefined, { month: 'numeric', day: 'numeric', year: '2-digit', hour: 'numeric', minute: '2-digit' });
}

export function ResponseList({ form }: { form: Form }) {
  const { matches, go } = useDashboard();
  const [query, setQuery] = useState('');
  const rows = form.responses.filter(response => !response.voided).map(response => ({ response, title: responseTitle(response, matches) }))
    .filter(row => (row.title + ' ' + row.response.scouter).toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <Search placeholder="Search responses" value={query} onChange={setQuery} />
    {!rows.length && <Message empty={query.trim() ? 'No matching responses' : 'No responses yet'} />}
    {rows.map(({ response, title }) => {
      const posted = uploadTime(response.receivedAt);
      return <Row key={response.id} title={title} subtitle={[response.scouter, posted && 'Uploaded ' + posted].filter(Boolean).join(' · ')}
        onPress={() => go({ name: 'form-response', form: form.id, response: response.id })} />;
    })}
  </>;
}

function resolvePhoto(value: string, event: string | undefined): ImageSource | number | undefined {
  if (/^(https:\/\/|data:image\/(?:jpeg|png|webp);base64,)/i.test(value)) return { uri: value };
  const local = /^\/robot-photos\/2026-(\d+)\.jpg$/.exec(value);
  if (local) return robotPhoto(event ?? '2026casnf', Number(local[1]));
  if (value === '/design-assets/baed9.png') return robotPhoto('2026casnf', 8033);
  return undefined;
}

export function FormResponseDetail({ formId, responseId }: { formId: string; responseId: string }) {
  const { back, event } = useDashboard();
  const [photo, setPhoto] = useState<ImageSource | number>();
  const result = useLoad(formId, signal => request<Resource<Form>>(resourcePath('forms', formId), { signal }));
  const form = result.data?.value;
  const response = form?.responses.find(item => item.id === responseId && !item.voided);

  return <Page title={form?.name ?? 'Response'} back={back}>
    <Message {...result} retry={result.reload} empty={form && !response ? 'Response unavailable' : undefined} />
    {response?.questions.map(question => {
      const answer = response.answers[question.id];
      const shown = displayAnswer(question, answer);
      const photos = question.kind === 'Photo' ? (Array.isArray(answer) ? answer : typeof answer === 'string' ? [answer] : [])
        .flatMap((value, index) => {
          const source = resolvePhoto(value, response.match?.split('_')[0] ?? event?.key);
          return source ? [{ source, index }] : [];
        }) : [];
      return <View key={question.id} style={[styles.card, { borderRadius: 9, padding: 12, gap: 7 }]}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <QuestionIcon kind={question.kind} />
          <Text style={[styles.text, styles.flexText]}>{question.title}</Text>
          {(question.kind === 'Rating' || question.kind === 'Single select') &&
            <Text style={styles.text}>{question.kind === 'Rating' && typeof answer === 'number' ? answer + '/' + question.maximum : shown}</Text>}
        </View>
        {question.kind === 'Short Answer Text' && <Text selectable style={styles.caption}>{shown}</Text>}
        {question.kind === 'Multiple Select' && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Array.isArray(answer) ? answer.map((item, index) =>
            <View key={index} style={{ backgroundColor: '#414141', borderRadius: 5, paddingHorizontal: 7, paddingVertical: 4 }}>
              <Text style={styles.caption}>{displayAnswer(question, item)}</Text>
            </View>) : <Text style={styles.caption}>—</Text>}
        </View>}
        {photos.map(({ source, index }) => <Pressable key={index} accessibilityRole="button" accessibilityLabel={'Open response photo ' + (index + 1)}
          onPress={() => setPhoto(source)}>
          <Image source={source} style={{ width: '100%', aspectRatio: 1.6, borderRadius: 7 }} contentFit="cover" />
        </Pressable>)}
        {question.kind === 'Photo' && !photos.length && <Text style={styles.caption}>—</Text>}
      </View>;
    })}
    <Dialog open={photo != null} title="Response photo" close={() => setPhoto(undefined)}>
      {!!photo && <Image source={photo} style={{ width: '100%', aspectRatio: 1.38 }} contentFit="contain" />}
    </Dialog>
  </Page>;
}
