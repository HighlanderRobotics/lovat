import { QuestionPreview } from '../../components/forms/FormQuestions';
import { Message, Page } from '../../components/ui';
import { readForm } from '../../lib/api/workspace';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';

export function FormPreviewPage({ id, current }: { id: string; current: boolean }) {
  const { back } = useDashboard();
  const result = useLoad(current ? id : null, signal => readForm(id, signal), true);
  const form = result.data?.value;
  return <Page title="Form Preview" back={back}>
    <Message {...result} retry={result.reload} empty={form && !form.questions.length ? 'No questions yet' : undefined} />
    {form?.questions.map(question => <QuestionPreview key={question.id} question={question} />)}
  </Page>;
}
