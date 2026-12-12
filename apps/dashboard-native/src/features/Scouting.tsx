import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Dialog, IconButton, Message, Page, Row, Search, styles } from '../components/ui';
import { Field, DialogContents } from '../components/edit';
import { request, type Scout } from '../lib/api';
import { useDashboard } from '../lib/navigation';
import { useLoad } from '../lib/load';

export function Scouting() {
  const { event, go } = useDashboard();
  return <Page title="Scouting" large compact action={<IconButton label="Scan QR codes" icon="▦" onPress={() => go({ name: 'report-scanner' })} />}>
    <Row title="Schedule" subtitle={event?.name} card onPress={() => go({ name: 'scouting-schedule' })} />
    <Row title="Scouters" card onPress={() => go({ name: 'scouters', archived: false })} />
    <Row title="Team Rankings" card onPress={() => go({ name: 'rankings' })} />
    <Row title="Alliances" card onPress={() => go({ name: 'alliances' })} />
  </Page>;
}

export function Scouters({ archived }: { archived: boolean }) {
  const { back, go, notice } = useDashboard();
  const result = useLoad(String(archived), signal => request<Scout[]>('/v1/manager/scoutershift/scouters?archived=' + archived, { signal }));
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<{ kind: 'add' | 'rename' | 'archive'; scout?: Scout }>();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const rows = (result.data ?? []).filter(scout => scout.name.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const open = (kind: 'add' | 'rename' | 'archive', scout?: Scout) => { setDialog({ kind, scout }); setName(scout?.name ?? ''); };
  async function save() {
    if (!dialog || saving) return;
    const { kind, scout } = dialog;
    setSaving(true);
    try {
      if (kind === 'add') await request('/v1/manager/scouterdashboard', { method: 'POST', body: { name: name.trim() } });
      if (kind === 'rename') await request('/v1/manager/scoutername', { method: 'PUT', body: { scouterUuid: scout!.uuid, newName: name.trim() } });
      if (kind === 'archive') await request('/v1/manager/' + (archived ? 'unarchive' : 'archive') + '/uuid/' + scout!.uuid, { method: 'POST' });
      setDialog(undefined);
      result.reload();
      notice(kind === 'add' ? 'Scouter added' : kind === 'rename' ? 'Scouter renamed' : archived ? 'Scouter restored' : 'Scouter archived');
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Page title={archived ? 'Archived Scouters' : 'Scouters'} back={back} compact
    action={!archived ? <IconButton label="Archived scouters" icon="▣" onPress={() => go({ name: 'scouters', archived: true })} /> : undefined}
    footer={!archived ? <View style={styles.flexText}><Button label="Add Scouter" onPress={() => open('add')} /></View> : undefined}>
    <Search value={query} onChange={setQuery} placeholder="Search scouters" />
    <Message {...result} retry={result.reload} empty={result.data && !rows.length ? 'No scouters found' : undefined} />
    {rows.map(scout => <View key={scout.uuid} style={[styles.card, { flexDirection: 'row', alignItems: 'center' }]}>
      <Text numberOfLines={1} style={[styles.text, styles.flexText]}>{scout.name}</Text>
      {!archived && <IconButton label={'Rename ' + scout.name} icon="✎" onPress={() => open('rename', scout)} />}
      <IconButton label={(archived ? 'Restore ' : 'Archive ') + scout.name} icon={archived ? '↶' : '▣'} onPress={() => open('archive', scout)} />
    </View>)}
    <Dialog open={!!dialog} title={dialog?.kind === 'archive' ? archived ? 'Restore Scouter' : 'Archive Scouter' : dialog?.kind === 'rename' ? 'Rename Scouter' : 'Add Scouter'} close={() => { if (!saving) setDialog(undefined); }}>
      <DialogContents>{dialog?.kind === 'archive' ? <Text style={styles.text}>{dialog.scout?.name}</Text>
        : <Field label="Name" value={name} onChangeText={setName} />}
        <Button label="Confirm" disabled={saving || (dialog?.kind !== 'archive' && !name.trim())} onPress={() => void save()} />
      </DialogContents>
    </Dialog>
  </Page>;
}
