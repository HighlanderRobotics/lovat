import { Pressable, Text, View } from 'react-native';
import { colors, styles } from './ui';

export function CheckboxRow({ label, checked, toggle, disabled }: { label: string; checked: boolean; toggle: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled }} disabled={disabled} onPress={toggle} style={[styles.card, { borderWidth: 0, backgroundColor: '#262626', paddingHorizontal: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }]}>
    <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: 1, borderColor: checked ? colors.accent : '#777',
      alignItems: 'center', justifyContent: 'center', backgroundColor: checked ? colors.accent : 'transparent' }}>
      {checked && <Text style={{ color: '#211631', fontWeight: '700' }}>✓</Text>}
    </View>
    <Text numberOfLines={1} style={[styles.text, styles.flexText]}>{label}</Text>
  </Pressable>;
}
