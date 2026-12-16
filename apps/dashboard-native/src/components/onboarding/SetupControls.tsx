import { type ReactNode } from 'react';
import { KeyboardAvoidingView,Platform,Pressable,ScrollView,Text,TextInput,View } from 'react-native';
import { IconButton,colors,styles } from '../../components/ui';

export function TextButton({ label, action, disabled }: { label: string; action: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={action} disabled={disabled}
    style={{ alignItems: 'center', justifyContent: 'center', minHeight: 40, opacity: disabled ? 0.5 : 1 }}>
    <Text style={[styles.text, { color: colors.accent }]}>{label}</Text>
  </Pressable>;
}

export function Setup({ title, back, centered, art, children, footer, error }: {
  title: string; back?: () => void; centered?: boolean; art?: ReactNode; children?: ReactNode; footer?: ReactNode; error?: string;
}) {
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
    <ScrollView contentContainerStyle={{ paddingHorizontal: 26, paddingTop: 20, paddingBottom: 14, gap: 11 }}
      keyboardShouldPersistTaps="handled">
      {back && <View style={{ marginLeft: -12 }}><IconButton label="Back" icon="Back" onPress={back} /></View>}
      {art}
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 30, lineHeight: 40, fontWeight: '500',
        textAlign: centered ? 'center' : 'left' }}>{title}</Text>
      {children}
    </ScrollView>
    <View style={{ paddingHorizontal: 26, paddingBottom: 18, gap: 7 }}>
      {!!error && <Text accessibilityRole="alert" style={[styles.caption, { color: '#ffd0cd' }]}>{error}</Text>}
      {footer}
    </View>
  </KeyboardAvoidingView>;
}

export function SetupInput({ label, value, change, keyboardType, uppercase }: {
  label: string; value: string; change: (value: string) => void;
  keyboardType?: 'email-address' | 'url'; uppercase?: boolean;
}) {
  return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.secondary} value={value}
    onChangeText={change} autoFocus keyboardAppearance="dark" keyboardType={keyboardType}
    autoCapitalize={uppercase ? 'characters' : keyboardType ? 'none' : 'words'} autoCorrect={false}
    style={[styles.inputText, { minHeight: 44, borderWidth: 1, borderColor: '#777', borderRadius: 7, paddingHorizontal: 12,
      backgroundColor: '#262626', fontSize: 16 }]} />;
}
