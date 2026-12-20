import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '../../lib/navigation/motion';

export function SlidingTabContent({ keys, active, focused, render, testIDPrefix }: {
  keys: readonly string[]; active: string; focused: boolean; testIDPrefix?: string;
  render: (key: string, visible: boolean) => ReactNode;
}) {
  const reduceMotion = useReduceMotion();
  const previous = useRef(active);
  const progress = useRef(new Animated.Value(1)).current;
  const [move, setMove] = useState<{ from: string; to: string; offset: number }>();
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = active;
    if (!focused || reduceMotion || from === active) { setMove(undefined); return; }
    progress.setValue(0);
    const next = { from, to: active, offset: keys.indexOf(active) > keys.indexOf(from) ? 24 : -24 };
    setMove(next);
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 210, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (finished) setMove(current => current === next ? undefined : current);
    });
    return () => animation.stop();
  }, [active, focused, keys, progress, reduceMotion]);

  return <View style={tabStyles.fill}>
    {keys.map(key => {
      const selected = key === active;
      const current = selected && focused;
      const moving = !reduceMotion && move?.to === active;
      const departing = moving && move.from === key;
      return <Animated.View key={key} testID={testIDPrefix && testIDPrefix + key} style={[
        StyleSheet.absoluteFill,
        !selected && !departing && { opacity: 0 },
        selected && { zIndex: 1 },
        selected && moving && {
          // Leave the old pane opaque under the incoming one so no empty frame shows through.
          opacity: progress,
          transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [move.offset, 0] }) }],
        },
      ]} pointerEvents={current ? 'auto' : 'none'} accessibilityElementsHidden={!current} aria-hidden={!current}
        importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}>
        {/* Keep the departing pane’s data alive until it is visually covered. */}
        {render(key, current || (focused && departing))}
      </Animated.View>;
    })}
  </View>;
}

const tabStyles = StyleSheet.create({ fill: { flex: 1, overflow: 'hidden' } });
