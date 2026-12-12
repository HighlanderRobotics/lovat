import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Dialog, Message, styles } from '../components/ui';
import { DialogContents } from '../components/edit';
import { QuestionPreview } from './FormQuestions';
import type { useFormSave } from './useFormSave';

export function FormSavedDraft({ journal, retry, onDiscard }: {
  journal: ReturnType<typeof useFormSave>; retry: () => void; onDiscard: () => void;
}) {
  const [review, setReview] = useState(false);
  const [discard, setDiscard] = useState(false);
  const draft = journal.pending.data;
  if (!journal.admin) return null;
  if (!draft) return <Message error={journal.pending.error} retry={journal.pending.reload} />;
  const title = draft.status === 'conflict' ? 'Form changed on another device'
    : draft.status === 'blocked' ? 'This draft could not be saved' : journal.creating ? 'Unsynced new form' : 'Unsynced form edit';
  return <View style={[styles.card, { gap: 8 }]}>
    <Text accessibilityRole="header" style={styles.text}>{title}</Text>
    <Text style={styles.caption}>{draft.status === 'pending' ? 'Review the saved edit before retrying.'
      : draft.reason ?? 'Review this draft and the current form. It won’t be applied automatically.'}</Text>
    <Button label="Review saved edit" secondary disabled={journal.busy} onPress={() => setReview(true)} />
    <Dialog title="Saved edit" open={review} close={() => { if (!journal.busy) setReview(false); }}>
      <DialogContents>
        <Text style={styles.section}>{draft.value.name}</Text>
        {!!draft.value.description && <Text style={styles.text}>{draft.value.description}</Text>}
        <Text style={styles.caption}>{draft.value.acceptResponses ? 'Accepting responses' : 'Not accepting responses'}</Text>
        {draft.value.questions.map(question => <QuestionPreview key={question.id} question={question} />)}
        {Object.entries(draft.value.assignments).map(([team, assigned]) => <Text key={team} style={styles.caption}>
          Team {team}: {assigned.length} assigned
        </Text>)}
        {draft.value.shifts.map(shift => <Text key={shift.id} style={styles.caption}>{shift.name}: {shift.start}–{shift.end}</Text>)}
        {draft.status === 'pending' && <Button label="Retry this edit" disabled={journal.busy} onPress={() => { setReview(false); retry(); }} />}
        <Button label="Discard saved edit" secondary disabled={journal.busy} onPress={() => { setReview(false); setDiscard(true); }} />
      </DialogContents>
    </Dialog>
    <Dialog title="Discard saved edit?" open={discard} close={() => { if (!journal.busy) setDiscard(false); }}>
      <Text style={styles.text}>This removes the local draft. It won’t undo anything already saved on the server.</Text>
      <Button label="Discard edit" disabled={journal.busy} onPress={() => { setDiscard(false); onDiscard(); }} />
      <Button label="Cancel" secondary disabled={journal.busy} onPress={() => setDiscard(false)} />
    </Dialog>
  </View>;
}
