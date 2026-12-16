import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { colors } from '../ui';
import type { Stroke } from '../../features/strategy/strategy-board';

export const fieldWidth = 367.628;
export const fieldHeight = 748;

export function FieldBoard({ width, height, strokes, children }: {
  width: number; height: number; strokes: Stroke[]; children?: ReactNode;
}) {
  return <View style={{ width, height, backgroundColor: colors.bg, overflow: 'hidden' }}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={require('../../../assets/strategy/field.svg')} contentFit="contain" accessibilityLabel="2026 competition field"
        style={{ position: 'absolute', width: height, height: width, left: (width - height) / 2, top: (height - width) / 2,
          transform: [{ rotate: '-90deg' }] }} />
      <Svg width={width} height={height} viewBox={`0 0 ${fieldWidth} ${fieldHeight}`} preserveAspectRatio="none">
        {strokes.map(stroke => stroke.points.length === 1
          ? <Circle key={stroke.id} cx={stroke.points[0][0] * fieldWidth} cy={stroke.points[0][1] * fieldHeight} r={stroke.width / 2} fill={stroke.color} />
          : <Polyline key={stroke.id} points={stroke.points.map(([x, y]) => (x * fieldWidth) + ',' + (y * fieldHeight)).join(' ')}
            stroke={stroke.color} strokeWidth={stroke.width} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
      </Svg>
    </View>
    {children}
  </View>;
}
