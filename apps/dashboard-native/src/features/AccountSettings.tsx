import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, Dialog, IconButton, Message, Page, Row, TeamLogo, colors, styles } from '../components/ui';
import { Field } from '../components/edit';
import { request, type Person } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';

const manager = '/v1/manager/';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const roleLabels = { ANALYST: 'Analyst', SCOUTING_LEAD: 'Admin' };

export function AccountAvatar({ name, small }: { name: string; small?: boolean }) {
  const size = small ? 32 : 100;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join('') || '?';
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: small ? '#424242' : '#333333',
    borderColor: '#464646', borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={[styles.text, { fontSize: small ? 12 : 40, fontWeight: '500' }]}>{initials}</Text>
  </View>;
}

export function AccountIdentity({ person, team }: { person: Person; team?: number }) {
  const name = person.username ?? person.email;
  return <View style={{ alignItems: 'center', gap: 8 }}>
    <AccountAvatar name={name} />
    <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 28, fontWeight: '500', textAlign: 'center' }}>{name}</Text>
    {team !== undefined && <Text style={[styles.text, { color: colors.secondary }]}>FRC {team}</Text>}
    {!!person.role && <Text style={styles.text}>{roleLabels[person.role]}</Text>}
  </View>;
}

export function DialogActions({ cancel, action, label, disabled, danger }: {
  cancel: () => void; action: () => void; label: string; disabled?: boolean; danger?: boolean;
}) {
  return <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
    <Button secondary label="Cancel" disabled={disabled} onPress={cancel} />
    <Button danger={danger} label={label} disabled={disabled} onPress={action} />
  </View>;
}

export function LogoutDialog({ close }: { close: () => void }) {
  const { signOut } = useDashboard();
  return <Dialog open title="Log out of Lovat?" close={close}>
    <DialogActions cancel={close} label="Log out" action={signOut} />
  </Dialog>;
}

export function ProfilePage() {
  const { profile, back, notice, signOut } = useDashboard();
  const [dialog, setDialog] = useState<'rename' | 'logout' | 'delete'>();
  const [saving, setSaving] = useState(false);
  const close = () => { if (!saving) setDialog(undefined); };
  async function deleteAccount() {
    if (saving) return;
    setSaving(true);
    try {
      await request(manager + 'user', { method: 'DELETE' });
      signOut();
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Page title="" back={back} action={<IconButton label="Rename profile" icon="Rename" onPress={() => setDialog('rename')} />}
    footer={<View style={{ flex: 1, gap: 8, paddingBottom: 12 }}>
      <Button label="Log out" onPress={() => setDialog('logout')} />
      {profile.team && <Button danger label="Delete my Account" onPress={() => setDialog('delete')} />}
    </View>}>
    <AccountIdentity person={profile} team={profile.team?.team.number} />
    {dialog === 'rename' && <RenameProfile close={close} />}
    {dialog === 'logout' && <LogoutDialog close={close} />}
    {dialog === 'delete' && <Dialog open title="Delete your account?" close={close}>
      <Text style={styles.caption}>This permanently deletes your Lovat account.</Text>
      <DialogActions cancel={close} danger label="Delete Account" disabled={saving} action={() => void deleteAccount()} />
    </Dialog>}
  </Page>;
}

export function ManageTeam({ current }: { current: boolean }) {
  const { back, go, profile, roster, notice } = useDashboard();
  const team = profile.team?.team;
  const admin = profile.role === 'SCOUTING_LEAD' && !!team;
  const [dialog, setDialog] = useState<'change' | 'verify'>();
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string>();
  const [saving, setSaving] = useState(false);
  const key = current && admin ? String(team.number) : null;
  const email = useLoad(key, signal => request<string | null>(manager + 'settings/teamemail', { signal }));
  const members = useLoad(key, signal => request<Person[]>(manager + 'users', { signal }));
  const registration = useLoad(key, signal => request<{ status: string }>(manager + 'registeredteams/' + key + '/registrationstatus', { signal }));
  const close = () => { if (!saving) setDialog(undefined); };
  const needsVerification = registration.data?.status === 'PENDING_EMAIL_VERIFICATION' || (!registration.data && !!pending);
  const address = pending ?? email.data;

  useEffect(() => {
    if (registration.data && registration.data.status !== 'PENDING_EMAIL_VERIFICATION') setPending(undefined);
  }, [registration.data]);

  async function updateEmail(resend = false) {
    if (saving || (!resend && !emailPattern.test(draft.trim()))) return;
    setSaving(true);
    try {
      if (resend) {
        await request(manager + 'onboarding/resendverificationemail', { method: 'POST' });
        notice('Verification link sent');
      } else {
        await request(manager + 'settings/teamemail', { method: 'PUT', body: { email: draft.trim() } });
        setPending(draft.trim());
        setDialog('verify');
        email.reload();
        registration.reload();
      }
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }

  return <Page title="Manage Team" back={back}>
    {!admin ? <Message empty="Admin access required" /> : <>
      <View style={[styles.row, styles.card, { borderColor: colors.border, borderWidth: 1, padding: 6 }]}>
        <TeamLogo team={roster.get(team.number) ?? team} />
        <Text style={styles.text}>FRC Team {team.number}</Text>
      </View>
      <Message {...email} retry={email.reload} />
      {!email.loading && !email.error && <Row card title="Email" detail={address ?? 'Not set'} onPress={() => {
        setDraft('');
        setDialog('change');
      }} />}
      {needsVerification && <Row card title="Verify team email" onPress={() => setDialog('verify')} />}
      <Text style={[styles.caption, { marginTop: 12, marginLeft: 12 }]}>Users</Text>
      <Row card title="View all members" detail={members.data?.length.toLocaleString()} onPress={() => go({ name: 'members' })} />
      <Row card title="Promote Analysts" onPress={() => go({ name: 'promote' })} />
      <Text style={[styles.caption, { marginTop: 12, marginLeft: 12 }]}>Stats</Text>
      {['Reports Submitted', 'Matches Scouted', 'Tournaments Scouted'].map(label => <Row key={label} card title={label} detail="—" />)}
      <View style={{ alignItems: 'center', gap: 10, marginTop: 38 }}>
        <View style={{ backgroundColor: '#333', borderRadius: 24, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.accent, fontSize: 24 }}>♥</Text>
        </View>
        <Text style={[styles.text, { fontWeight: '500' }]}>Thanks for using Lovat!</Text>
      </View>
    </>}
    {dialog === 'change' && <Dialog open title="Change team email?" close={close}>
      <Field label="New email" placeholder="Enter new email" autoFocus keyboardType="email-address" autoCapitalize="none"
        autoCorrect={false} editable={!saving} value={draft} onChangeText={setDraft} />
      <DialogActions cancel={close} label="Change" disabled={saving} action={() => {
        if (emailPattern.test(draft.trim())) void updateEmail();
        else notice('Enter a valid email address', true);
      }} />
    </Dialog>}
    {dialog === 'verify' && <Dialog open title="Check your inbox" close={close}>
      <Text style={styles.caption}>We sent you a verification link. If you don’t see it, check your spam folder.</Text>
      <DialogActions cancel={close} label="Resend" disabled={saving} action={() => void updateEmail(true)} />
    </Dialog>}
  </Page>;
}

export function Contact() {
  const { back, profile, notice } = useDashboard();
  const key = 'lovat.dashboard.contact:' + profile.id;
  const stored = useLoad(key, async () => {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) as { subject: string; message: string } : { subject: '', message: '' };
  });
  const [draft, setDraft] = useState<{ subject: string; message: string }>();
  const values = draft ?? stored.data;
  const inputStyle = [styles.card, styles.text, { backgroundColor: colors.field, borderWidth: 1, borderColor: '#666',
    paddingHorizontal: 12, minHeight: 44 }];
  function edit(next: { subject: string; message: string }) {
    setDraft(next);
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => notice('Could not save the draft on this device', true));
  }
  return <Page title="Contact us" back={back}>
    <Message {...stored} retry={stored.reload} />
    {values && <>
      <Field label="Subject" style={inputStyle} value={values.subject} onChangeText={subject => edit({ ...values, subject })} />
      <Field label="Message" multiline textAlignVertical="top" style={[inputStyle, { minHeight: 88 }]} value={values.message}
        onChangeText={message => edit({ ...values, message })} />
      <Button label="Open Lovat support" onPress={() => void WebBrowser.openBrowserAsync('https://lovat.app/support')
        .catch(() => notice('Could not open Lovat support', true))} />
    </>}
  </Page>;
}

function RenameProfile({ close }: { close: () => void }) {
  const { profile, updateProfile, notice } = useDashboard();
  const [name, setName] = useState(profile.username ?? '');
  const [saving, setSaving] = useState(false);
  async function save() {
    if (saving) return;
    if (!name.trim()) { notice('Enter a name', true); return; }
    setSaving(true);
    try {
      await request(manager + 'onboarding/username', { method: 'POST', body: { username: name.trim() } });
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
