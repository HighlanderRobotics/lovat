import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, Dialog, IconButton, Message, Row, colors, styles } from '../components/ui';
import { Field } from '../components/edit';
import { ApiError, request, type Profile, type Team } from '../lib/api';
import { useLoad } from '../lib/load';
import { registrationPhase, type RegistrationStatus, type SetupPhase } from './onboarding-state';

const api = '/v1/manager/';
type Registration = { status: RegistrationStatus; email?: string; teamEmail?: string };
const getRegistration = (team: Team, signal?: AbortSignal) => request<Registration>(
  api + 'registeredteams/' + team.number + '/registrationstatus', { signal });
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

function TextButton({ label, action, disabled }: { label: string; action: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={action} disabled={disabled}
    style={{ alignItems: 'center', justifyContent: 'center', minHeight: 40, opacity: disabled ? 0.5 : 1 }}>
    <Text style={[styles.text, { color: colors.accent }]}>{label}</Text>
  </Pressable>;
}

export function Welcome({ login, busy, error }: { login: (signup: boolean) => void; busy: boolean; error?: string }) {
  const { width } = useWindowDimensions();
  return <View style={styles.fill}>
    <View pointerEvents="none" style={{ width: 612, height: 612, position: 'absolute', left: (width - 612) / 2 }}>
      <Image source={require('../../assets/welcome-field.png')} style={{ width: 612, height: 612 }} contentFit="cover" />
      <Svg width={612} height={612} style={{ position: 'absolute' }}>
        <Defs><LinearGradient id="welcome-fade" x1="0" y1="0" x2="0%" y2="100%">
          <Stop offset={0} stopColor={colors.bg} stopOpacity={0} />
          <Stop offset={1} stopColor={colors.bg} />
        </LinearGradient></Defs>
        <Rect width={612} height={612} fill="url(#welcome-fade)" />
      </Svg>
    </View>
    <View style={{ position: 'absolute', top: '54%', left: 26, right: 26 }}>
      <Text style={{ color: colors.secondary, fontSize: 24, fontWeight: '500' }}>Welcome to</Text>
      <Text style={{ color: colors.text, fontSize: Math.min(40, Math.max(30, width * 0.102)), fontWeight: '500', marginTop: 6 }}
        numberOfLines={1} adjustsFontSizeToFit>Lovat Dashboard</Text>
    </View>
    <View style={{ position: 'absolute', bottom: 16, left: 26, right: 26, gap: 7 }}>
      <Message error={error} />
      <Button label="Create an account" disabled={busy} onPress={() => login(true)} />
      <TextButton label="Sign in" disabled={busy} action={() => login(false)} />
    </View>
  </View>;
}

function Setup({ title, back, centered, art, children, footer, error }: {
  title: string; back?: () => void; centered?: boolean; art?: ReactNode; children?: ReactNode; footer?: ReactNode; error?: string;
}) {
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
    <ScrollView contentContainerStyle={{ paddingHorizontal: 26, paddingTop: 20, paddingBottom: 14, gap: 11 }}
      keyboardShouldPersistTaps="handled">
      {back && <View style={{ marginLeft: -12 }}><IconButton label="Back" icon="Back" onPress={back} /></View>}
      {art}
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 30, lineHeight: 40, fontWeight: '500',
        textAlign: centered ? 'center' : 'left' }}>{title}</Text>
      {children}
    </ScrollView>
    <View style={{ paddingHorizontal: 26, paddingBottom: 18, gap: 7 }}>
      {!!error && <Text accessibilityRole="alert" style={[styles.caption, { color: '#ffd0cd' }]}>{error}</Text>}
      {footer}
    </View>
  </KeyboardAvoidingView>;
}

function SetupInput({ label, value, change, keyboardType, uppercase }: {
  label: string; value: string; change: (value: string) => void;
  keyboardType?: 'email-address' | 'url'; uppercase?: boolean;
}) {
  return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.secondary} value={value}
    onChangeText={change} autoFocus keyboardAppearance="dark" keyboardType={keyboardType}
    autoCapitalize={uppercase ? 'characters' : keyboardType ? 'none' : 'words'} autoCorrect={false}
    style={[styles.inputText, { minHeight: 44, borderWidth: 1, borderColor: '#777', borderRadius: 7, paddingHorizontal: 12,
      backgroundColor: '#262626', fontSize: 16 }]} />;
}

const help = { color: colors.secondary, fontSize: 16, lineHeight: 24 };
export function Onboarding({ profile, ready, signOut, loadingView, reveal }: {
  profile: Profile; ready: (profile: Profile) => void; signOut: () => void; loadingView?: ReactNode; reveal?: () => void;
}) {
  const completion = 'lovat.dashboard.onboarding:' + profile.id;
  const [current, setCurrent] = useState(profile);
  const [decision, setDecision] = useState<{ phase: SetupPhase; email?: string }>();
  const [selected, setSelected] = useState<Team>();
  const [name, setName] = useState(profile.username ?? '');
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [page, setPage] = useState(0);
  const [teamRows, setTeamRows] = useState<{ filter: string; rows: Team[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [lostCode, setLostCode] = useState(false);
  const [sentTo, setSentTo] = useState<string>();
  const [editEmail, setEditEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [resent, setResent] = useState(false);
  const initial = useLoad('onboarding:' + profile.id, async signal => {
    if (!profile.username?.trim()) return { phase: 'name' as const };
    if (!profile.team) {
      return { phase: (await AsyncStorage.getItem(completion)) === '1' ? 'ready' as const : 'team' as const };
    }
    const registration = await getRegistration(profile.team.team, signal);
    return { phase: registrationPhase(registration.status, false), email: registration.teamEmail ?? registration.email };
  });
  const state = decision ?? initial.data;
  const phase = state?.phase;
  useEffect(() => { if (initial.error || (phase && phase !== 'ready')) reveal?.(); }, [initial.error, phase, reveal]);
  const team = selected ?? current.team?.team;
  useEffect(() => {
    const debounce = setTimeout(() => {
      if (query.trim() !== teamFilter) { setTeamFilter(query.trim()); setPage(0); }
    }, 200);
    return () => clearTimeout(debounce);
  }, [query, teamFilter]);
  const catalog = useLoad(phase === 'team' ? 'onboarding-teams:' + teamFilter + ':' + page : null,
    signal => request<{ teams: Team[]; count: number }>(api + 'teams?' + new URLSearchParams({
      take: '50', skip: String(page * 50), filter: teamFilter,
    }), { signal }));
  useEffect(() => {
    if (!catalog.data) return;
    const next = catalog.data.teams;
    setTeamRows(previous => {
      const existing = page && previous?.filter === teamFilter ? previous.rows : [];
      return { filter: teamFilter, rows: [...new Map([...existing, ...next].map(team => [team.number, team])).values()] };
    });
  }, [catalog.data, page, teamFilter]);
  const results = teamRows?.filter === query.trim() ? teamRows.rows : [];

  useEffect(() => {
    if (phase === 'ready') ready(current);
  }, [phase, current, ready]);

  async function attempt(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError(undefined);
    try { await action(); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function step(phase: SetupPhase, email?: string) {
    setDecision({ phase, email }); setInput(''); setError(undefined); setResent(false);
  }
  async function refreshTeam(candidate: Team, choseTeam: boolean, requiredStatus?: RegistrationStatus) {
    const registration = await getRegistration(candidate);
    if (registration.status === requiredStatus) throw new Error('Verification is still pending.');
    setSelected(candidate);
    const next = registrationPhase(registration.status, choseTeam);
    step(next, registration.teamEmail ?? registration.email);
  }
  const primary = (label: string, action: () => void, disabled = false) => <Button label={label} onPress={action} disabled={disabled || busy} />;
  const teamList = () => { setSelected(undefined); step('team'); };
  if (initial.error && !phase) return <Setup title="Couldn’t load your account" footer={<>
    {primary('Retry', initial.reload)}
    <TextButton label="Back to sign in" action={signOut} />
  </>} error={initial.error} />;
  if (!phase || phase === 'ready') return <>{loadingView ?? <Setup title=""><Message loading /></Setup>}</>;
  if (phase === 'name') return <Setup title="Add your name" centered
    art={<Image source={require('../../assets/onboarding-name.svg')} accessible={false}
      style={{ width: 222, height: 75, alignSelf: 'center', marginVertical: 12 }} contentFit="contain" />}
    error={error} footer={primary('Next', () => void attempt(async () => {
      await request(api + 'onboarding/username', { method: 'POST', body: { username: name.trim() } });
      setCurrent({ ...current, username: name.trim() });
      if (current.team) await refreshTeam(current.team.team, false);
      else step('team');
    }), !name.trim())}>
    <SetupInput label="Name" value={name} change={setName} />
    <Text style={help}>e.g., a first name and last initial. Your teammates will use this to identify you.</Text>
  </Setup>;
  if (phase === 'team') return <Setup title="Join a team" error={error} footer={<Button secondary label="Skip" disabled={busy} onPress={() => void attempt(async () => {
    await request(api + 'noteam', { method: 'POST' });
    setCurrent({ ...current, team: null });
    step('data');
  })} />}>
    <SetupInput label="Search" value={query} change={setQuery} />
    <Message loading={!results.length && (catalog.loading || query.trim() !== teamFilter)}
      error={catalog.error} retry={catalog.reload} empty={catalog.data && !results.length ? 'No teams found' : undefined} />
    {results.map(candidate => <Row key={candidate.number} card title={String(candidate.number)} subtitle={candidate.name}
      onPress={() => void attempt(() => refreshTeam(candidate, true))} />)}
    {!!catalog.data && query.trim() === teamFilter && results.length < catalog.data.count &&
      <Button secondary label="Load more" onPress={() => setPage(page + 1)} />}
  </Setup>;
  if (phase === 'data') return <Setup title="Customize your data" error={error} footer={primary('Got it', () => void attempt(async () => {
    await AsyncStorage.setItem(completion, '1');
    ready(current);
  }))}>
    <Text style={help}>By default, Lovat sources the data displayed here from all scouters from all teams and tournaments. This can be changed at any time in settings.</Text>
  </Setup>;
  if (!team) return <Setup title="Join a team" footer={primary('Choose a team', teamList)} />;
  if (phase === 'register') return <Setup title="Register your team?" back={teamList} footer={<>
    {primary('Register', () => step('email'))}
    <TextButton label="Not right now" action={() => step('data')} />
  </>}>
    <Text style={help}>You’re the first person on {team.number} to use Lovat. If you’re not in charge of scouting or strategy on your team, you should get somebody else to do this. This only needs to be done once.</Text>
  </Setup>;
  if (phase === 'email') return <Setup title="Your team’s email" back={() => step('register')} error={error}
    footer={primary('Send code', () => void attempt(async () => {
      const email = input.trim();
      await request(api + 'onboarding/team', { method: 'POST', body: { number: team.number, email } });
      setCurrent({ ...current, role: 'SCOUTING_LEAD', team: { team } });
      step('verify-email', email);
    }), !validEmail(input))}>
    <SetupInput label="Team email" value={input} change={setInput} keyboardType="email-address" />
    <Text style={help}>Use a public contact email that you might share with other teams.</Text>
  </Setup>;
  if (phase === 'verify-email') return <Setup title="Check your team’s inbox" error={!editEmail ? error : undefined} footer={<>
    {primary('I’ve verified the email', () => void attempt(() => refreshTeam(team, !!selected, 'PENDING_EMAIL_VERIFICATION')))}
    <TextButton label={resent ? 'Email resent' : 'Resend'} disabled={busy} action={() => void attempt(async () => {
      await request(api + 'onboarding/resendverificationemail', { method: 'POST' });
      setResent(true);
    })} />
  </>}>
    <Text style={help}>An email with a verification link has been sent to {state?.email ?? 'your team'}.</Text>
    <TextButton label="Change address" action={() => { setNewEmail(state?.email ?? ''); setEditEmail(true); }} />
    <Dialog title="Change team email" open={editEmail} close={() => { if (!busy) setEditEmail(false); }}>
      <Field label="Email" keyboardType="email-address" value={newEmail} onChangeText={setNewEmail} autoCapitalize="none" />
      <Message error={error} />
      {primary('Submit', () => void attempt(async () => {
        await request(api + 'settings/teamemail', { method: 'PUT', body: { email: newEmail.trim() } });
        setEditEmail(false); step('verify-email', newEmail.trim());
      }), !validEmail(newEmail))}
    </Dialog>
  </Setup>;
  if (phase === 'website') return <Setup title="Enter your team’s website" error={error}
    footer={primary('Next', () => void attempt(async () => {
      await request(api + 'onboarding/teamwebsite', { method: 'POST', body: { website: input.trim() } });
      await refreshTeam(team, !!selected);
    }), !input.trim())}>
    <SetupInput label="Website" value={input} change={setInput} keyboardType="url" />
    <Text style={help}>We’ll use this to verify your team.</Text>
  </Setup>;
  if (phase === 'verify-team') return <Setup title="Awaiting verification" error={error} centered
    art={<Image source={require('../../assets/awaiting-verification.png')} style={{ width: '100%', height: 170 }} contentFit="contain" />}
    footer={<>{primary('Check verification', () => void attempt(() => refreshTeam(team, !!selected, 'PENDING_TEAM_VERIFICATION')))}
      <TextButton label="Back to sign in" action={signOut} disabled={busy} /></>}>
    <Text style={help}>Please wait while we verify your team. We’ll send updates to {state?.email ?? 'your team email'}.</Text>
  </Setup>;
  if (phase === 'pending') return <Setup title="Another user is registering" error={error} footer={primary('Back', teamList)}>
    <Text style={help}>Another user is currently registering this team. Please wait for them to finish.</Text>
  </Setup>;
  return <Setup title="Enter your team code" back={teamList} error={!lostCode ? error : undefined} footer={<>
    {primary('Submit', () => void attempt(async () => {
      try {
        await request(api + 'onboarding/teamcode', { method: 'POST', body: { team: team.number, code: input.trim() } });
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 404) throw new Error('Invalid code.');
        throw cause;
      }
      setCurrent(await request<Profile>(api + 'profile'));
      await refreshTeam(team, true);
    }), !input.trim())}
    <TextButton label="I don’t have a team code" disabled={busy} action={() => { setSentTo(undefined); setError(undefined); setLostCode(true); }} />
  </>}>
    <SetupInput label="Team code" value={input} uppercase change={value => setInput(value.toUpperCase())} />
    <Text style={help}>{team.number} already uses Lovat and has a code used to invite members. Try asking around.</Text>
    <Dialog open={lostCode} title={sentTo ? 'Code sent' : 'Request a team code'} close={() => { if (!busy) setLostCode(false); }}>
      {sentTo ? <>
        <Text style={styles.text}>We sent a code to {sentTo}.</Text>
        <Button label="Done" onPress={() => setLostCode(false)} />
      </> : <>
        <Text style={styles.text}>Send the code to the email address registered for team {team.number}.</Text>
        <Message error={error} />
        {primary('Send code', () => void attempt(async () => {
          const result = await request<{ email: string }>(api + 'emailTeamCode?teamNumber=' + team.number, { method: 'POST' });
          setSentTo(result.email);
        }))}
      </>}
    </Dialog>
  </Setup>;
}
