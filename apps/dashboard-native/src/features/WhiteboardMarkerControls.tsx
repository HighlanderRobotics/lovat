import type { ReactNode } from 'react';
import { View } from 'react-native';

export type MarkerDirection = 'left' | 'right' | 'up' | 'down';
export type MarkerControlProps = {
  team: number;
  enabled: boolean;
  onNudge: (direction: MarkerDirection) => void;
  children: ReactNode;
};

export function WhiteboardMarkerControls({ team, enabled, onNudge, children }: MarkerControlProps) {
  const directions: MarkerDirection[] = ['left', 'right', 'up', 'down'];
  return <View accessible accessibilityRole="adjustable" accessibilityLabel={enabled ? 'Move team ' + team : 'Team ' + team}
    accessibilityActions={enabled ? directions.map(name => ({ name, label: 'Move ' + name })) : []}
    onAccessibilityAction={({ nativeEvent }) => {
      const direction = directions.find(name => name === nativeEvent.actionName);
      if (enabled && direction) onNudge(direction);
    }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
    {children}
  </View>;
}
