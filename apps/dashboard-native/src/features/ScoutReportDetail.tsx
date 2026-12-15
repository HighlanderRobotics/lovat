import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, FlatList, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Card, IconButton, Text, useMagnolia } from '@highlanderrobotics/magnolia-react-native/v2';
import { Message, Segmented, colors } from '../components/ui';
import { ApiError, request } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import { scoutReportDetail, scoutReportShotTotals, scoutReportTimeline } from './scout-report-detail';

const tabs = ['Overview', 'Timeline'] as const;
const backIcon = require('../../assets/report-back.svg');
const flagOutline = require('../../assets/report-flag-outline.svg');
const flagFilled = require('../../assets/report-flag-filled.svg');

type ReportProps = { id: string; team: number; attribution?: string; matchLabel?: string };

export function ScoutReportDetail(props: ReportProps) {
  return <ReportBody key={props.id} {...props} />;
}

function ReportBody({ id, team, attribution, matchLabel }: ReportProps) {
  const { back, notice } = useDashboard();
  const posting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [reportTab, setReportTab] = useState<string>('Overview');
  const [confirmed, setConfirmed] = useState<boolean>();
  const reduceMotion = useRef(true);
  const flagMotion = useRef(new Animated.Value(0)).current;
  const path = encodeURIComponent(id);
  const detail = useLoad(id || null, signal => request<unknown>('/v1/analysis/metrics/scoutreport/' + path, { signal }));
  const firstReport = scoutReportDetail(detail.data);
  const needShotCounts = firstReport && firstReport.sections[0].rows.some(row =>
    (row.label === 'Hub Shots' || row.label === 'Total Throughput') && row.value === null);
  const shots = useLoad(needShotCounts ? id : null, async signal =>
    scoutReportShotTotals(await request('/v1/manager/scoutreports/' + path, { signal })));
  const flag = useLoad(id || null, async signal => {
    try {
      const state = await request<{ flagged: boolean }>('/v1/manager/scoutreports/' + path + '/flag', { signal });
      return typeof state?.flagged === 'boolean' ? state.flagged : null;
    } catch (error) {
      // Older servers accept the idempotent write but cannot read the caller's vote.
      if (error instanceof ApiError && (error.status === 404 || error.status === 405)) return null;
      throw error;
    }
  });
  const timeline = useLoad(reportTab === 'Timeline' && id ? id : null, async signal =>
    scoutReportTimeline(await request('/v1/analysis/timeline/scoutreport/' + path, { signal })));
  const flagged = confirmed ?? flag.data;
  const report = shots.data ? scoutReportDetail(detail.data, shots.data) : firstReport;
  const title = [String(team) + (matchLabel ? ' in ' + matchLabel : ''), attribution].filter(Boolean).join(' - ');

  useEffect(() => {
    let active = true;
    const change = (enabled: boolean) => {
      if (!active) return;
      reduceMotion.current = enabled;
      if (enabled) {
        flagMotion.stopAnimation();
        flagMotion.setValue(0);
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = () => change(preference.matches);
      onChange();
      preference.addEventListener('change', onChange);
      return () => { active = false; preference.removeEventListener('change', onChange); flagMotion.stopAnimation(); };
    }
    void AccessibilityInfo.isReduceMotionEnabled().then(change).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', change);
    return () => { active = false; subscription.remove(); flagMotion.stopAnimation(); };
  }, [flagMotion]);

  async function toggle() {
    if (flagged === undefined || posting.current) return;
    posting.current = true;
    setSaving(true);
    try {
      const response = await request<{ flagged?: boolean }>('/v1/manager/scoutreports/setflag/' + path + '?flag=' + (flagged !== true), { method: 'POST' });
      if (typeof response?.flagged !== 'boolean') throw new Error('Could not confirm the report flag.');
      setConfirmed(response.flagged);
      if (!reduceMotion.current) {
        flagMotion.stopAnimation();
        flagMotion.setValue(0);
        Animated.sequence([
          Animated.timing(flagMotion, { toValue: 1, duration: 105, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(flagMotion, { toValue: 0, stiffness: 280, damping: 13, mass: 0.5, useNativeDriver: true }),
        ]).start();
      }
      notice(response.flagged ? 'Report flagged' : 'Flag removed');
    } catch (error) {
      setConfirmed(undefined);
      flag.reload();
      notice(error instanceof Error ? error.message : 'Could not update flag.', true);
    } finally { posting.current = false; setSaving(false); }
  }

  const showFlag = flagged !== undefined && Boolean(report || flagged);
  return <View style={reportStyles.screen}>
    <View style={reportStyles.header}>
      <IconButton variant="tertiary" label="Back" onPress={back} style={reportStyles.iconButton}
        icon={<Image source={backIcon} style={reportStyles.backIcon} />} />
      <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
        style={reportStyles.title}>{title}</Text>
      <View style={reportStyles.headerAction}>{showFlag && <IconButton variant="tertiary"
        accessibilityState={{ selected: flagged === true, disabled: saving, busy: saving }}
        disabled={saving} label={flagged ? 'Remove flag' : 'Flag report'} onPress={() => void toggle()}
        style={reportStyles.iconButton} icon={<Animated.View style={{ transform: [
          { scale: flagMotion.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] }) },
          { rotate: flagMotion.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-13deg'] }) },
        ] }}>
          <ReportFlagGlyph flagged={flagged === true} />
        </Animated.View>} />}</View>
    </View>
    <View style={reportStyles.tabs}>
      <Segmented items={tabs} selected={reportTab} onSelect={setReportTab} />
    </View>
    {reportTab === 'Overview' ? <ScrollView key="overview" contentContainerStyle={reportStyles.body}>
      <Message {...detail} retry={detail.reload} empty={detail.data !== undefined && report === null ? 'Report metrics unavailable for your selected sources' : undefined} />
      {flag.error && <Message error={flag.error} retry={flag.reload} />}
      {report && <>
        {report.excluded && <Text style={reportStyles.secondary}>This report is flagged and excluded from team analysis.</Text>}
        <View style={reportStyles.pair}>
          <ReportValue label="Score" value={report.score} />
          <ReportValue label="Roles" value={report.roles} />
        </View>
        {report.sections.map(section => <View key={section.title} style={reportStyles.section}>
          <Text accessibilityRole="header" style={reportStyles.sectionTitle}>{section.title}</Text>
          {Array.from({ length: Math.ceil(section.rows.length / 2) }, (_, index) =>
            <View key={index} style={reportStyles.pair}>
              {section.rows.slice(index * 2, index * 2 + 2).map(row => <ReportValue key={row.label} {...row} />)}
            </View>)}
        </View>)}
        {report.notes && <View style={reportStyles.section}><Text accessibilityRole="header" style={reportStyles.sectionTitle}>Notes</Text>
          <Text selectable style={reportStyles.secondary}>{report.notes}</Text></View>}
        {report.robotIssue && <View style={reportStyles.section}><Text accessibilityRole="header" style={reportStyles.sectionTitle}>Robot reliability</Text>
          <Text selectable style={reportStyles.secondary}>{report.robotIssue}</Text></View>}
      </>}
    </ScrollView> : <FlatList key="timeline" data={timeline.data ?? []}
      contentContainerStyle={reportStyles.body}
      keyExtractor={event => String(event.index)}
      ListEmptyComponent={<Message {...timeline} retry={timeline.reload} empty={timeline.data?.length === 0 ? 'No timeline available' : undefined} />}
      renderItem={({ item }) => <View style={reportStyles.timelineRow}>
        <Text style={reportStyles.clock}>{item.clock}</Text>
        <Text style={reportStyles.event}>{item.description}</Text>
      </View>} />}
  </View>;
}

export function ReportFlagGlyph({ flagged, label }: { flagged: boolean; label?: string }) {
  const { colors: palette } = useMagnolia();
  return <Image source={flagged ? flagFilled : flagOutline} contentFit="contain"
    tintColor={flagged ? palette['color/fg/danger'] : undefined} accessible={Boolean(label)}
    accessibilityLabel={label} style={reportStyles.flagIcon} />;
}

function ReportValue({ label, value, unit = '' }: { label: string; value: number | string | null; unit?: string }) {
  const displayed = value == null ? '—' : (typeof value === 'number'
    ? value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : value) + unit;
  return <Card style={reportStyles.tile}>
    <Text style={reportStyles.value} accessibilityLabel={label + ': ' + (value === null ? 'unavailable' : displayed)}>{displayed}</Text>
    <Text style={reportStyles.label}>{label}</Text>
  </Card>;
}

const reportStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { height: 54, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, minWidth: 0, color: colors.text, fontSize: 20, lineHeight: 32, fontWeight: '500', textAlign: 'center' },
  headerAction: { width: 44, height: 44 },
  iconButton: { minWidth: 44, width: 44, minHeight: 44, height: 44, paddingHorizontal: 0 },
  backIcon: { width: 20, height: 20 },
  flagIcon: { width: 24, height: 24 },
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
