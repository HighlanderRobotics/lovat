import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button, Dialog, Message, styles } from '../components/ui';
import { DialogContents } from '../components/edit';
import type { WorkspaceCommand } from './workspace-journal';

export function SavedWorkspaceEdit<V>({ admin, pending, busy, label, children, onRetry, onDiscard }: {
  admin: boolean; pending: { data?: WorkspaceCommand<V>; error?: string; reload: () => void }; busy: boolean;
  label: string; children: (value: V) => ReactNode; onRetry: () => void; onDiscard: () => void;
}) {
  const [review, setReview] = useState(false);
  const [discard, setDiscard] = useState(false);
  if (!admin) return null;
  const draft = pending.data;
  if (!draft) return <Message error={pending.error} retry={pending.reload} />;
  return <View style={[styles.card, { gap: 8 }]}>
    <Text accessibilityRole="header" style={styles.text}>
      {draft.status === 'conflict' ? 'Changed on another device' : draft.status === 'blocked' ? 'Could not save ' + label : 'Unsynced ' + label}
    </Text>
    <Text style={styles.caption}>{draft.status === 'pending' ? 'Review the local draft before retrying.'
      : draft.reason ?? 'Review this draft and the current item. It won’t be applied automatically.'}</Text>
    <Button secondary label={'Review ' + label} disabled={busy} onPress={() => setReview(true)} />
    <Dialog title={'Saved ' + label} open={review} close={() => { if (!busy) setReview(false); }}>
      <DialogContents>
        {children(draft.value)}
        {draft.status === 'pending' && <Button label={'Retry ' + label} disabled={busy} onPress={() => { setReview(false); onRetry(); }} />}
        <Button secondary label="Discard draft" disabled={busy} onPress={() => { setReview(false); setDiscard(true); }} />
      </DialogContents>
    </Dialog>
    <Dialog title="Discard draft?" open={discard} close={() => { if (!busy) setDiscard(false); }}>
      <Text style={styles.text}>This removes the local draft. It won’t undo a save the server already received.</Text>
      <Button label="Discard draft" disabled={busy} onPress={() => { setDiscard(false); onDiscard(); }} />
      <Button secondary label="Cancel" disabled={busy} onPress={() => setDiscard(false)} />
    </Dialog>
  </View>;
}
