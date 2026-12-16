import { StyleSheet } from 'react-native';
import { Card,Text } from '@highlanderrobotics/magnolia-react-native/v2';
import { colors } from '../../components/ui';

export function ReportValue({ label, value, unit = '' }: { label: string; value: number | string | null; unit?: string }) {
  const displayed = value == null ? '—' : (typeof value === 'number'
    ? value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : value) + unit;
  return <Card style={reportStyles.tile}>
    <Text style={reportStyles.value} accessibilityLabel={label + ': ' + (value === null ? 'unavailable' : displayed)}>{displayed}</Text>
    <Text style={reportStyles.label}>{label}</Text>
  </Card>;
}

export const reportStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { height: 54, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, minWidth: 0, color: colors.text, fontSize: 20, lineHeight: 32, fontWeight: '500', textAlign: 'center' },
  headerAction: { width: 44, height: 44 },
  iconButton: { minWidth: 44, width: 44, minHeight: 44, height: 44, paddingHorizontal: 0 },
  backIcon: { width: 20, height: 20 },
  tabs: { paddingHorizontal: 26, paddingTop: 12 },
  body: { paddingHorizontal: 26, paddingTop: 10, paddingBottom: 26, gap: 10, flexGrow: 1 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 20, lineHeight: 28, fontWeight: '500', color: colors.text },
  pair: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, minHeight: 67, borderRadius: 7, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 2 },
  value: { color: colors.text, fontSize: 18, lineHeight: 25, fontWeight: '500', textAlign: 'center' },
  label: { color: colors.secondary, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  secondary: { color: colors.secondary, fontSize: 16, lineHeight: 24 },
  timelineRow: { flexDirection: 'row', gap: 7, alignItems: 'flex-start' },
  clock: { color: colors.text, fontSize: 16, lineHeight: 24, fontWeight: '500', fontVariant: ['tabular-nums'], minWidth: 32 },
  event: { flex: 1, minWidth: 0, color: colors.secondary, fontSize: 16, lineHeight: 24 },
});
