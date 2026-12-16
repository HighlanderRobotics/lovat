import type { TrackerTarget } from './match-tracker-state';

export const supportsMatchTracker = false;
export async function reconcileMatchTracker(_target: TrackerTarget | null, _mode?: 'sync' | 'start' | 'stop') {
  return false;
}
