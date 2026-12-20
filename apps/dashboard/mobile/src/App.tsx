import { tabs, type Tab } from './lib/navigation/dashboard-tabs';
import * as accounts from './lib/api/accounts';
import * as competition from './lib/api/competition';
import { createContext, useContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Keyboard, Platform, StatusBar, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MagnoliaProvider } from '@highlanderrobotics/magnolia-react-native/v2';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { Button, DialogBackground, Message, TabBar, ToastContext, ToastNotice, colors, dashboardTabBarHeight, styles } from './components/ui';
import { DashboardPage } from './pages/DashboardPage';
import { DashboardContext, type Route } from './lib/navigation/navigation';
import { mountedScenes, rememberRootTab, routeKey } from './lib/navigation/route-scenes';
import { showWideNavigation, wideRailWidth } from './lib/navigation/wide-navigation';
import { NativeSceneStack, usesNativeStack } from './lib/navigation/NativeSceneStack';
import type { NativeSceneHandle } from './lib/navigation/native-scene-types';
import { SlidingTabContent } from './components/navigation/SlidingTabContent';
import { MotionPreference, useReduceMotion, useSystemReduceMotion } from './lib/navigation/motion';
import { DashboardRail } from './components/DashboardRail';
import { ScreenRecovery } from './components/ScreenRecovery';
import { accessToken, observeSessionExpiry, signIn, signOut as clearAuth } from './lib/auth/auth';
import { ApiError, type Event, type Profile } from './lib/api';
import { useLoad } from './lib/data/load';
import { Onboarding } from './pages/onboarding/Onboarding';
import { Welcome } from './pages/onboarding/Welcome';
import { readDashboardPreferences, type DashboardPreferences } from './features/home/home-data';
import { useScheduleRefresh } from './features/competition/useScheduleRefresh';
import { createPredictionRequests } from './features/strategy/prediction-requests';
import { nextTrackerMatch } from './features/match-tracker/match-tracker-state';
import { reconcileMatchTracker } from './features/match-tracker/match-tracker-native';
import { useMatchTracker } from './features/match-tracker/useMatchTracker';
import { apiOrigin } from './lib/api-origin';
import { afterLaunchPaint, launchLogoOffset, splashWordmark } from './lib/navigation/startup-layout';
import { browserMode, browserSeed } from './lib/browser/browser-preview';
import { useDashboardAnalytics } from './lib/telemetry/useDashboardAnalytics';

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
const rootRoutes = new Map(tabs.map(tab => {
  const route: Route = { name: 'root', tab };
  return [routeKey(route), route] as const;
}));
const dashboardTabOrder = [...rootRoutes.keys()];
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
  const reduceMotion = useSystemReduceMotion();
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
        <MotionPreference.Provider value={reduceMotion}><DialogBackground><ScreenRecovery label="Dashboard" onFailureLayout={ready}>
          {browserMode === 'native' || browserMode === 'authenticated' ? <Session reveal={ready} /> : <BrowserPreview />}
        </ScreenRecovery></DialogBackground></MotionPreference.Provider>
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
      const user = await accounts.getProfile();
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
  const nativeStack = useRef<NativeSceneHandle>(null);
  const [routes, setRoutes] = useState<Route[]>(routeStack.current);
  const [visitedTabs, setVisitedTabs] = useState<readonly Tab[]>(['Home']);
  const [move, setMove] = useState<SceneMove>();
  const reduceMotion = useReduceMotion();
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
  const teamNumber = profile.team?.team.number;
  const reportFlags = useMemo(() => new Map<string, boolean>(), [profile.id, profile.role, teamNumber]);
  const eventScope = key && JSON.stringify([apiOrigin, profile.id, profile.role, teamNumber, key]);
  const rosterState = useLoad(eventScope, signal => competition.eventTeams(key!, signal), true);
  const rankingsState = useLoad(eventScope, signal => competition.eventRankings(key!, signal), true);
  const scheduleState = useScheduleRefresh(key, profile);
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
  useLayoutEffect(() => {
    if (!move) return;
    if (reduceMotion) { setMove(undefined); return; }
    transition.setValue(0);
    const animation = Animated.timing(transition, {
      toValue: 1, duration: move.mode === 'tab' ? 170 : 205, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setMove(current => current === move ? undefined : current);
    });
    return () => animation.stop();
  }, [move, reduceMotion, transition]);

  const changeRoutes = useCallback((next: Route[], mode: SceneMove['mode'], direction: SceneMove['direction']) => {
    const from = routeStack.current[routeStack.current.length - 1];
    const to = next[next.length - 1];
    if (usesNativeStack && !nativeStack.current?.change(next, mode)) return;
    Keyboard.dismiss();
    routeStack.current = next;
    setVisitedTabs(previous => rememberRootTab(previous, next[0]));
    setMove(usesNativeStack || reduceMotion ? undefined : { from, mode, axis: mode !== 'tab' && settingsMotion(from, to) ? 'y' : 'x', direction });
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
    if (usesNativeStack) return;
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

  const activeKey = routeKey(navigation);
  const logScreenFailure = useDashboardAnalytics(previewEvent || preferences.loading ? undefined : profile.id, navigation, activeKey);
  if (preferences.loading) return <Gate />;
  const wide = showWideNavigation(width, navigation);
  const docked = !wide && (navigation.name === 'root' || navigation.name === 'settings');
  function openFromRail(tab: Tab, route: Route) {
    if (routeKey(navigation) === routeKey(route) && activeTab === tab) return;
    const root: Route = { name: 'root', tab };
    changeRoutes(route.name === 'root' ? [root] : [root, route], 'tab', tabs.indexOf(tab) < tabs.indexOf(activeTab) ? -1 : 1);
  }
  const root = routes[0];
  const rootKey = routeKey(root);
  const scenes = mountedScenes(visitedTabs, routes, move?.from);
  function renderPage(route: Route, focused: boolean, visible = focused) {
    return <ScreenRecovery label={route.name === 'root' ? route.tab : 'this screen'} onFailure={focused ? logScreenFailure : undefined}>
      <DashboardPage route={route} current={visible} />
    </ScreenRecovery>;
  }
  function renderNativeFrame(route: Route, content: ReactNode) {
    const rail = showWideNavigation(width, route);
    return <View style={[styles.fill, { flexDirection: 'row' }]}>
      {rail && <DashboardRail activeTab={activeTab} route={route} profile={profile} open={openFromRail}
        openAccount={() => go({ name: 'settings' })} />}
      <View style={[styles.fill, { minWidth: 0 }]}>
        <View style={styles.fill}>{content}</View>
        {!rail && (route.name === 'root' || route.name === 'settings') && <TabBar selected={activeTab} onSelect={selectTab} />}
      </View>
    </View>;
  }
  function renderNativeRoot(focused: boolean) {
    return renderNativeFrame(root, <SlidingTabContent keys={dashboardTabOrder}
      active={rootKey} focused={focused}
      render={(key, visible) => {
        const route = rootRoutes.get(key);
        return route?.name === 'root' && visitedTabs.includes(route.tab) ? renderPage(route, focused && key === rootKey, visible) : null;
      }} />);
  }
  function onNativeDetailsChange(details: Route[]) {
    const next = [routeStack.current[0], ...details];
    if (next.length === routeStack.current.length && next.every((route, i) => routeKey(route) === routeKey(routeStack.current[i]))) return;
    routeStack.current = next;
    setRoutes(next);
  }
  const sceneMove = reduceMotion ? undefined : move;
  const departingKey = sceneMove && routeKey(sceneMove.from);
  return <ToastContext.Provider value={toast ? { ...toast, opacity: toastOpacity, dismiss: () => {
    if (toastSequence.current !== toast.key) return;
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    setToast(undefined);
  } } : undefined}><DashboardContext.Provider value={{
    profile, updateProfile, event, roster, standings, rosterState, rankingsState, scheduleState, matches: scheduleState.data ?? [],
    favorites: prefs.favorites, formsRevision, reportFlags, invalidateForms, notice, pickEvent, signOut, go, back, matchTracker, predictionRequests, invalidatePredictions,
    toggleFavorite: number => persist({ ...prefs, favorites: prefs.favorites.includes(number) ? prefs.favorites.filter(item => item !== number) : [...prefs.favorites, number] }),
  }}>
    <View style={[styles.fill, { overflow: 'hidden', flexDirection: 'row' }]} onLayout={reveal}>
      {wide && !usesNativeStack && <DashboardRail activeTab={activeTab} route={navigation} profile={profile} open={openFromRail}
        openAccount={() => go({ name: 'settings' })} />}
      <View style={[styles.fill, { minWidth: 0, overflow: 'hidden' }]}>
        {usesNativeStack ? <NativeSceneStack ref={nativeStack} reduceMotion={reduceMotion}
          renderRoot={renderNativeRoot} onDetailsChange={onNativeDetailsChange}
          renderDetail={(route, focused) => renderNativeFrame(route, renderPage(route, focused))} /> : <View style={[styles.fill, { overflow: 'hidden' }]}>
          {[...scenes].map(([key, route]) => {
            const active = key === activeKey;
            const departing = key === departingKey;
            let transforms;
            if (sceneMove && (active || departing)) {
              const distance = (sceneMove.axis === 'x' ? width - (wide ? wideRailWidth : 0) : height) * sceneMove.direction;
              const offset = departing
                ? [0, -distance * (sceneMove.mode === 'push' ? 0.25 : 1)]
                : [distance * (sceneMove.mode === 'pop' ? 0.25 : 1), 0];
              const travel = transition.interpolate({ inputRange: [0, 1], outputRange: offset });
              transforms = { transform: sceneMove.axis === 'x' ? [{ translateX: travel }] : [{ translateY: travel }] };
            }
            const raised = sceneMove?.mode === 'pop' ? departing : active;
            return <Animated.View key={key} testID={route.name === 'root' ? 'dashboard-tab-scene-' + route.tab : undefined}
              pointerEvents={active ? 'auto' : 'none'} accessibilityElementsHidden={!active} aria-hidden={!active}
              importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
              style={[styles.fill, StyleSheet.absoluteFill, { zIndex: raised ? 1 : 0 },
                !active && !departing && (Platform.OS === 'web' ? ({ visibility: 'hidden' } as unknown as ViewStyle) : { opacity: 0 }), transforms]}>
              <View style={[styles.fill, !wide && (route.name === 'root' || route.name === 'settings') && { paddingBottom: dashboardTabBarHeight }]}>
                {renderPage(route, active)}
              </View>
            </Animated.View>;
          })}
          {docked && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, zIndex: 2 }}>
            <TabBar selected={activeTab} onSelect={selectTab} />
          </View>}
        </View>}
        {scheduleState.stale && <View style={[styles.card, { marginHorizontal: 8, marginVertical: 4, gap: 3 }]}>
          <Text accessibilityLiveRegion="polite" style={styles.caption}>Couldn’t refresh. Showing the last loaded schedule.</Text>
          <Button secondary label="Retry schedule" disabled={scheduleState.loading} onPress={scheduleState.reload} />
        </View>}
        <ToastNotice bottom={docked ? 72 : 12} />
      </View>
    </View>
  </DashboardContext.Provider></ToastContext.Provider>;
}
