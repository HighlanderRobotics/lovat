import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { Route } from '../../lib/navigation/navigation';

export function DashboardRootTabs({ scenes, active, focused, reduceMotion, render }: {
  scenes: Map<string, Route>; active: string; focused: boolean; reduceMotion: boolean;
  render: (route: Route, focused: boolean) => ReactNode;
}) {
  const previous = useRef(active);
  const progress = useRef(new Animated.Value(1)).current;
  const [move, setMove] = useState<{ from: string; to: string }>();
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = active;
    if (!focused || reduceMotion || from === active) { setMove(undefined); return; }
    progress.setValue(0);
    const next = { from, to: active };
    setMove(next);
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setMove(current => current === next ? undefined : current);
    });
    return () => animation.stop();
  }, [active, focused, progress, reduceMotion]);

  return <View style={tabStyles.fill}>
    {[...scenes].map(([key, route]) => {
      const selected = key === active;
      const current = selected && focused;
      const moving = !reduceMotion && move?.to === active;
      const departing = moving && move.from === key;
      return <Animated.View key={key} style={[
        StyleSheet.absoluteFill,
        !selected && !departing && { opacity: 0 },
        selected && { zIndex: 1 },
        selected && moving && { opacity: progress },
      ]} pointerEvents={current ? 'auto' : 'none'} accessibilityElementsHidden={!current}
        importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}>
        {render(route, current)}
      </Animated.View>;
    })}
  </View>;
}

const tabStyles = StyleSheet.create({ fill: { flex: 1 } });
