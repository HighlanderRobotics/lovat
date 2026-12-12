import { colors } from '../components/ui';
import type { MarkerControlProps, MarkerDirection } from './WhiteboardMarkerControls';

const directions: Record<string, MarkerDirection> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
};

export function WhiteboardMarkerControls({ team, enabled, onNudge, children }: MarkerControlProps) {
  return <div role={enabled ? 'group' : 'img'} aria-label={enabled ? 'Move team ' + team : 'Team ' + team}
    aria-keyshortcuts={enabled ? 'ArrowLeft ArrowRight ArrowUp ArrowDown' : undefined}
    tabIndex={enabled ? 0 : undefined}
    onKeyDown={event => {
      if (!enabled || event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey ||
        !Object.hasOwn(directions, event.key)) return;
      event.preventDefault();
      onNudge(directions[event.key]);
    }}
    // Pointer and touch continue to reach the board's existing drag/drawing responder.
    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
      outlineColor: colors.accent, outlineOffset: -3 }}>
    {children}
  </div>;
}
