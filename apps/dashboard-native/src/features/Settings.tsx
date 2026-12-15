import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Dialog, IconButton, Message, Page, Row, Search, colors, styles } from '../components/ui';
import { Field } from '../components/edit';
import { AccountIdentity, DialogActions, roleLabels } from './AccountSettings';
import { request, type Person } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';

const manager = '/v1/manager/';
const nameOf = (user: Person) => user.username ?? user.email;

export function CheckboxRow({ label, checked, toggle, disabled }: { label: string; checked: boolean; toggle: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled }} disabled={disabled} onPress={toggle} style={[styles.card, { borderWidth: 0, backgroundColor: '#262626', paddingHorizontal: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }]}>
    <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: 1, borderColor: checked ? colors.accent : '#777',
      alignItems: 'center', justifyContent: 'center', backgroundColor: checked ? colors.accent : 'transparent' }}>
      {checked && <Text style={{ color: '#211631', fontWeight: '700' }}>✓</Text>}
    </View>
    <Text numberOfLines={1} style={[styles.text, styles.flexText]}>{label}</Text>
  </Pressable>;
}

export function Members({ current }: { current: boolean }) {
  const { back, go, profile } = useDashboard();
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const result = useLoad(current ? 'members' : null, signal => request<Person[]>(manager + 'users', { signal }));
  return <Page title="Members" back={back}
    action={<IconButton label="Search members" icon={search ? 'Close' : 'Search'} onPress={() => { setSearch(!search); setQuery(''); }} />}
    footer={profile.role === 'SCOUTING_LEAD' ? <View style={styles.flexText}><Button label="Promote Analysts" onPress={() => go({ name: 'promote' })} /></View> : undefined}>
    {search && <Search placeholder="Search members" autoFocus value={query} onChange={setQuery} />}
    <Message {...result} retry={result.reload} empty={result.data && !result.data.length ? 'No members' : undefined} />
    {result.data?.filter(user => (nameOf(user) + ' ' + user.email).toLowerCase().includes(query.trim().toLowerCase())).map(user =>
      <Row key={user.id} card title={nameOf(user)} subtitle={user.email} detail={user.role ? roleLabels[user.role] : undefined}
        onPress={() => go(user.id === profile.id ? { name: 'profile' } : { name: 'member', id: user.id })} />)}
  </Page>;
}

export function Member({ id }: { id: string }) {
  const { back, profile, notice } = useDashboard();
  const [dialog, setDialog] = useState<'promote' | 'rename' | 'remove'>();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const result = useLoad(id, async signal => (await request<Person[]>(manager + 'users', { signal })).find(person => person.id === id));
  const user = result.data;
  const admin = profile.role === 'SCOUTING_LEAD';
  const close = () => { if (!saving) setDialog(undefined); };
  const path = manager + 'users/' + encodeURIComponent(id);
  async function submit() {
    if (saving || !dialog || !admin || !user || user.id === profile.id) return;
    if (dialog === 'rename' && !name.trim()) {
      notice('Enter a name', true);
      return;
    }
    setSaving(true);
    try {
      if (dialog === 'promote') {
        await request(manager + 'upgradeuser', { method: 'POST', body: { user: id } });
        notice('Member promoted');
      } else if (dialog === 'rename') {
        await request(path, { method: 'PUT', body: { username: name.trim() } });
        notice('Name updated');
      } else {
        await request(path, { method: 'DELETE' });
        notice('Member removed');
        back();
      }
      setDialog(undefined);
      if (dialog !== 'remove') result.reload();
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Page title="" back={back}
    action={admin && user && <IconButton label="Rename member" icon="Rename" onPress={() => {
      setName(nameOf(user));
      setDialog('rename');
    }} />}
    footer={admin && user && <View style={{ flex: 1, gap: 8, paddingBottom: 12 }}>
      {user.role === 'ANALYST' && <Button label="Promote" onPress={() => setDialog('promote')} />}
      <Button danger label="Remove account" onPress={() => setDialog('remove')} />
    </View>}>
    <Message {...result} retry={result.reload} empty={!user && !result.error && !result.loading ? 'Member unavailable' : undefined} />
    {user && <AccountIdentity person={user} team={profile.team?.team.number} />}
    {dialog === 'rename' && <Dialog title="Rename member?" open close={close}>
      <Field label="Name" autoFocus editable={!saving} value={name} onChangeText={setName} />
      <DialogActions label="Rename" disabled={saving} cancel={close} action={() => void submit()} />
    </Dialog>}
    {dialog === 'promote' && <Dialog title="Promote to Admin?" open close={close}>
      {user && <Text style={styles.caption}>{nameOf(user)} will be able to manage the team.</Text>}
      <DialogActions label="Promote" disabled={saving} cancel={close} action={() => void submit()} />
    </Dialog>}
    {dialog === 'remove' && <Dialog title="Remove this member?" open close={close}>
      {user && <Text style={styles.caption}>{nameOf(user)} will lose access to this team.</Text>}
      <DialogActions danger label="Remove" disabled={saving} cancel={close} action={() => void submit()} />
    </Dialog>}
  </Page>;
}

export function Promote() {
  const { back, notice } = useDashboard();
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const result = useLoad('analysts', signal => request<Person[]>(manager + 'analysts', { signal }));
  async function submit() {
    if (saving || !selected.length) return;
    setSaving(true);
    try {
      const outcomes = await Promise.allSettled(selected.map(user => request(manager + 'upgradeuser', { method: 'POST', body: { user } })));
      const failures = selected.filter((_, index) => outcomes[index].status === 'rejected');
      if (failures.length) {
        setSelected(failures);
        notice('Could not promote ' + failures.length + ' selected member' + (failures.length === 1 ? '.' : 's.'), true);
        result.reload();
      } else { notice('Members promoted'); back(); }
    } finally { setSaving(false); }
  }
  return <Page title="Promote Analysts" back={back}
    footer={<View style={styles.flexText}><Button label={selected.length ? 'Promote ' + selected.length + ' Analyst' + (selected.length === 1 ? '' : 's') : 'Promote Analysts'}
      disabled={saving || !selected.length} onPress={() => void submit()} /></View>}>
    <Message {...result} retry={result.reload} empty={result.data && !result.data.length ? 'No analysts to promote' : undefined} />
    {result.data?.map(user => <CheckboxRow key={user.id} label={nameOf(user)} checked={selected.includes(user.id)}
      toggle={() => { if (!saving) setSelected(current => current.includes(user.id) ? current.filter(id => id !== user.id) : [...current, user.id]); }} />)}
  </Page>;
}
