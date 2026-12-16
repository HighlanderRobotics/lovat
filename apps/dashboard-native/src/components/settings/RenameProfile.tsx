import { DialogActions } from '../../components/settings/AccountControls';
import * as accounts from '../../lib/api/accounts';
import { useState } from 'react';
import { Dialog } from '../../components/ui';
import { Field } from '../../components/edit';
import { useDashboard } from '../../lib/navigation/navigation';

export function RenameProfile({ close }: { close: () => void }) {
  const { profile, updateProfile, notice } = useDashboard();
  const [name, setName] = useState(profile.username ?? '');
  const [saving, setSaving] = useState(false);
  async function save() {
    if (saving) return;
    if (!name.trim()) { notice('Enter a name', true); return; }
    setSaving(true);
    try {
      await accounts.setUsername(name.trim());
      updateProfile({ ...profile, username: name.trim() });
      close();
      notice('Name updated');
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Dialog title="Rename Profile" open close={() => { if (!saving) close(); }}>
    <Field label="Name" autoFocus value={name} editable={!saving} onChangeText={setName} />
    <DialogActions label="Rename" disabled={saving} cancel={close} action={() => void save()} />
  </Dialog>;
}
