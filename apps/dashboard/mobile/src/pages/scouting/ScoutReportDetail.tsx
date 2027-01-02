import { ReportValue,reportStyles } from '../../components/scouting/ReportValue';
import { ReportFlagGlyph } from '../../components/scouting/ReportFlagGlyph';
import * as scouting from '../../lib/api/scouting';
import { useEffect,useRef,useState } from 'react';
import { AccessibilityInfo,Animated,Easing,FlatList,Platform,Pressable,ScrollView,View } from 'react-native';
import { Image } from 'expo-image';
import { IconButton,Text } from '@highlanderrobotics/magnolia-react-native/v2';
import { DialogContents } from '../../components/edit';
import { Button,Dialog,Message,Segmented } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
import { scoutReportDetail,scoutReportShotTotals,scoutReportTimeline } from '../../features/scouting/scout-report-detail';

const tabs = ['Overview', 'Timeline'] as const;
const backIcon = require('../../../assets/scouting/report-back.svg');

type ReportProps = { current: boolean; id: string; team: number; attribution?: string; matchLabel?: string };

export function ScoutReportDetail(props: ReportProps) {
  return <ReportBody key={props.id} {...props} />;
}

function ReportBody({ current, id, team, attribution, matchLabel }: ReportProps) {
  const { back, notice, profile, reportFlags } = useDashboard();
  const posting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [choosingFlag, setChoosingFlag] = useState(false);
  const [reportTab, setReportTab] = useState<string>('Overview');
  const [confirmed, setConfirmed] = useState<{ cache: Map<string, boolean>; value: boolean }>();
  const reduceMotion = useRef(true);
  const flagMotion = useRef(new Animated.Value(0)).current;
  const detail = useLoad(id || null, signal => scouting.reportMetrics(id, signal));
  const firstReport = scoutReportDetail(detail.data);
  const needShotCounts = firstReport && !firstReport.noShow && firstReport.sections[0].rows.some(row =>
    (row.label === 'Hub Shots' || row.label === 'Total Throughput') && row.value === null);
  const shots = useLoad(needShotCounts ? id : null, async signal =>
    scoutReportShotTotals(await scouting.rawReport(id, signal)));
  const flagScope = current && id ? JSON.stringify([profile.id, profile.team?.team.number, profile.role, id]) : null;
  const flag = useLoad(flagScope, async signal => {
    try {
      const state = await scouting.reportFlag(id, signal);
      if (typeof state?.flagged !== 'boolean') throw new Error('Could not read the saved report flag.');
      return state.flagged;
    } catch (error) {
      // Older servers accept the idempotent write but cannot read the caller's vote.
      if (error instanceof ApiError && (error.status === 404 || error.status === 405)) return null;
      throw error;
    }
  });
  const timeline = useLoad(reportTab === 'Timeline' && id ? id : null, async signal =>
    scoutReportTimeline(await scouting.reportTimeline(id, signal)));
  // A missing read route is an unknown vote, not an unflagged vote. On legacy
  // servers only a write confirmed in this signed-in session is known.
  const flagged = (confirmed?.cache === reportFlags ? confirmed.value : undefined) ?? (flag.data === null ? reportFlags.get(id) ?? null : flag.data);
  useEffect(() => {
    if (!current) { setConfirmed(undefined); setChoosingFlag(false); }
  }, [current]);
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

  async function saveFlag(next: boolean) {
    if (!current || posting.current) return;
    setChoosingFlag(false);
    posting.current = true;
    setSaving(true);
    try {
      const response = await scouting.flagReport(id, next);
      if (typeof response?.flagged !== 'boolean') throw new Error('Could not confirm the report flag.');
      reportFlags.set(id, response.flagged);
      setConfirmed({ cache: reportFlags, value: response.flagged });
      if (!reduceMotion.current) {
        flagMotion.stopAnimation();
        flagMotion.setValue(0);
        Animated.sequence([
          Animated.timing(flagMotion, { toValue: 1, duration: 105, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(flagMotion, { toValue: 0, stiffness: 280, damping: 13, mass: 0.5, useNativeDriver: true }),
        ]).start();
      }
    } catch (error) {
      reportFlags.delete(id);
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
      <View style={reportStyles.headerAction}>{showFlag && <Pressable
        accessibilityRole="button" testID="report-flag"
        accessibilityState={{ selected: flagged === true, disabled: saving, busy: saving }}
        disabled={saving} accessibilityLabel={flagged === null ? 'Set report flag' : flagged ? 'Remove flag' : 'Flag report'}
        onPress={() => flagged === null ? setChoosingFlag(true) : void saveFlag(!flagged)}
        style={({ pressed }) => [reportStyles.iconButton, { alignItems: 'center', justifyContent: 'center', opacity: pressed || saving ? 0.72 : 1 }]}>
        <Animated.View style={{ transform: [
          { scale: flagMotion.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] }) },
          { rotate: flagMotion.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-13deg'] }) },
        ] }}>
          <ReportFlagGlyph flagged={flagged === true} />
        </Animated.View>
      </Pressable>}</View>
    </View>
    <Dialog open={choosingFlag} title="Report flag" close={() => setChoosingFlag(false)}>
      <DialogContents>
        <Button label="Flag report" onPress={() => void saveFlag(true)} />
        <Button secondary label="Remove flag" onPress={() => void saveFlag(false)} />
      </DialogContents>
    </Dialog>
    <View style={reportStyles.tabs}>
      <Segmented items={tabs} selected={reportTab} onSelect={setReportTab} />
    </View>
    {reportTab === 'Overview' ? <ScrollView key="overview" contentContainerStyle={reportStyles.body}>
      <Message {...detail} retry={detail.reload} empty={detail.data !== undefined && report === null ? 'Report metrics unavailable for your selected sources' : undefined} />
      {flag.error && <Message error={flag.error} retry={flag.reload} />}
      {report && <>
        {report.noShow ? <Text accessibilityRole="header" style={reportStyles.sectionTitle}>No show</Text> : <>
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
        </>}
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
