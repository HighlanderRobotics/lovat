import type { DashboardLogin } from '@lovat/dashboard-core';
import { useState } from 'react';
import { Button as Action, TextField } from '@highlanderrobotics/magnolia-react-native/v2';
import { loginPilot } from '../../lib/auth/auth';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Text,View,useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Svg,{ Defs,LinearGradient,Rect,Stop } from 'react-native-svg';
import { Button,Message,colors,styles } from '../../components/ui';
import { TextButton } from '../../components/onboarding/SetupControls';

export function Welcome({ login, busy, error }: { login: (signup: boolean | DashboardLogin) => void; busy: boolean; error?: string }) {
  const { width } = useWindowDimensions();
  const [emailMode, setEmailMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const submit = () => {
    if (busy || !email.trim() || !password) return;
    login({ provider: 'email', email, password });
    setPassword('');
  };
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
    {loginPilot ? <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: 26, gap: 12 }}>
        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: 12 }}>
          <Text style={{ color: colors.secondary, fontSize: 20 }}>{emailMode ? 'Lovat Dashboard' : 'Welcome to'}</Text>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 34, fontWeight: '500', marginBottom: 16 }}>{emailMode ? 'Sign in with email' : 'Lovat Dashboard'}</Text>
          <Message error={error} />
          {emailMode ? <>
            <TextField label="Email" autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} editable={!busy} />
            <TextField label="Password" autoComplete="current-password" secureTextEntry value={password} onChangeText={setPassword} editable={!busy} returnKeyType="go" onSubmitEditing={submit} />
            <Action loading={busy} disabled={busy || !email.trim() || !password} onPress={submit}>Sign in</Action>
            <Action variant="tertiary" disabled={busy} onPress={() => { setPassword(''); setEmailMode(false); }}>Other sign-in options</Action>
          </> : <>
            <Action disabled={busy} onPress={() => login({ provider: 'google' })}>Continue with Google</Action>
            <Action variant="secondary" disabled={busy} onPress={() => login({ provider: 'apple' })}>Continue with Apple</Action>
            <Action variant="tertiary" disabled={busy} onPress={() => setEmailMode(true)}>Continue with email</Action>
          </>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView> : <>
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
    </>}
  </View>;
}
