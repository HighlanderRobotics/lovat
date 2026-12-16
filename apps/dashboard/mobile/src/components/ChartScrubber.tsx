import { useRef, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { chartIndex } from '../features/competition/qualification-scores';

export type ChartScrubberProps = {
  children: ReactNode; label: string; reading: string; index: number; count: number;
  first: number; last: number; select(index: number): void;
};

export function ChartScrubber(props: ChartScrubberProps) {
  const current = useRef(props);
  current.current = props;
  const width = useRef(0);
  const touch = useRef<{ x: number; y: number; left: number; before: number } | undefined>(undefined);
  const selectAt = (x: number) => {
    const { first, last, count, select } = current.current;
    if (touch.current && width.current > 0) select(chartIndex((x - touch.current.left) / width.current, first, last, count));
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 7 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.3,
    onPanResponderMove: (_, gesture) => selectAt(gesture.moveX),
    onPanResponderRelease: (_, gesture) => { selectAt(gesture.moveX); touch.current = undefined; },
    onPanResponderTerminate: () => {
      if (touch.current) current.current.select(touch.current.before);
      touch.current = undefined;
    },
  })).current;

  const { label, reading, count, index, select, children } = props;
  return <View>
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{children}</View>
    <View style={StyleSheet.absoluteFill} accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityValue={{ min: 1, max: count, now: index + 1, text: reading }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => select(Math.max(0, Math.min(count - 1, index + (nativeEvent.actionName === 'increment' ? 1 : -1))))}
      onLayout={event => { width.current = event.nativeEvent.layout.width; }}
      {...pan.panHandlers}
      onTouchStart={({ nativeEvent }) => { touch.current = { x: nativeEvent.pageX, y: nativeEvent.pageY, left: nativeEvent.pageX - nativeEvent.locationX, before: current.current.index }; }}
      onTouchEnd={({ nativeEvent }) => {
        const start = touch.current;
        if (start && Math.abs(nativeEvent.pageX - start.x) < 7 && Math.abs(nativeEvent.pageY - start.y) < 7) selectAt(nativeEvent.pageX);
      }}
      onTouchCancel={() => { touch.current = undefined; }}
    />
  </View>;
}
