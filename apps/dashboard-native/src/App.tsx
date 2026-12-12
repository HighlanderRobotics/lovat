import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, StatusBar, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { Button, Message, TabBar, ToastContext, ToastNotice, styles, tabs, type Tab } from './components/ui';
import { DashboardContext, type Route } from './lib/navigation';
import { accessToken, observeSessionExpiry, signIn, signOut as clearAuth } from './lib/auth';
import { ApiError, request, schedule, type Event, type Profile, type Ranking, type Team } from './lib/api';
import { useLoad } from './lib/load';
import { Onboarding, Welcome } from './features/Onboarding';
import { Events, Favorites, Home, Settings } from './features/Home';
import { Alliances, AnalysisDetail, MatchPage, Rankings, Report, Schedule, TeamPage } from './features/Competition';
import { ReportScanner } from './features/ReportScanner';
import { ExportData } from './features/ExportData';
import { ShiftEditor, Shifts } from './features/Shifts';
import { ScouterProfile } from './features/ScouterReports';
import { Scouters, Scouting } from './features/Scouting';
import { FormSettings } from './features/FormSettings';
import { FormResponseDetail } from './features/FormResponses';
import { CreateForm, FormPage, Forms } from './features/Forms';
import { ApiKeys } from './features/ApiKeys';
import { DataSources, Member, Members, Promote, TeamSource, TournamentSource } from './features/Settings';
import { Contact, ManageTeam, ProfilePage } from './features/AccountSettings';
import { Picklist, PicklistEditor, Picklists } from './features/Picklists';
import { PicklistTeam } from './features/PicklistTeam';
import { Whiteboard } from './features/Whiteboard';
import { MatchPlans, MatchStrategy, PredictedRankings, Predictor, Strategy } from './features/Strategy';

void SplashScreen.preventAutoHideAsync().catch(() => {});

type Preferences = { event: Event | null; favorites: number[] };
const defaults: Preferences = { event: null, favorites: [] };
const home: Route = { name: 'root', tab: 'Home' };

function Brand() {
  return <Image source={require('../assets/splash.png')} style={{ width: '64%', height: 138 }} contentFit="contain" accessibilityLabel="Lovat" />;
}

function Gate({ children }: { children?: ReactNode }) {
  return <View style={[styles.fill, { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 26, gap: 12 }]}>
    <Brand />
    {children}
  </View>;
}

export default function App() {
  return <SafeAreaProvider>
    <SafeAreaView style={styles.fill} onLayout={() => { void SplashScreen.hideAsync(); }} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="light-content" />
      <Session />
    </SafeAreaView>
  </SafeAreaProvider>;
}

function Session() {
  const [authenticated, setAuthenticated] = useState<boolean>();
  const [profile, setProfile] = useState<Profile>();
  const [onboarded, setOnboarded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const verify = useCallback(async () => {
    setBusy(true);
    setError(undefined);
    try {
      const token = await accessToken();
      if (!token) { setProfile(undefined); setAuthenticated(false); return; }
      setAuthenticated(true);
      const user = await request<Profile | null>('/v1/manager/profile');
      if (!user) throw new Error('Could not load your Dashboard profile.');
      setProfile(user);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { setProfile(undefined); setAuthenticated(false); }
      else { setError((cause as Error).message); }
    } finally { setBusy(false); }
  }, []);
  useEffect(() => { void verify(); }, [verify]);
  useEffect(() => {
    if (!authenticated) return;
    return observeSessionExpiry(() => {
      setOnboarded(false);
      setProfile(undefined);
      setAuthenticated(false);
    });
  }, [authenticated]);

  async function login(create: boolean) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      if (await signIn(create)) await verify();
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  const ready = useCallback((user: Profile) => { setProfile(user); setOnboarded(true); }, []);
  function signOut() {
    setOnboarded(false);
    setProfile(undefined);
    setAuthenticated(false);
    setBusy(true);
    void clearAuth().catch(() => setError('Could not clear the saved sign-in.')).finally(() => setBusy(false));
  }
  if (profile && authenticated) {
    return onboarded ? <Dashboard key={profile.id} profile={profile} updateProfile={setProfile} signOut={signOut} />
      : <Onboarding key={profile.id} profile={profile} ready={ready} signOut={signOut} />;
  }
  if (error && authenticated !== false) return <Gate>
    <Message error={error} retry={() => void verify()} />
    <Button secondary label="Sign Out" onPress={signOut} />
  </Gate>;
  if (authenticated === undefined || authenticated === true) return <Gate />;
  return <Welcome login={create => void login(create)} busy={busy} error={error} />;
}

function Dashboard({ profile, signOut, updateProfile }: { profile: Profile; signOut: () => void; updateProfile: (profile: Profile) => void }) {
  const storage = 'lovat.dashboard.preferences:' + (profile.id ?? profile.email);
  const preferences = useLoad(storage, async () => {
    const raw = await AsyncStorage.getItem(storage);
    return raw ? JSON.parse(raw) as Preferences : defaults;
  });
  const [override, setOverride] = useState<Preferences>();
  const [routeStack, setRoutes] = useState<Route[]>([home]);
  const [toast, setToast] = useState<{ message: string; error: boolean }>();
  const transition = useRef(new Animated.Value(0)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const prefs = override ?? preferences.data ?? defaults;
  const event = prefs.event;
  const navigation = routeStack[routeStack.length - 1];
  const activeTab = routeStack[0].name === 'root' ? routeStack[0].tab : 'Home';
  const key = event?.key ?? null;
  const rosterState = useLoad(key, signal => request<Team[]>('/v1/manager/tournament/' + key + '/teams', { signal }));
  const rankingsState = useLoad(key, signal => request<Ranking[]>('/v1/manager/tournament/' + key + '/rankedTeams', { signal }));
  const scheduleState = useLoad(key, signal => schedule(key!, signal));
  const standings = [...(rankingsState.data ?? [])].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  const roster = new Map((rosterState.data ?? []).map(team => [team.number, team]));
  for (const row of standings) {
    const known = roster.get(row.number);
    roster.set(row.number, { ...known, ...row, name: row.name || known?.name || '', avatar: row.avatar ?? known?.avatar });
  }

  useEffect(() => () => { if (toastTimeout.current) clearTimeout(toastTimeout.current); }, []);
  function notice(message: string, error = false) {
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    setToast({ message, error });
    toastOpacity.setValue(1);
    toastTimeout.current = setTimeout(() => {
      Animated.timing(toastOpacity, { toValue: 0, duration: 180, useNativeDriver: true }).start(({ finished }) => { if (finished) setToast(undefined); });
    }, error ? 3500 : 1500);
  }
  function persist(next: Preferences) {
    setOverride(next);
    void AsyncStorage.setItem(storage, JSON.stringify(next)).catch(() => notice('Could not save your preferences.', true));
  }
  const animate = useCallback((from: number) => {
    transition.stopAnimation();
    transition.setValue(from);
    Animated.timing(transition, { toValue: 0, duration: 175, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [transition]);
  function go(next: Route, options?: { replace?: boolean }) {
    if (JSON.stringify(next) === JSON.stringify(navigation)) return;
    const existing = routeStack.findIndex(item => JSON.stringify(item) === JSON.stringify(next));
    animate(existing >= 0 ? -38 : 42);
    setRoutes(existing >= 0 ? routeStack.slice(0, existing + 1) : options?.replace ? [...routeStack.slice(0, -1), next] : [...routeStack, next]);
  }
  const back = useCallback(() => {
    animate(-38);
    setRoutes(routes => routes.length > 1 ? routes.slice(0, -1) : routes);
  }, [animate]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (routeStack.length === 1) return false;
      back();
      return true;
    });
    return () => listener.remove();
  }, [back, routeStack.length]);
  function selectTab(tab: Tab) {
    if (activeTab === tab) { if (navigation.name !== 'root') back(); return; }
    animate(tabs.indexOf(tab) > tabs.indexOf(activeTab) ? 37 : -37);
    setRoutes([{ name: 'root', tab }]);
  }
  function pickEvent(next: Event) {
    persist({ ...prefs, event: next });
    back();
  }

  if (preferences.loading) return <Gate />;
  const settingsMotion = navigation.name === 'settings';
  const docked = navigation.name === 'root' || settingsMotion;
  return <ToastContext.Provider value={toast ? { ...toast, opacity: toastOpacity } : undefined}><DashboardContext.Provider value={{
    profile, updateProfile, event, roster, standings, rosterState, rankingsState, scheduleState, matches: scheduleState.data ?? [],
    favorites: prefs.favorites, notice, pickEvent, signOut, go, back,
    toggleFavorite: number => persist({ ...prefs, favorites: prefs.favorites.includes(number) ? prefs.favorites.filter(item => item !== number) : [...prefs.favorites, number] }),
  }}>
    <View style={[styles.fill, { overflow: 'hidden' }]}>
      <Animated.View style={[styles.fill, { transform: settingsMotion ? [{ translateY: transition }] : [{ translateX: transition }] }]}>
        {tabs.map(tab => <View key={tab} style={navigation.name === 'root' && activeTab === tab ? styles.fill : { display: 'none' }}>
          <Screen route={{ name: 'root', tab }} current={navigation.name === 'root' && activeTab === tab} />
        </View>)}
        {routeStack.slice(1).map((route, index) => <View key={JSON.stringify(route)} style={index === routeStack.length - 2 ? styles.fill : { display: 'none' }}>
          <Screen route={route} current={index === routeStack.length - 2} />
        </View>)}
      </Animated.View>
      {docked && <TabBar selected={activeTab} onSelect={selectTab} />}
      <ToastNotice bottom={docked ? 67 : 12} />
    </View>
  </DashboardContext.Provider></ToastContext.Provider>;
}

function Screen({ route, current }: { route: Route; current: boolean }) {
  switch (route.name) {
    case 'root':
      switch (route.tab) {
        case 'Home': return <Home />;
        case 'Scouting': return <Scouting current={current} />;
        case 'Forms': return <Forms current={current} />;
        case 'Picklists': return <Picklists current={current} />;
        case 'Strategy': return <Strategy />;
      }
    case 'settings': return <Settings current={current} />;
    case 'manage-team': return <ManageTeam current={current} />;
    case 'contact': return <Contact />;
    case 'api-keys': return <ApiKeys />;
    case 'members': return <Members current={current} />;
    case 'member': return <Member id={route.id} />;
    case 'promote': return <Promote />;
    case 'data-source': return <DataSources />;
    case 'team-source': return <TeamSource />;
    case 'tournament-source': return <TournamentSource />;
    case 'events': return <Events />;
    case 'profile': return <ProfilePage />;
    case 'favorites': return <Favorites />;
    case 'schedule': return <Schedule team={route.team} />;
    case 'rankings': return <Rankings />;
    case 'alliances': return <Alliances />;
    case 'match': return <MatchPage matchKey={route.key} />;
    case 'report': return <Report id={route.id} team={route.team} attribution={route.attribution} />;
    case 'team': return <TeamPage number={route.number} />;
    case 'metric': case 'breakdown': return <AnalysisDetail number={route.number} path={route.path} kind={route.name} groupLabel={route.groupLabel} siblings={route.siblings} />;
    case 'report-scanner': return <ReportScanner />;
    case 'export-data': return <ExportData />;
    case 'shifts': return <Shifts current={current} />;
    case 'shift-edit': return <ShiftEditor id={route.id} />;
    case 'scouters': return <Scouters archived={route.archived} current={current} />;
    case 'scouter-profile': return <ScouterProfile id={route.id} archiveOrigin={route.archived} current={current} />;
    case 'create-form': return <CreateForm />;
    case 'form-settings': return <FormSettings id={route.id} />;
    case 'form-response': return <FormResponseDetail formId={route.form} responseId={route.response} />;
    case 'form': return route.id ? <FormPage id={route.id} current={current} /> : null;
    case 'picklist': return <Picklist id={route.id} kind={route.kind} current={current} />;
    case 'picklist-edit': return <PicklistEditor draft={route.draft} />;
    case 'picklist-team': return <PicklistTeam title={route.title} number={route.number} score={route.score} />;
    case 'strategy-plan': return <MatchPlans />;
    case 'predictor': return <Predictor allianceOnly={false} />;
    case 'alliance-viewer': return <Predictor allianceOnly />;
    case 'predicted-rankings': return <PredictedRankings />;
    case 'quick-board': return <Whiteboard current={current} />;
    case 'match-strategy': return <MatchStrategy matchKey={route.key} current={current} />;
    case 'match-board': return <Whiteboard matchKey={route.key} initialPhase={route.phase} current={current} />;
  }
}
