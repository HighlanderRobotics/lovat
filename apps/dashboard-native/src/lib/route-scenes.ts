import type { Tab } from './dashboard-tabs';
import type { Route } from './navigation';

export const routeKey = (route: Route) => JSON.stringify(route);

export function rememberRootTab(visited: readonly Tab[], root: Route | undefined): readonly Tab[] {
  if (root?.name !== 'root' || visited.includes(root.tab)) return visited;
  return [...visited, root.tab];
}

/** Only mount visited tabs. Keep their state, and retain a departing route while it animates. */
export function mountedScenes(visited: readonly Tab[], stack: readonly Route[], departing?: Route) {
  const scenes = new Map<string, Route>();
  const add = (route: Route) => scenes.set(routeKey(route), route);
  for (const tab of visited) add({ name: 'root', tab });
  for (const route of stack) add(route);
  if (departing) add(departing);
  return scenes;
}
