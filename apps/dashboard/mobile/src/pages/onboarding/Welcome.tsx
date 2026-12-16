import { Text,View,useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Svg,{ Defs,LinearGradient,Rect,Stop } from 'react-native-svg';
import { Button,Message,colors,styles } from '../../components/ui';
import { TextButton } from '../../components/onboarding/SetupControls';

export function Welcome({ login, busy, error }: { login: (signup: boolean) => void; busy: boolean; error?: string }) {
  const { width } = useWindowDimensions();
  return <View style={styles.fill}>
    <View pointerEvents="none" style={{ width: 612, height: 612, position: 'absolute', left: (width - 612) / 2 }}>
      <Image source={require('../../../assets/onboarding/welcome-field.png')} style={{ width: 612, height: 612 }} contentFit="cover" />
      <Svg width={612} height={612} style={{ position: 'absolute' }}>
        <Defs><LinearGradient id="welcome-fade" x1="0" y1="0" x2="0%" y2="100%">
          <Stop offset={0} stopColor={colors.bg} stopOpacity={0} />
          <Stop offset={1} stopColor={colors.bg} />
        </LinearGradient></Defs>
        <Rect width={612} height={612} fill="url(#welcome-fade)" />
      </Svg>
    </View>
    <View style={{ position: 'absolute', top: '54%', left: 26, right: 26 }}>
      <Text style={{ color: colors.secondary, fontSize: 24, fontWeight: '500' }}>Welcome to</Text>
      <Text style={{ color: colors.text, fontSize: Math.min(40, Math.max(30, width * 0.102)), fontWeight: '500', marginTop: 6 }}
        numberOfLines={1} adjustsFontSizeToFit>Lovat Dashboard</Text>
    </View>
    <View style={{ position: 'absolute', bottom: 16, left: 26, right: 26, gap: 7 }}>
      <Message error={error} />
      <Button label="Create an account" disabled={busy} onPress={() => login(true)} />
      <TextButton label="Sign in" disabled={busy} action={() => login(false)} />
    </View>
  </View>;
}
