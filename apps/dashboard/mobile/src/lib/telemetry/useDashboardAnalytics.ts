import { useEffect, useMemo } from 'react';
import { AppState, Platform } from 'react-native';
import { expo } from '../../../app.json';
import type { Route } from '../navigation/navigation';
import { createDashboardAnalytics, dashboardScreen, posthogConfig } from './posthog';

const config = posthogConfig(Platform.OS, expo.version,
  process.env.EXPO_PUBLIC_LOVAT_POSTHOG_KEY,
  process.env.EXPO_PUBLIC_LOVAT_POSTHOG_HOST,
  process.env.EXPO_PUBLIC_LOVAT_POSTHOG_ENVIRONMENT);

export function useDashboardAnalytics(profileId: string | undefined, route: Route, activeKey: string) {
  const analytics = useMemo(() => profileId ? createDashboardAnalytics(config, profileId) : null, [profileId]);
  const screen = dashboardScreen(route);
  useEffect(() => {
    if (!analytics) return;
    const listener = AppState.addEventListener('change', state => {
      if (state === 'background') void analytics.flush();
    });
    return () => { listener.remove(); analytics.reset(); };
  }, [analytics]);
  useEffect(() => { analytics?.view(activeKey, screen); }, [analytics, activeKey, screen]);
  return analytics ? () => analytics.screenFailed(screen) : undefined;
}
