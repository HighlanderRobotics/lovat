import { allianceStations as stations, readScoutingAlliance, type AllianceStation } from '../../lib/api/scouting-alliance';
import { allianceCoverage, partnerAssignments, type PartnerStations } from '../../features/scouting/alliance-overlay';

import * as scouting from '../../lib/api/scouting';
import { stationCoverage } from '../../features/scouting/coverage-markers';
import { memo,useCallback,useEffect,useMemo,useState } from 'react';
import { AppState,FlatList,Pressable,StyleSheet,Text,View,type ListRenderItem } from 'react-native';
import { Image } from 'expo-image';
import { Button,Dialog,MatchCard,Message,colors,styles } from '../ui';
import { DialogContents } from '../edit';
import { type Match,type Slot } from '../../lib/api';
import { useDashboard } from '../../lib/navigation/navigation';
import { useLoad } from '../../lib/data/load';
import { coverageItems,type CoverageItem,type ShiftRange } from '../../features/scouting/coverage-groups';

export function CoverageSchedule({ current, hasFooter }: { current: boolean; hasFooter: boolean }) {
  const { event, matches, roster, scheduleState, go, profile } = useDashboard();
  const [focusedKey, setFocused] = useState<string>();
  const [showLegend, setShowLegend] = useState(false);
  const openLegend = useCallback(() => setShowLegend(true), []);
  const focused = !scheduleState.unconfirmed ? matches.find(match => match.key === focusedKey) : undefined;
  // Match rows contain the actual coverage. Shift ranges only decorate the group boundaries.
  const shifts = useLoad(current && !scheduleState.unconfirmed && matches.length ? event?.key ?? null : null, signal => scouting.listShifts<ShiftRange>(event!.key, signal));
  const canSeePartners = current && !!event && profile.role === 'SCOUTING_LEAD' && !scheduleState.unconfirmed;
  const partnerScope = canSeePartners ? profile.id + ':' + (profile.team?.team.number ?? '') + ':' + event.key : null;
  const partners = useLoad(partnerScope, signal => readScoutingAlliance(event!.key, signal), true);
  useEffect(() => {
    if (!partnerScope) return;
    const reload = () => { if (AppState.currentState === 'active') partners.reload(); };
    const timer = setInterval(reload, 30_000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') partners.reload(); });
    return () => { clearInterval(timer); subscription.remove(); };
    // reload only enqueues an update to the hook; the scope defines its request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerScope]);
  const partnerRows = useMemo(() => partnerAssignments(matches, partners.data?.partnerShifts ?? []), [matches, partners.data]);
  const coverageRows = useMemo(() => allianceCoverage(matches, partners.data?.coverage ?? []), [matches, partners.data]);
  const focusedCoverage = focused ? coverageRows.get(focused.key) : undefined;
  const focusedPartners = focused ? partnerRows.get(focused.key) : undefined;
  const showCoverage = !scheduleState.unconfirmed;
  const entries = useMemo(() => showCoverage ? coverageItems(matches, shifts.data?.data) : [],
    [showCoverage, matches, shifts.data]);
  const renderItem = useCallback<ListRenderItem<CoverageItem>>(({ item }) => item.kind === 'heading'
    ? <CoverageHeading title={item.title} openLegend={openLegend} />
    : <CoverageRow match={item.match} first={item.first} last={item.last} focus={setFocused} partnerStations={partnerRows.get(item.match.key)} submissions={coverageRows.get(item.match.key)} />, [openLegend, partnerRows, coverageRows]);
  return <>
    <FlatList testID="scouting-coverage-list" style={styles.flexText} contentContainerStyle={[matrix.list, hasFooter && matrix.listAboveFooter]}
      data={entries} keyExtractor={coverageKey} renderItem={renderItem}
      onRefresh={() => { partners.reload(); shifts.reload(); scheduleState.reload(); }} refreshing={scheduleState.loading || partners.loading}
      initialNumToRender={16} maxToRenderPerBatch={12} windowSize={3}
      ListHeaderComponent={<>
        <Message {...scheduleState} retry={scheduleState.reload}
          empty={!event ? 'Choose a tournament' : !scheduleState.loading && !matches.length ? 'Schedule not available' : undefined} />
        {shifts.error && <Message error={shifts.error} retry={shifts.reload} />}
        {scheduleState.unconfirmed && <Message empty="Scouting coverage needs a fresh schedule." />}
      </>} />
    <Dialog open={showLegend} title="How to read this table" close={() => setShowLegend(false)}>
      <DialogContents>
        <LegendRow label="No one assigned" scouters={[]} />
        <LegendRow label="Assigned, not submitted" scouters={[{ name: '', scouted: false }]} />
        <LegendRow label="One of two submitted" scouters={[{ name: '', scouted: true }, { name: '', scouted: false }]} />
        <LegendRow label="All assigned scouters submitted" scouters={[{ name: '', scouted: true }]} complete />
        {partners.data?.alliance && <View style={matrix.legendRow}><View style={matrix.legendSample}><View style={matrix.partnerDot} /></View><Text style={styles.text}>Partner assignment</Text></View>}
        <Button secondary label="Done" onPress={() => setShowLegend(false)} />
      </DialogContents>
    </Dialog>
    <Dialog open={!!focused} title={focused?.label ?? ''} close={() => setFocused(undefined)} cardOnly>
      {focused && <MatchCard match={focused} names={roster} coverage focus onPress={() => {
        setFocused(undefined);
        go({ name: 'match', key: focused.key });
      }} />}
      {(!!focusedPartners || !!focusedCoverage) && <DialogContents>
        <View style={[styles.card, { gap: 4 }]}>
          <Text style={styles.text}>{focusedCoverage
            ? stations.filter(station => focusedCoverage[station].length).length + '/6 alliance reports'
            : 'Partner assignments'}</Text>
          {stations.map(station => {
            const names = focusedPartners?.[station] ?? [];
            const reports = focusedCoverage?.[station] ?? [];
            return names.length || reports.length ? <Text key={station} style={styles.caption}>{station}: {[
              ...names.map(({ name, teamNumber }) => name + ' · ' + teamNumber),
              ...(reports.length ? ['Submitted by ' + reports.join(', ')] : []),
            ].join(' · ')}</Text> : null;
          })}
        </View>
      </DialogContents>}
    </Dialog>
  </>;
}

const markerAssets = {
  assigned: require('../../../assets/scouting/coverage-assigned.svg'),
  unassigned: require('../../../assets/scouting/coverage-unassigned.svg'),
  help: require('../../../assets/scouting/coverage-help.svg'),
};

function CoverageDots({ scouters, alliance, partner = false }: { scouters: Slot['scouters']; alliance: string; partner?: boolean }) {
  const shown = scouters.slice(0, scouters.length > 2 ? 1 : 2);
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={matrix.dots}>
    {!shown.length && !partner && <Image accessible={false} source={markerAssets.unassigned} style={matrix.dot} contentFit="contain" />}
    {shown.map((scout, i) => <Image key={i} accessible={false} source={markerAssets.assigned}
      style={[matrix.dot, scout.scouted && { backgroundColor: alliance }]} contentFit="contain" />)}
    {scouters.length > 2 && <Text numberOfLines={1} style={matrix.more}>+{scouters.length - 1}</Text>}
    {partner && <View style={matrix.partnerDot} />}
  </View>;
}

function LegendRow({ label, scouters, complete }: { label: string; scouters: Slot['scouters']; complete?: boolean }) {
  return <View style={matrix.legendRow}>
    <View style={[matrix.legendSample, complete && { backgroundColor: colors.red }]}><CoverageDots scouters={scouters} alliance={colors.red} /></View>
    <Text style={[styles.text, styles.flexText]}>{label}</Text>
  </View>;
}

const coverageKey = (item: CoverageItem) => item.key;

const CoverageHeading = memo(function CoverageHeading({ title, openLegend }: { title: string; openLegend: () => void }) {
  return <View style={[matrix.sheet, matrix.heading]}>
    <Text style={styles.text}>{title}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Coverage legend" onPress={openLegend} style={matrix.help}>
      <Image source={markerAssets.help} accessible={false} style={matrix.helpIcon} contentFit="contain" />
    </Pressable>
  </View>;
});

// Window individual matches rather than entire shifts. Dialogs remain outside the recycled rows.
const CoverageRow = memo(function CoverageRow({ match, first, last, focus, partnerStations, submissions }: {
  match: Match; first: boolean; last: boolean; focus: (key: string) => void; partnerStations?: PartnerStations; submissions?: Record<AllianceStation, number[]>;
}) {
  const matchLabel = (match.qualification ? 'Q' : 'E') + match.number;
  return <View style={[matrix.sheet, matrix.row, last && matrix.end]}>
    <Pressable accessibilityRole="button" accessibilityLabel={match.label}
      onPress={() => focus(match.key)} style={matrix.matchNumber}>
      <Text numberOfLines={1} style={matrix.label}>{matchLabel}</Text>
    </Pressable>
    {stations.map((station, i) => {
      const slot = i < 3 ? match.red[i] : match.blue[i - 3];
      const scouters = slot?.scouters ?? [];
      const state = stationCoverage(scouters, slot?.externalReports);
      const allianceTeams = submissions?.[station] ?? [];
      const complete = !!allianceTeams.length || scouters.length > 0 && scouters.every(scout => scout.scouted);
      const alliance = i < 3 ? colors.red : colors.blue;
      const partners = partnerStations?.[station];
      const submissionLabel = allianceTeams.length ? '. Alliance report submitted by ' + allianceTeams.join(', ') : '';
      const partnerLabel = partners?.length ? '. Partner: ' + partners.map(({ name, teamNumber }) => name + ', team ' + teamNumber).join('; ') : '';
      return <Pressable key={station} accessibilityRole="button" testID={match.key + '-' + station}
        accessibilityLabel={matchLabel + ', ' + station + (slot?.number ? ', team ' + slot.number : '') + ': ' + (partners?.length && !scouters.length && !slot?.externalReports ? 'Partner assigned' : state.label) + partnerLabel + submissionLabel}
        onPress={() => focus(match.key)} style={[matrix.cell, i === 0 && matrix.left, first && matrix.top,
          complete && { backgroundColor: alliance },
          i === 0 && first && matrix.topLeft, i === 5 && first && matrix.topRight,
          i === 0 && last && matrix.bottomLeft, i === 5 && last && matrix.bottomRight]}>
        <CoverageDots scouters={scouters} alliance={alliance} partner={!!partners?.length} />
      </Pressable>;
    })}
  </View>;
});

const line = '#d9d9d9';
const chipWidth = 40;
const chipHeight = 22; // Figma's 21px beta button plus the grid border.
const matrix = StyleSheet.create({
  list: { paddingHorizontal: 26, paddingTop: 10, paddingBottom: 24 },
  listAboveFooter: { paddingBottom: 64 },
  sheet: { backgroundColor: colors.panel, borderColor: colors.border, borderLeftWidth: 1, borderRightWidth: 1, paddingHorizontal: 12 },
  heading: { paddingTop: 2, minHeight: 40, borderTopWidth: 1, borderTopLeftRadius: 7, borderTopRightRadius: 7,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  end: { paddingBottom: 12, marginBottom: 10, borderBottomWidth: 1, borderBottomLeftRadius: 7, borderBottomRightRadius: 7 },
  help: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  helpIcon: { width: 18, height: 18 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  matchNumber: { width: 42, alignItems: 'center', justifyContent: 'center', paddingRight: 4 },
  label: { fontSize: 12, color: colors.text },
  cell: { flexBasis: chipWidth, flexShrink: 1, maxWidth: chipWidth, minWidth: 0, height: chipHeight, alignItems: 'center', justifyContent: 'center',
    borderRightWidth: 1, borderBottomWidth: 1, borderColor: line, backgroundColor: colors.panel, overflow: 'hidden' },
  left: { borderLeftWidth: 1 },
  top: { borderTopWidth: 1 },
  topLeft: { borderTopLeftRadius: 7 },
  topRight: { borderTopRightRadius: 7 },
  bottomLeft: { borderBottomLeftRadius: 7 },
  bottomRight: { borderBottomRightRadius: 7 },
  dots: { flexDirection: 'row', gap: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  partnerDot: { width: 9, height: 9, borderRadius: 2, borderWidth: 1.5, borderColor: colors.accent },
  more: { color: colors.text, fontSize: 9, lineHeight: 12 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendSample: { width: chipWidth, height: chipHeight, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: line, borderRadius: 4 },
});
