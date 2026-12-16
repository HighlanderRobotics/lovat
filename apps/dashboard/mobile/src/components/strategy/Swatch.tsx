import { Pressable } from 'react-native';
import { colors } from '../../components/ui';

export function Swatch({ color, selected, choose, size = 38 }: { color: string; selected: boolean; choose: () => void; size?: number }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={'Ink ' + color} accessibilityState={{ selected }} onPress={choose}
    hitSlop={4} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: selected ? 2 : 1,
      borderColor: selected ? colors.accent : '#ffffff45' }} />;
}
