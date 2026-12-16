import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { MatchTrackerController, type TrackerTarget } from './match-tracker-state';

const key = 'lovat.dashboard.match-tracker.v1';
let loading: Promise<MatchTrackerController> | undefined;
function getController() {
  // An older development build may not have Expo Widgets compiled in.
  loading ??= import('./MatchTrackerWidget').then(({ default: factory }) => new MatchTrackerController({
  instances: () => factory.getInstances(),
  start: (content, staleDate) => factory.start(content, undefined, staleDate),
  read: async () => {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    try {
      const value = JSON.parse(raw);
      return typeof value?.id === 'string' && typeof value?.scope === 'string' ? value : null;
    } catch { return null; }
  },
  write: value => value ? AsyncStorage.setItem(key, JSON.stringify(value)) : AsyncStorage.removeItem(key),
  now: Date.now,
  })).catch(error => { loading = undefined; throw error; });
  return loading;
}

export const supportsMatchTracker = Platform.OS === 'ios' && !Platform.isPad && Number.parseFloat(String(Platform.Version)) >= 16.4;

export async function reconcileMatchTracker(target: TrackerTarget | null, mode?: 'sync' | 'start' | 'stop') {
  if (!supportsMatchTracker) return false;
  return (await getController()).run(target, mode);
}
