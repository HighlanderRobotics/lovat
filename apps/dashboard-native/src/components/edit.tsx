import { ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';
import type { ReactNode } from 'react';
import { colors, styles } from './ui';

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return <View style={{ gap: 4 }}>
    <Text style={styles.caption}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.secondary} {...props} style={[styles.card, styles.inputText, { minHeight: 44 }, props.multiline && { minHeight: 80, paddingVertical: 10, textAlignVertical: 'top' }, style]} />
  </View>;
}

export function DialogContents({ children }: { children: ReactNode }) {
  return <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>;
}
