
import { useMemo,useRef } from 'react';
import { Animated,PanResponder,Pressable,Text,View } from 'react-native';
import { colors,styles } from '../ui';

import { type Scout } from '../../lib/api';


export const shiftTileScale = 1.2;

export function DragCard({ scout, begin, hover, drop, onPress }: {
  scout: Scout; begin: () => void; hover: (x: number, y: number) => void;
  drop: (x: number, y: number) => void; onPress: () => void;
}) {
  const offset = useRef(new Animated.ValueXY()).current;
  const dragging = useRef(false);
  const callbacks = useRef({ begin, hover, drop, onPress });
  callbacks.current = { begin, hover, drop, onPress };
  const handlers = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: () => true,
    onPanResponderGrant: () => { dragging.current = false; callbacks.current.begin(); },
    onPanResponderMove: (_, gesture) => {
      if (Math.abs(gesture.dx) + Math.abs(gesture.dy) < 6 && !dragging.current) return;
      dragging.current = true;
      offset.setValue({ x: gesture.dx, y: gesture.dy });
      callbacks.current.hover(gesture.moveX, gesture.moveY);
    },
    onPanResponderRelease: (_, gesture) => {
      offset.setValue({ x: 0, y: 0 });
      if (dragging.current) callbacks.current.drop(gesture.moveX, gesture.moveY);
      else { callbacks.current.drop(-1, -1); callbacks.current.onPress(); }
    },
    onPanResponderTerminate: () => { offset.setValue({ x: 0, y: 0 }); callbacks.current.drop(-1, -1); },
    onPanResponderTerminationRequest: () => !dragging.current,
  }), [offset]);
  const initials = scout.name.trim().split(/\s+/u).filter(Boolean).slice(0, 2).map(name => Array.from(name)[0]).join('').toUpperCase();
  return <Animated.View {...handlers.panHandlers}
    style={{ zIndex: 9, elevation: 6, transform: offset.getTranslateTransform(), minWidth: 0 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Move ' + scout.name} onPress={onPress}
      style={[styles.card, { minHeight: 46 * shiftTileScale, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 * shiftTileScale, paddingHorizontal: 6 * shiftTileScale, paddingVertical: 5 * shiftTileScale }]}>
      <View aria-hidden style={{ width: 30 * shiftTileScale, height: 30 * shiftTileScale, borderRadius: 15 * shiftTileScale, backgroundColor: colors.field,
        alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[styles.caption, { fontSize: 13 * shiftTileScale, lineHeight: 19 * shiftTileScale }]}>{initials}</Text>
      </View>
      <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.text, styles.flexText, { minWidth: 0 }]}>{scout.name}</Text>
      <Text aria-hidden style={styles.caption}>⋮⋮</Text>
    </Pressable>
  </Animated.View>;
}
