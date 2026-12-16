import { Text,View } from 'react-native';
import { colors } from '../../components/ui';

export function ApiKeyCheck({ checked }: { checked: boolean }) {
  return <View style={{ width: 22, height: 22, borderWidth: 1, borderColor: checked ? colors.accent : '#777', borderRadius: 5,
    alignItems: 'center', justifyContent: 'center', backgroundColor: checked ? colors.accent : 'transparent' }}>
    {checked && <Text style={{ color: '#211631' }}>✓</Text>}
  </View>;
}
