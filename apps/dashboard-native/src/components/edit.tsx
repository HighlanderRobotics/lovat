import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';
import type { ReactNode } from 'react';
import { colors, styles } from './ui';

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={{ gap: 4 }}>
    <Text style={styles.caption}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.secondary} style={[styles.card, styles.text, { minHeight: props.multiline ? 80 : 44 }]} {...props} />
  </View>;
}

export function DialogContents({ children }: { children: ReactNode }) {
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>
  </KeyboardAvoidingView>;
}
