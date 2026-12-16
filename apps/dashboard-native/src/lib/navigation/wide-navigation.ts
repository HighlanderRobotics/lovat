import type { Route } from './navigation';

export const wideRailWidth = 208;

export function showWideNavigation(width: number, route: Route) {
  return width >= 768 && route.name !== 'match-board' && route.name !== 'quick-board' && route.name !== 'report-scanner';
}
