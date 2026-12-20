import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useMagnolia } from '@highlanderrobotics/magnolia-react-native/v2';

// Render both states from the same geometry so toggling doesn't wait for a
// second image asset to load or leave the previous outline visible.
const cloth = 'M4 15.528V4C4 3.69 4.15 3.39 4.4 3.2A6 6 0 0 1 8 2c3 0 5 2 7.333 2 1.333 0 2.356-.267 3.067-.8A1 1 0 0 1 20 4v10c0 .315-.148.611-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2-1.476 0-2.9.544-4 1.528Z';

export function ReportFlagGlyph({ flagged, label, size = 24 }: { flagged: boolean; label?: string; size?: number }) {
  const { colors: palette } = useMagnolia();
  const stroke = flagged ? palette['color/fg/danger'] : '#fff';
  return <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}
    style={{ width: size, height: size, flexShrink: 0 }}>
    <Svg testID="report-flag-glyph" accessible={false} width={size} height={size} viewBox="0 0 24 24">
      <Path d={cloth} fill={flagged ? stroke : 'none'} stroke={stroke} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M4 15.528V22" stroke={stroke} strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  </View>;
}
