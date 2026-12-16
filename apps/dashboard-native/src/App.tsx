import { createContext, useContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Keyboard, Platform, StatusBar, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MagnoliaProvider } from '@highlanderrobotics/magnolia-react-native/v2';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { Button, DialogBackground, Message, TabBar, ToastContext, ToastNotice, styles, tabs, type Tab } from './components/ui';
import { DashboardContext, type Route } from './lib/navigation';
import { mountedScenes, rememberRootTab, routeKey } from './lib/route-scenes';
import { showWideNavigation, wideRailWidth } from './lib/wide-navigation';
import { DashboardRail } from './components/DashboardRail';
import { ScreenRecovery } from './components/ScreenRecovery';
import { accessToken, observeSessionExpiry, signIn, signOut as clearAuth } from './lib/auth';
import { ApiError, request, type Event, type Profile } from './lib/api';
import { useLoad } from './lib/load';
import { Onboarding, Welcome } from './features/Onboarding';
import { Home } from './features/Home';
import { Settings } from './features/Settings';
import { Events } from './features/competition/EventPicker';
import { Favorites } from './features/competition/FavoriteTeams';
import { readDashboardPreferences, readTournamentRankings, readTournamentTeams, type DashboardPreferences } from './features/home-data';
import { Alliances } from './features/competition/Alliances';
import { AnalysisDetail } from './features/competition/AnalysisDetail';
import { MatchPage } from './features/competition/MatchPage';
import { Rankings } from './features/competition/Rankings';
import { Schedule } from './features/competition/Schedule';
import { TeamPage } from './features/competition/TeamLookup';
import { ScoutReportDetail as Report } from './features/ScoutReportDetail';
import { ReportScanner } from './features/ReportScanner';
import { ExportData } from './features/ExportData';
import { ShiftEditor, Shifts } from './features/Shifts';
import { ScouterProfile } from './features/ScouterReports';
import { Scouters, Scouting } from './features/Scouting';
import { FormSettings } from './features/FormSettings';
import { FormResponseDetail } from './features/FormResponses';
import { CreateForm, FormPage, Forms } from './features/Forms';
import { ApiKeys } from './features/ApiKeys';
import { Member, Members, Promote } from './features/Members';
import { DataSources, TeamSource, TournamentSource } from './features/SourceSettings';
import { Contact, ManageTeam, ProfilePage } from './features/AccountSettings';
import { Picklist, PicklistEditor, Picklists } from './features/Picklists';
import { PicklistTeam } from './features/PicklistTeam';
import { Whiteboard } from './features/Whiteboard';
import { MatchPlans, MatchStrategy, PredictedRankings, Predictor, Strategy } from './features/Strategy';
import { useScheduleRefresh } from './features/useScheduleRefresh';
import { createPredictionRequests } from './features/prediction-requests';
import { nextTrackerMatch } from './features/match-tracker-state';
import { reconcileMatchTracker } from './features/match-tracker-native';
import { useMatchTracker } from './features/useMatchTracker';
import { apiOrigin } from './lib/api-origin';
import { afterLaunchPaint, launchLogoOffset, splashWordmark } from './lib/startup-layout';
import { browserMode, browserSeed } from './lib/browser-preview';

if (Platform.OS !== 'web') {
  void SplashScreen.preventAutoHideAsync().catch(() => {});
  SplashScreen.setOptions({ fade: false });
}
let didHideSplash = false;
function hideNativeSplash() {
  if (didHideSplash || Platform.OS === 'web') return;
  didHideSplash = true;
  void SplashScreen.hideAsync().catch(() => { didHideSplash = false; });
}

const ColdLaunchContext = createContext(false);
const splashSource = require('../assets/splash.png');
const noop = () => {};

const defaults: DashboardPreferences = { event: null, favorites: [] };
const home: Route = { name: 'root', tab: 'Home' };
type SceneMove = { from: Route; mode: 'push' | 'pop' | 'tab'; axis: 'x' | 'y'; direction: 1 | -1 };
const settingsMotion = (from: Route, to: Route) =>
  (from.name === 'root' && to.name === 'settings') || (from.name === 'settings' && to.name === 'root');

function Gate({ children, ready }: { children?: ReactNode; ready?: () => void }) {
  const cold = useContext(ColdLaunchContext);
  const { x, y } = launchLogoOffset(useSafeAreaInsets());
  if (children) return <View style={[styles.fill, { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 26, gap: 12 }]}
    onLayout={ready}>
    <Image source={splashSource} style={{ ...splashWordmark, maxWidth: '100%' }} contentFit="contain" accessibilityLabel="Lovat" />
    {children}
  </View>;
  if (cold) return <View style={styles.fill} />;
  return <View style={[styles.fill, { alignItems: 'center', justifyContent: 'center' }]} testID="dashboard-loading-splash">
    {/* Native launch centers in the full window. Undo the safe-area shift only
        for the logo so the UIKit/Android-to-React handoff stays in one place. */}
    <Image source={splashSource} accessibilityLabel="Lovat"
      style={{ ...splashWordmark, maxWidth: '100%',
        transform: [{ translateY: y }, { translateX: x }] }} contentFit="contain" />
  </View>;
}

export default function App() {
  const fontFamily = Platform.OS === 'ios' ? 'System' : Platform.OS === 'android' ? 'sans-serif' : 'system-ui';
  const [starting, setStarting] = useState(browserMode === 'native' || browserMode === 'authenticated');
  const ready = useCallback(() => setStarting(false), []);
  const artDrawn = useRef(false);
  const graceElapsed = useRef(false);
  const artDisplayed = useCallback(() => {
    artDrawn.current = true;
    if (graceElapsed.current) hideNativeSplash();
  }, []);
  useEffect(() => {
    if (!starting) return afterLaunchPaint(hideNativeSplash, requestAnimationFrame, cancelAnimationFrame);
    if (Platform.OS === 'web') return;
    // If the network is slow, reveal the single full-window React cover only
    // after that exact wordmark has drawn. It stays mounted throughout boot.
    const timer = setTimeout(() => {
      graceElapsed.current = true;
      if (artDrawn.current) hideNativeSplash();
    }, 8000);
    return () => clearTimeout(timer);
  }, [starting]);
  return <MagnoliaProvider mode="dark" fontFamily={fontFamily}><SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <ColdLaunchContext.Provider value={starting}>
      <SafeAreaView style={styles.fill} edges={['top', 'bottom', 'left', 'right']}
        pointerEvents={starting ? 'none' : 'auto'} accessibilityElementsHidden={starting}
        importantForAccessibility={starting ? 'no-hide-descendants' : 'auto'} aria-hidden={starting}>
        <StatusBar barStyle="light-content" />
        <DialogBackground><ScreenRecovery label="Dashboard" onFailureLayout={ready}>
          {browserMode === 'native' || browserMode === 'authenticated' ? <Session reveal={ready} /> : <BrowserPreview />}
        </ScreenRecovery></DialogBackground>
      </SafeAreaView>
      {starting && <View style={[StyleSheet.absoluteFill, { backgroundColor: '#1f1f1f', alignItems: 'center', justifyContent: 'center' }]}
        testID="dashboard-cold-launch">
        <Image source={splashSource} testID="dashboard-cold-wordmark" accessibilityLabel="Lovat" onDisplay={artDisplayed} onError={artDisplayed}
          style={{ ...splashWordmark, maxWidth: '100%' }} contentFit="contain" />
      </View>}
    </ColdLaunchContext.Provider>
  </SafeAreaProvider></MagnoliaProvider>;
}

function BrowserPreview() {
  const [show, setShow] = useState(true);
  const seed = browserSeed;
  if (!seed) return <Gate><Message empty="Browser sign-in is not available on this branch." /></Gate>;
  if (!show) return <Gate><Button label="Open browser preview" onPress={() => setShow(true)} /></Gate>;
  return <View style={styles.fill}>
    {/* "status" is an ARIA role, not a React Native Android accessibilityRole. */}
    <Text role={Platform.OS === 'web' ? 'status' : undefined} accessibilityLiveRegion="polite"
      style={[styles.caption, { textAlign: 'center', padding: 5 }]}>
      Browser preview · sample data only
    </Text>
    <Dashboard profile={seed.profile} updateProfile={() => {}} signOut={() => setShow(false)} previewEvent={seed.event} />
  </View>;
}

function Session({ reveal }: { reveal: () => void }) {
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
    if (authenticated === false) void reconcileMatchTracker(null, 'stop').catch(() => {});
  }, [authenticated]);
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
    return onboarded ? <Dashboard key={profile.id} profile={profile} updateProfile={setProfile} signOut={signOut} reveal={reveal} />
      : <Onboarding key={profile.id} profile={profile} ready={ready} signOut={signOut} loadingView={<Gate />} reveal={reveal} />;
  }
  if (error && authenticated !== false) return <Gate ready={reveal}>
    <Message error={error} retry={() => void verify()} />
    <Button secondary label="Sign Out" onPress={signOut} />
  </Gate>;
  if (authenticated === undefined || authenticated === true) return <Gate />;
  return <View style={styles.fill} onLayout={reveal}><Welcome login={create => void login(create)} busy={busy} error={error} /></View>;
}

function Dashboard({ profile, signOut, updateProfile, previewEvent, reveal = noop }: {
  profile: Profile; signOut: () => void; updateProfile: (profile: Profile) => void; previewEvent?: Event; reveal?: () => void;
}) {
  const storage = 'lovat.dashboard.preferences:' + (profile.id ?? profile.email);
  const preferences = useLoad(storage, async () => {
    if (previewEvent) return { ...defaults, event: previewEvent };
    return readDashboardPreferences(await AsyncStorage.getItem(storage));
  });
  const [override, setOverride] = useState<DashboardPreferences>();
  const routeStack = useRef<Route[]>([home]);
  const [routes, setRoutes] = useState<Route[]>(routeStack.current);
  const [visitedTabs, setVisitedTabs] = useState<readonly Tab[]>(['Home']);
  const [move, setMove] = useState<SceneMove>();
  const [reduceMotion, setReduceMotion] = useState(false);
  const { width, height } = useWindowDimensions();
  const [toast, setToast] = useState<{ message: string; error: boolean; key: number }>();
  const toastSequence = useRef(0);
  const transition = useRef(new Animated.Value(1)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const prefs = override ?? preferences.data ?? defaults;
  const event = prefs.event;
  const navigation = routes[routes.length - 1];
  const activeTab = routes[0].name === 'root' ? routes[0].tab : 'Home';
  const key = event?.key ?? null;
  const rosterState = useLoad(key, async signal => readTournamentTeams(await request<unknown>('/v1/manager/tournament/' + key + '/teams', { signal })));
  const rankingsState = useLoad(key, async signal => readTournamentRankings(await request<unknown>('/v1/manager/tournament/' + key + '/rankedTeams', { signal })));
  const scheduleState = useScheduleRefresh(key, profile);
  const teamNumber = profile.team?.team.number;
  const [sourceRevision, setSourceRevision] = useState(0);
  const [formsRevision, setFormsRevision] = useState(0);
  const invalidateForms = useCallback(() => setFormsRevision(revision => revision + 1), []);
  const predictionScope = JSON.stringify([apiOrigin, profile.id, profile.role, teamNumber, key, sourceRevision]);
  const predictionRequests = useMemo(() => createPredictionRequests(predictionScope), [predictionScope]);
  useEffect(() => () => predictionRequests.clear(), [predictionRequests]);
  const invalidatePredictions = useCallback(() => {
    predictionRequests.clear();
    setSourceRevision(revision => revision + 1);
  }, [predictionRequests]);
  const target = useMemo(() => preferences.loading ? undefined : !scheduleState.denied && event && teamNumber != null ? {
    scope: JSON.stringify([apiOrigin, profile.id, event.key, teamNumber]),
    content: scheduleState.data && !scheduleState.unconfirmed ? nextTrackerMatch(event, scheduleState.data, teamNumber) : undefined,
  } : null, [preferences.loading, event, profile.id, teamNumber, scheduleState.data, scheduleState.unconfirmed, scheduleState.denied]);
  const matchTracker = useMatchTracker(target, scheduleState.reload, notice);
  const standings = useMemo(() => [...(rankingsState.data ?? [])].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity)), [rankingsState.data]);
  const roster = useMemo(() => {
    const index = new Map((rosterState.data ?? []).map(team => [team.number, team]));
    for (const row of standings) {
      const known = index.get(row.number);
      index.set(row.number, { ...known, ...row, name: row.name || known?.name || '', avatar: row.avatar ?? known?.avatar });
    }
    return index;
  }, [rosterState.data, standings]);

  useEffect(() => () => { if (toastTimeout.current) clearTimeout(toastTimeout.current); }, []);
  function notice(message: string, error = false) {
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    toastOpacity.stopAnimation();
    const key = ++toastSequence.current;
    setToast({ message, error, key });
    toastOpacity.setValue(1);
    toastTimeout.current = setTimeout(() => {
      Animated.timing(toastOpacity, { toValue: 0, duration: reduceMotion ? 0 : 180, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setToast(current => current?.key === key ? undefined : current);
      });
    }, error ? 3500 : 1500);
  }
  function persist(next: DashboardPreferences) {
    setOverride(next);
    if (previewEvent) return;
    void AsyncStorage.setItem(storage, JSON.stringify(next)).catch(() => notice('Could not save your preferences.', true));
  }
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; listener.remove(); };
  }, []);
  useLayoutEffect(() => {
    if (!move) return;
    transition.setValue(0);
    const animation = Animated.timing(transition, {
      toValue: 1, duration: move.mode === 'tab' ? 170 : 205, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setMove(current => current === move ? undefined : current);
    });
    return () => animation.stop();
  }, [move, transition]);

  const changeRoutes = useCallback((next: Route[], mode: SceneMove['mode'], direction: SceneMove['direction']) => {
    const from = routeStack.current[routeStack.current.length - 1];
    const to = next[next.length - 1];
    Keyboard.dismiss();
    routeStack.current = next;
    setVisitedTabs(previous => rememberRootTab(previous, next[0]));
    setMove(reduceMotion ? undefined : { from, mode, axis: mode !== 'tab' && settingsMotion(from, to) ? 'y' : 'x', direction });
    setRoutes(next);
  }, [reduceMotion]);
  function go(next: Route, options?: { replace?: boolean }) {
    const current = routeStack.current;
    if (routeKey(next) === routeKey(current[current.length - 1])) return;
    const existing = current.findIndex(item => routeKey(item) === routeKey(next));
    if (existing >= 0) changeRoutes(current.slice(0, existing + 1), 'pop', -1);
    else changeRoutes(options?.replace && current.length > 1 ? [...current.slice(0, -1), next] : [...current, next], 'push', 1);
  }
  const back = useCallback(() => {
    const current = routeStack.current;
    if (current.length > 1) changeRoutes(current.slice(0, -1), 'pop', -1);
  }, [changeRoutes]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (routeStack.current.length === 1) return false;
      back();
      return true;
    });
    return () => listener.remove();
  }, [back]);
  function selectTab(tab: Tab) {
    const current = routeStack.current[0];
    const selected = current.name === 'root' ? current.tab : 'Home';
    if (selected === tab) { back(); return; }
    changeRoutes([{ name: 'root', tab }], 'tab', tabs.indexOf(tab) > tabs.indexOf(selected) ? 1 : -1);
  }
  function pickEvent(next: Event) {
    persist({ ...prefs, event: next });
    back();
  }

  if (preferences.loading) return <Gate />;
  const wide = showWideNavigation(width, navigation);
  const docked = !wide && (navigation.name === 'root' || navigation.name === 'settings');
  function openFromRail(tab: Tab, route: Route) {
    if (routeKey(navigation) === routeKey(route) && activeTab === tab) return;
    const root: Route = { name: 'root', tab };
    changeRoutes(route.name === 'root' ? [root] : [root, route], 'tab', tabs.indexOf(tab) < tabs.indexOf(activeTab) ? -1 : 1);
  }
  const scenes = mountedScenes(visitedTabs, routes, move?.from);
  const activeKey = routeKey(navigation);
  const departingKey = move && routeKey(move.from);
  return <ToastContext.Provider value={toast ? { ...toast, opacity: toastOpacity, dismiss: () => {
    if (toastSequence.current !== toast.key) return;
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    setToast(undefined);
  } } : undefined}><DashboardContext.Provider value={{
    profile, updateProfile, event, roster, standings, rosterState, rankingsState, scheduleState, matches: scheduleState.data ?? [],
    favorites: prefs.favorites, formsRevision, invalidateForms, notice, pickEvent, signOut, go, back, matchTracker, predictionRequests, invalidatePredictions,
    toggleFavorite: number => persist({ ...prefs, favorites: prefs.favorites.includes(number) ? prefs.favorites.filter(item => item !== number) : [...prefs.favorites, number] }),
  }}>
    <View style={[styles.fill, { overflow: 'hidden', flexDirection: 'row' }]} onLayout={reveal}>
      {wide && <DashboardRail activeTab={activeTab} route={navigation} profile={profile} open={openFromRail}
        openAccount={() => go({ name: 'settings' })} />}
      <View style={[styles.fill, { minWidth: 0, overflow: 'hidden' }]}>
        <View style={[styles.fill, { overflow: 'hidden' }]}>
          {[...scenes].map(([key, route]) => {
            const active = key === activeKey;
            const departing = key === departingKey;
            let transforms;
            if (move && (active || departing)) {
              const distance = (move.axis === 'x' ? width - (wide ? wideRailWidth : 0) : height) * move.direction;
              const offset = departing
                ? [0, -distance * (move.mode === 'push' ? 0.25 : 1)]
                : [distance * (move.mode === 'pop' ? 0.25 : 1), 0];
              const travel = transition.interpolate({ inputRange: [0, 1], outputRange: offset });
              transforms = { transform: move.axis === 'x' ? [{ translateX: travel }] : [{ translateY: travel }] };
            }
            const raised = move?.mode === 'pop' ? departing : active;
            return <Animated.View key={key} testID={route.name === 'root' ? 'dashboard-tab-scene-' + route.tab : undefined}
              pointerEvents={active ? 'auto' : 'none'} accessibilityElementsHidden={!active} aria-hidden={!active}
              importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
              style={[styles.fill, StyleSheet.absoluteFill, { zIndex: raised ? 1 : 0 },
                !active && !departing && (Platform.OS === 'web' ? ({ visibility: 'hidden' } as unknown as ViewStyle) : { opacity: 0 }), transforms]}>
              <ScreenRecovery label={route.name === 'root' ? route.tab : 'this screen'}>
                <Screen route={route} current={active} />
              </ScreenRecovery>
            </Animated.View>;
          })}
        </View>
        {scheduleState.stale && <View style={[styles.card, { marginHorizontal: 8, marginVertical: 4, gap: 3 }]}>
          <Text accessibilityLiveRegion="polite" style={styles.caption}>Couldn’t refresh. Showing the last loaded schedule.</Text>
          <Button secondary label="Retry schedule" disabled={scheduleState.loading} onPress={scheduleState.reload} />
        </View>}
        {docked && <TabBar selected={activeTab} onSelect={selectTab} />}
        <ToastNotice bottom={docked ? 72 : 12} />
      </View>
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
    case 'data-source': return <DataSources current={current} />;
    case 'team-source': return <TeamSource current={current} />;
    case 'tournament-source': return <TournamentSource current={current} />;
    case 'events': return <Events />;
    case 'profile': return <ProfilePage />;
    case 'favorites': return <Favorites />;
    case 'schedule': return <Schedule team={route.team} />;
    case 'rankings': return <Rankings />;
    case 'alliances': return <Alliances />;
    case 'match': return <MatchPage matchKey={route.key} />;
    case 'report': return <Report id={route.id} team={route.team} attribution={route.attribution} matchLabel={route.matchLabel} />;
    case 'team': return <TeamPage number={route.number} />;
    case 'metric': case 'breakdown': return <AnalysisDetail number={route.number} path={route.path} kind={route.name} groupLabel={route.groupLabel} siblings={route.siblings} />;
    case 'report-scanner': return <ReportScanner current={current} />;
    case 'export-data': return <ExportData />;
    case 'shifts': return <Shifts current={current} />;
    case 'shift-edit': return <ShiftEditor id={route.id} />;
    case 'scouters': return <Scouters archived={route.archived} current={current} />;
    case 'scouter-profile': return <ScouterProfile id={route.id} archiveOrigin={route.archived} current={current} />;
    case 'create-form': return <CreateForm current={current} />;
    case 'form-settings': return <FormSettings id={route.id} current={current} />;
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
