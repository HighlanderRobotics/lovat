import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FormPhotoCarousel } from './FormPhotoCarousel';
import { useDashboard } from '../../lib/navigation/navigation';
import { Dialog, Message, Row, colors, styles } from '../ui';
import { DialogContents } from '../edit';
import { displayAnswer, summarizeAnswers, type AggregatedQuestion } from '../../features/forms/form-analysis';
import type { Response } from '../../features/forms/form-model';

function Answer({ question, answer, event, previewOnly }: {
  question: AggregatedQuestion['question']; answer: Response['answers'][string]; event?: string; previewOnly?: boolean;
}) {
  if (question.kind === 'Photo') return <FormPhotoCarousel answer={answer} event={event} label={question.title} previewOnly={previewOnly} />;
  return <Text style={styles.text}>{displayAnswer(question, answer)}</Text>;
}

export function TeamFormResponses({ responses }: { responses: Response[] }) {
  const { event } = useDashboard();
  const [detail, setDetail] = useState<AggregatedQuestion>();
  if (!responses.length) return <Message empty="No responses for this team" />;
  if (responses.length === 1) {
    const single = responses[0];
    return <>{single.questions.map(question => <View key={question.id} style={[styles.card, { gap: 6 }]}>
      <Text style={styles.caption}>{question.title}</Text>
      <Answer question={question} answer={single.answers[question.id] ?? null} event={single.match?.split('_')[0] ?? event?.key} />
    </View>)}</>;
  }
  const summary = summarizeAnswers(responses);
  return <>
    {summary.map(item => <Pressable key={item.question.id} accessibilityRole="button" onPress={() => setDetail(item)}
      style={[styles.card, { gap: 6 }]}>
      <Text style={styles.text}>{item.question.title}</Text>
      {item.mean !== undefined && <Text style={styles.caption}>{item.mean.toLocaleString(undefined, { maximumFractionDigits: 1 })}</Text>}
      {item.options?.map(option => <View key={option.label} style={{ gap: 3 }}>
        <Text style={styles.caption}>{option.label} · {Math.round(option.percent)}%</Text>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.border }}>
          <View style={{ height: '100%', borderRadius: 2, backgroundColor: colors.accent, width: option.percent + '%', minWidth: option.count ? 4 : 0 }} />
        </View>
      </View>)}
      {item.mean === undefined && !item.options && item.answers[0] && <Answer question={item.question} answer={item.answers[0].answer} event={item.answers[0].response.match?.split('_')[0] ?? event?.key} previewOnly />}
      {!item.answers.length && <Text style={styles.caption}>No answers</Text>}
    </Pressable>)}
    <Dialog title={detail?.question.title ?? ''} open={!!detail} close={() => setDetail(undefined)}>
      <DialogContents>
        {detail?.answers.map(({ response, answer }) => <View key={response.id} style={[styles.card, { gap: 6 }]}>
          <Row title={response.scouter} subtitle={response.match?.split('_')[1]?.toUpperCase()} />
          <Answer question={detail.question} answer={answer} event={response.match?.split('_')[0] ?? event?.key} />
        </View>)}
        {!detail?.answers.length && <Message empty="No answers" />}
      </DialogContents>
    </Dialog>
  </>;
}
