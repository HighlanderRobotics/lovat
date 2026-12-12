import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Dialog, Message, Page, colors, styles } from '../components/ui';
import { DialogContents, Field } from '../components/edit';
import { request } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';

type Key = { uuid: string; name: string; createdAt: string; lastUsed: string | null; requests: number };
const path = '/v1/manager/apikey';

function Check({ checked }: { checked: boolean }) {
  return <View style={{ width: 22, height: 22, borderWidth: 1, borderColor: checked ? colors.accent : '#777', borderRadius: 5,
    alignItems: 'center', justifyContent: 'center', backgroundColor: checked ? colors.accent : 'transparent' }}>
    {checked && <Text style={{ color: '#211631' }}>✓</Text>}
  </View>;
}

export function ApiKeys() {
  const { back, notice } = useDashboard();
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState<'create' | 'rename' | 'delete'>();
  const [name, setName] = useState('');
  const [secret, setSecret] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<'lastUsed' | 'requests' | 'name'>('lastUsed');
  const result = useLoad(path, signal => request<Key[] | { apiKeys: Key[] }>(path, { signal }));
  const keys = result.data ? Array.isArray(result.data) ? result.data : result.data.apiKeys : [];
  const all = keys.length > 0 && keys.every(item => selected.includes(item.uuid));
  const ordered = keys.slice().sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) :
    sort === 'requests' ? b.requests - a.requests :
    (b.lastUsed ?? '').localeCompare(a.lastUsed ?? ''));
  const label = 'Delete ' + selected.length + (selected.length === 1 ? ' Key' : ' Keys');

  async function submit() {
    if (busy || !dialog || ((dialog === 'create' || dialog === 'rename') && !name.trim())) return;
    setBusy(true);
    try {
      switch (dialog) {
        case 'create': {
          const created = await request<{ apiKey: string }>(path + '?' + new URLSearchParams({ name: name.trim() }), { method: 'POST' });
          setSecret(created.apiKey);
          notice('API key created');
          break;
        }
        case 'rename':
          await request(path + '?' + new URLSearchParams({ uuid: selected[0], name: name.trim() }), { method: 'PATCH' });
          notice('API key renamed');
          break;
        case 'delete': {
          const outcomes = await Promise.allSettled(selected.map(uuid => request(path + '?' + new URLSearchParams({ uuid }), { method: 'DELETE' })));
          const failed = selected.filter((_, index) => outcomes[index].status === 'rejected');
          if (failed.length) {
            setSelected(failed);
            result.reload();
            notice('Could not delete ' + failed.length + (failed.length === 1 ? ' key.' : ' keys.'), true);
            return;
          }
          notice(selected.length === 1 ? 'API key deleted' : 'API keys deleted');
          break;
        }
      }
      setDialog(undefined);
      setSelected([]);
      result.reload();
    } catch (error) { notice((error as Error).message, true); }
    finally { setBusy(false); }
  }

  return <Page title="Manage API Keys" back={back} footer={<View style={styles.flexText}>
    {selected.length ? <View style={{ flexDirection: 'row', gap: 8 }}>
      {selected.length === 1 && <View style={styles.flexText}><Button secondary label="Rename" onPress={() => {
        setName(keys.find(key => key.uuid === selected[0])?.name ?? '');
        setDialog('rename');
      }} /></View>}
      <View style={styles.flexText}><Button label={label} onPress={() => setDialog('delete')} /></View>
    </View> : <Button label="Create a new key" onPress={() => { setName(''); setDialog('create'); }} />}
  </View>}>
    <Message {...result} retry={result.reload} empty={result.data && !keys.length ? 'No API keys' : undefined} />
    {keys.length > 0 && <View>
      <View style={tableRow}>
        <Pressable accessibilityLabel={all ? 'Deselect all keys' : 'Select all keys'} accessibilityRole="checkbox"
          accessibilityState={{ checked: all }} onPress={() => setSelected(all ? [] : keys.map(key => key.uuid))} style={checkSlot}>
          <Check checked={all} />
        </Pressable>
        {([['name', 'Name'], ['lastUsed', 'Last used'], ['requests', 'Requests']] as const).map(([value, title]) =>
          <Pressable key={value} onPress={() => setSort(value)} style={styles.flexText}>
            <Text style={styles.caption}>{title}{sort === value ? ' ↓' : ''}</Text>
          </Pressable>)}
      </View>
      {ordered.map(key => <Pressable key={key.uuid} accessibilityLabel={key.name} accessibilityRole="checkbox"
        accessibilityState={{ checked: selected.includes(key.uuid) }} style={tableRow}
        onPress={() => setSelected(ids => ids.includes(key.uuid) ? ids.filter(id => id !== key.uuid) : [...ids, key.uuid])}>
        <View style={checkSlot}><Check checked={selected.includes(key.uuid)} /></View>
        <Text style={[styles.text, styles.flexText]} numberOfLines={1}>{key.name}</Text>
        <Text style={[styles.caption, styles.flexText]}>{key.lastUsed ? new Date(key.lastUsed).toLocaleDateString() : 'Never'}</Text>
        <Text style={[styles.caption, styles.flexText, { textAlign: 'right' }]}>{key.requests.toLocaleString()}</Text>
      </Pressable>)}
    </View>}
    <Dialog open={!!dialog} title={dialog === 'delete' ? label + '?' : dialog === 'rename' ? 'Rename API Key' : 'Create API Key'}
      close={() => { if (!busy) setDialog(undefined); }}>
      <DialogContents>
        {dialog !== 'delete' && <Field label="Name" value={name} onChangeText={setName} />}
        <Button label={dialog === 'delete' ? label : dialog === 'rename' ? 'Save Name' : 'Create Key'}
          disabled={busy || (dialog !== 'delete' && !name.trim())} onPress={() => void submit()} />
      </DialogContents>
    </Dialog>
    <Dialog open={!!secret} title="API Key Created" close={() => setSecret(undefined)}>
      <Text selectable style={styles.text}>{secret}</Text>
      <Button label="Done" onPress={() => setSecret(undefined)} />
    </Dialog>
  </Page>;
}

const checkSlot = { width: 38, minHeight: 42, justifyContent: 'center' } as const;
const tableRow = { minHeight: 44, alignItems: 'center', flexDirection: 'row', gap: 7, borderBottomWidth: 1, borderBottomColor: colors.border } as const;
