import { RenameProfile } from '../../components/settings/RenameProfile';
import { AccountIdentity,DialogActions,LogoutDialog } from '../../components/settings/AccountControls';
import * as accounts from '../../lib/api/accounts';
import { useEffect,useRef,useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { Text,View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button,Dialog,IconButton,Message,Page,Row,TeamLogo,colors,styles } from '../../components/ui';
import { Field } from '../../components/edit';
import { AppApiError,workspacePath } from '../../lib/app-api-contract';
import { verifyAppSession } from '../../lib/auth/auth';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function ProfilePage() {
  const { profile, back, notice, signOut } = useDashboard();
  const [dialog, setDialog] = useState<'rename' | 'logout' | 'delete'>();
  const [saving, setSaving] = useState(false);
  const close = () => { if (!saving) setDialog(undefined); };
  async function deleteAccount() {
    if (saving) return;
    setSaving(true);
    try {
      await accounts.deleteAccount();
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
  const { back, go, profile, roster, notice, event } = useDashboard();
  const team = profile.team?.team;
  const admin = profile.role === 'SCOUTING_LEAD' && !!team;
  const [dialog, setDialog] = useState<'change' | 'verify'>();
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const key = current && admin ? String(team.number) : null;
  const email = useLoad(key, signal => accounts.teamEmail(signal));
  const members = useLoad(key, signal => accounts.members(signal));
  const registration = useLoad(key, signal => accounts.registration(key!, signal));
  const summaryPath = workspacePath(event?.key);
  const summary = useLoad(key ? key + summaryPath : null, async signal => {
    try {
      const result = await accounts.workspaceSummary(profile.id, event?.key, signal);
      if (result.teamNumber !== team?.number) throw new Error('Scouting totals are unavailable for this team.');
      return result;
    } catch (error) {
      if (error instanceof AppApiError && error.status === 401) return null;
      throw error;
    }
  });
  async function verify() {
    if (verifying) return;
    setVerifying(true);
    try {
      if (await verifyAppSession(profile.id)) summary.reload();
    } catch (error) { notice((error as Error).message, true); }
    finally { setVerifying(false); }
  }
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
        await accounts.resendVerification();
        notice('Verification link sent');
      } else {
        await accounts.setTeamEmail(draft.trim());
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
      <Text style={[styles.caption, { marginTop: 12, marginLeft: 12 }]}>
        {summary.data ? 'Stats (' + summary.data.season + ')' : 'Stats'}
      </Text>
      <Message {...summary} retry={summary.reload} />
      {summary.data === null && <Button secondary label="Verify to view scouting totals" disabled={verifying} onPress={() => void verify()} />}
      {summary.data && <>
        <Row card title="Reports Submitted" detail={summary.data.stats.reportsSubmitted.toLocaleString()} />
        <Row card title="Matches Scouted" detail={summary.data.stats.matchesScouted.toLocaleString()} />
        <Row card title="Tournaments Scouted" detail={summary.data.stats.eventsScouted.toLocaleString()} />
      </>}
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

type ContactDraft = { subject: string; message: string; commandId?: string };
const emptyContact: ContactDraft = { subject: '', message: '' };

export function Contact() {
  const { back, profile, notice } = useDashboard();
  const key = 'lovat.dashboard.contact:' + profile.id;
  const stored = useLoad(key, async () => {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) as ContactDraft : emptyContact;
  });
  const [draft, setDraft] = useState<ContactDraft>();
  const [busy, setBusy] = useState(false);
  const [website, setWebsite] = useState(false);
  const sending = useRef(false);
  const values = draft ?? stored.data;
  const inputStyle = [styles.card, styles.text, { backgroundColor: colors.field, borderWidth: 1, borderColor: '#666',
    paddingHorizontal: 12, minHeight: 44 }];
  function edit(next: ContactDraft) {
    if (sending.current) return;
    const fresh = { subject: next.subject, message: next.message };
    setDraft(fresh);
    void AsyncStorage.setItem(key, JSON.stringify(fresh)).catch(() => notice('Could not save the draft on this device', true));
  }

  async function send() {
    if (sending.current || !values) return;
    const subject = values.subject.trim();
    const message = values.message.trim();
    if (!subject || !message) {
      notice(subject ? 'Enter a message' : 'Enter a subject', true);
      return;
    }
    sending.current = true;
    setBusy(true);
    const commandId = values.commandId ?? randomUUID();
    const planned = { ...values, commandId };
    const submit = () => accounts.sendContact(profile.id, { subject, message }, commandId);
    try {
      await AsyncStorage.setItem(key, JSON.stringify(planned));
      setDraft(planned);
      let receipt;
      try { receipt = await submit(); }
      catch (error) {
        if (!(error instanceof AppApiError) || error.status !== 401) throw error;
        if (!await verifyAppSession(profile.id)) return;
        receipt = await submit();
      }
      if (receipt?.status !== 'accepted') throw new Error('Lovat could not confirm the message.');
      setDraft(emptyContact);
      setWebsite(false);
      // A failed storage cleanup must never report a failed send.
      await AsyncStorage.removeItem(key).catch(() => {});
      notice('Message sent');
    } catch (error) {
      if (error instanceof AppApiError && (error.status === 404 || error.code === 'contact_unavailable')) setWebsite(true);
      notice((error as Error).message, true);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <Page title="Contact us" back={back}>
    <Message {...stored} retry={stored.reload} />
    {values && <>
      <Field label="Subject" style={inputStyle} value={values.subject} editable={!busy}
        onChangeText={subject => edit({ ...values, subject })} />
      <Field label="Message" multiline textAlignVertical="top" style={[inputStyle, { minHeight: 88 }]} value={values.message}
        editable={!busy} onChangeText={message => edit({ ...values, message })} />
      <Button label="Send Message" disabled={busy} onPress={() => void send()} />
      {website && <Button secondary label="Open Lovat support" onPress={() => void WebBrowser.openBrowserAsync('https://lovat.app/support')
        .catch(() => notice('Could not open Lovat support', true))} />}
    </>}
  </Page>;
}
