import { ScouterReports } from '../../components/scouting/ScouterReportList';
import * as scouting from '../../lib/api/scouting';
import { useState } from 'react';
import { Text,View } from 'react-native';
import { Button,Dialog,IconButton,Message,Page,styles } from '../../components/ui';
import { DialogContents,Field } from '../../components/edit';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';

export function ScouterProfile({ id, archiveOrigin, current }: { id: string; archiveOrigin: boolean; current: boolean }) {
  const { back, profile, notice } = useDashboard();
  const directory = useLoad(id, async signal => {
    const first = (await scouting.scouters(archiveOrigin, signal)).find(scout => scout.uuid === id);
    if (first) return { scout: first, archived: archiveOrigin };
    const other = (await scouting.scouters(!archiveOrigin, signal)).find(scout => scout.uuid === id);
    if (!other) throw new Error('Scouter not found.');
    return { scout: other, archived: !archiveOrigin };
  });
  const [override, setOverride] = useState<typeof directory.data>();
  const [modal, setModal] = useState<'rename' | 'archive'>();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const item = override ?? directory.data;
  const canEdit = profile.role === 'SCOUTING_LEAD';

  async function save(action: 'rename' | 'archive') {
    if (!item || busy || !canEdit) return;
    setBusy(true);
    try {
      if (action === 'rename') {
        await scouting.renameScouter(item.scout.uuid, draft.trim());
        setOverride({ ...item, scout: { ...item.scout, name: draft.trim() } });
      } else {
        await scouting.archiveScouter(item.scout.uuid, item.archived);
        setOverride({ ...item, archived: !item.archived });
      }
      setModal(undefined);
      notice(action === 'rename' ? 'Scouter renamed' : item.archived ? 'Scouter restored' : 'Scouter archived');
    } catch (error) { notice((error as Error).message, true); }
    finally { setBusy(false); }
  }

  return <Page title={item ? item.scout.name + (item.archived ? ' · Archived' : '') : 'Scouter profile'} back={back} wideActions={canEdit}
    action={item && canEdit ? <View style={{ flexDirection: 'row' }}>
      <IconButton label="Rename scouter" icon="Rename" onPress={() => { setDraft(item.scout.name); setModal('rename'); }} />
      <IconButton label={item.archived ? 'Restore scouter' : 'Archive scouter'} icon={item.archived ? 'Restore' : 'Archive'} onPress={() => setModal('archive')} />
    </View> : undefined}>
    <Message {...directory} retry={directory.reload} />
    {item && <ScouterReports scouter={id} name={item.scout.name} current={current} />}
    <Dialog open={!!modal} title={modal === 'rename' ? 'Rename scouter' : item?.archived ? 'Restore scouter?' : 'Archive scouter?'}
      close={() => { if (!busy) setModal(undefined); }}>
      <DialogContents>
        {modal === 'rename' ? <Field label="Name" value={draft} onChangeText={setDraft} /> :
          <Text style={styles.text}>{item?.scout.name}</Text>}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <Button secondary label="Cancel" disabled={busy} onPress={() => setModal(undefined)} />
          <Button label={modal === 'rename' ? 'Rename' : item?.archived ? 'Restore' : 'Archive'}
            disabled={busy || (modal === 'rename' && (!draft.trim() || item?.scout.name === draft.trim()))}
            onPress={() => { if (modal) void save(modal); }} />
        </View>
      </DialogContents>
    </Dialog>
  </Page>;
}
