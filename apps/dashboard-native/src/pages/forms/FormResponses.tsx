
import * as workspaceApi from '../../lib/api/workspace';
import { Text,View } from 'react-native';
import { FormPhotoCarousel } from '../../components/forms/FormPhotoCarousel';
import { Message,Page,styles } from '../../components/ui';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
import { displayAnswer } from '../../features/forms/form-analysis';
import { QuestionIcon } from '../../components/forms/FormQuestions';

export function FormResponseDetail({ formId, responseId }: { formId: string; responseId: string }) {
  const { back, event } = useDashboard();
  const result = useLoad(formId, signal => workspaceApi.readForm(formId, signal));
  const form = result.data?.value;
  const response = form?.responses.find(item => item.id === responseId && !item.voided);

  return <Page title={form?.name ?? 'Response'} back={back}>
    <Message {...result} retry={result.reload} empty={form && !response ? 'Response unavailable' : undefined} />
    {response?.questions.map(question => {
      const answer = response.answers[question.id];
      const shown = displayAnswer(question, answer);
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
        {question.kind === 'Photo' &&
          <FormPhotoCarousel answer={answer} event={response.match?.split('_')[0] ?? event?.key} label={question.title} />}
      </View>;
    })}
  </Page>;
}
