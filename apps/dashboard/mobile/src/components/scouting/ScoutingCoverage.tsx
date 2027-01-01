import { allianceStations as stations, type AllianceState, type AllianceStation } from '../../lib/api/scouting-alliance';
import { allianceCoverage, partnerAssignments, type PartnerStations } from '../../features/scouting/alliance-overlay';

import * as scouting from '../../lib/api/scouting';
import { stationCoverage } from '../../features/scouting/coverage-markers';
import { memo,useCallback,useMemo,useState } from 'react';
import { FlatList,Pressable,StyleSheet,Text,View,type ListRenderItem } from 'react-native';
import { Image } from 'expo-image';
import { Button,Dialog,MatchCard,Message,colors,styles } from '../ui';
import { DialogContents } from '../edit';
import { type Match,type Slot } from '../../lib/api';
import { useDashboard } from '../../lib/navigation/navigation';
import { useLoad } from '../../lib/data/load';
import { coverageItems,type CoverageItem,type ShiftRange } from '../../features/scouting/coverage-groups';
import { coverageDimensions,coverageGeometry,coverageMaxRowWidth,coverageSideWidth,coverageLabelGap } from '../../features/scouting/coverage-layout';

export function CoverageSchedule({ current, hasFooter, alliance, legendOpen, closeLegend }: { current: boolean; hasFooter: boolean; legendOpen: boolean; closeLegend: () => void; alliance: Pick<ReturnType<typeof useLoad<AllianceState>>, 'data' | 'loading' | 'reload'> }) {
  const { event, matches, roster, scheduleState, go } = useDashboard();
  const [focusedKey, setFocused] = useState<string>();
  const [listWidth, setListWidth] = useState(393);
  const { gridWidth, iconScale } = coverageGeometry(listWidth);
  const focused = !scheduleState.unconfirmed ? matches.find(match => match.key === focusedKey) : undefined;
  // Match rows contain the actual coverage. Shift ranges only decorate the group boundaries.
  const shifts = useLoad(current && !scheduleState.unconfirmed && matches.length ? event?.key ?? null : null, signal => scouting.listShifts<ShiftRange>(event!.key, signal));
  const partnerRows = useMemo(() => partnerAssignments(matches, alliance.data?.partnerShifts ?? []), [matches, alliance.data]);
  const coverageRows = useMemo(() => allianceCoverage(matches, alliance.data?.coverage ?? []), [matches, alliance.data]);
  const focusedCoverage = focused ? coverageRows.get(focused.key) : undefined;
  const focusedPartners = focused ? partnerRows.get(focused.key) : undefined;
  const showCoverage = !scheduleState.unconfirmed;
  const entries = useMemo(() => showCoverage ? coverageItems(matches, shifts.data?.data) : [],
    [showCoverage, matches, shifts.data]);
  const renderItem = useCallback<ListRenderItem<CoverageItem>>(({ item }) => item.kind === 'separator'
    ? <View testID="scouting-shift-separator" style={[matrix.separator, { width: gridWidth }]} />
    : <CoverageRow match={item.match} first={item.first} last={item.last} focus={setFocused} iconScale={iconScale}
        partnerStations={partnerRows.get(item.match.key)} submissions={coverageRows.get(item.match.key)} />, [gridWidth, iconScale, partnerRows, coverageRows]);
  return <>
    <FlatList testID="scouting-coverage-list" style={styles.flexText} contentContainerStyle={[matrix.list, hasFooter && matrix.listAboveFooter]}
      onLayout={event => setListWidth(event.nativeEvent.layout.width)}
      data={entries} keyExtractor={coverageKey} renderItem={renderItem}
      onRefresh={() => { alliance.reload(); shifts.reload(); scheduleState.reload(); }} refreshing={scheduleState.loading || alliance.loading}
      initialNumToRender={16} maxToRenderPerBatch={12} windowSize={3}
      ListHeaderComponent={<View style={matrix.header}>
        <Message {...scheduleState} retry={scheduleState.reload}
          empty={!event ? 'Choose a tournament' : !scheduleState.loading && !matches.length ? 'Schedule not available' : undefined} />
        {shifts.error && <Message error={shifts.error} retry={shifts.reload} />}
        {scheduleState.unconfirmed && <Message empty="Scouting coverage needs a fresh schedule." />}
      </View>} />
    <Dialog open={legendOpen} title="How to read this table" close={closeLegend}>
      <DialogContents>
        <LegendRow label="No one assigned" scouters={[]} />
        <LegendRow label="Assigned, not submitted" scouters={[{ name: '', scouted: false }]} />
        <LegendRow label="One of two submitted" scouters={[{ name: '', scouted: true }, { name: '', scouted: false }]} />
        <LegendRow label="All assigned scouters submitted" scouters={[{ name: '', scouted: true }]} complete />
        {alliance.data?.alliance && <View style={matrix.legendRow}><View style={matrix.legendSample}><View style={matrix.partnerDot} /></View><Text style={styles.text}>Partner assignment</Text></View>}
        <Button secondary label="Done" onPress={closeLegend} />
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

export function CoverageInfoButton({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Coverage legend" onPress={onPress} style={matrix.help}>
    <Image source={markerAssets.help} accessible={false} style={matrix.helpIcon} contentFit="contain" />
  </Pressable>;
}

function CoverageDots({ scouters, alliance, partner = false, scale = 1 }: {
  scouters: Slot['scouters']; alliance: string; partner?: boolean; scale?: number;
}) {
  const shown = scouters.slice(0, scouters.length > 2 ? 1 : 2);
  const circle = { width: 12 * scale, height: 12 * scale, borderRadius: 6 * scale };
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={matrix.dots}>
    {!shown.length && !partner && <Image accessible={false} source={markerAssets.unassigned} style={circle} contentFit="contain" />}
    {shown.map((scout, i) => <Image key={i} accessible={false} source={markerAssets.assigned}
      style={[circle, scout.scouted && { backgroundColor: alliance }]} contentFit="contain" />)}
    {scouters.length > 2 && <Text numberOfLines={1} style={[matrix.more, { fontSize: 9 * scale, lineHeight: 12 * scale }]}>+{scouters.length - 1}</Text>}
    {partner && <View style={[matrix.partnerDot, { width: 9 * scale, height: 9 * scale }]} />}
  </View>;
}

function LegendRow({ label, scouters, complete }: { label: string; scouters: Slot['scouters']; complete?: boolean }) {
  return <View style={matrix.legendRow}>
    <View style={[matrix.legendSample, complete && { backgroundColor: colors.red }]}><CoverageDots scouters={scouters} alliance={colors.red} /></View>
    <Text style={[styles.text, styles.flexText]}>{label}</Text>
  </View>;
}

const coverageKey = (item: CoverageItem) => item.key;

// Window individual matches rather than entire shifts. Dialogs remain outside the recycled rows.
const CoverageRow = memo(function CoverageRow({ match, first, last, focus, iconScale, partnerStations, submissions }: {
  match: Match; first: boolean; last: boolean; focus: (key: string) => void; iconScale: number; partnerStations?: PartnerStations; submissions?: Record<AllianceStation, number[]>;
}) {
  const matchLabel = (match.qualification ? 'Q' : 'E') + match.number;
  const renderStation = (station: AllianceStation, index: number) => {
    const side = index < 3 ? 'red' : 'blue';
    const slot = match[side][index % 3];
    const rightEdge = index === stations.length - 1;
    const scouters = slot?.scouters ?? [];
    const state = stationCoverage(scouters, slot?.externalReports);
    const allianceTeams = submissions?.[station] ?? [];
    const complete = !!allianceTeams.length || scouters.length > 0 && scouters.every(scout => scout.scouted);
    const alliance = colors[side];
    const partners = partnerStations?.[station];
    const submissionLabel = allianceTeams.length ? '. Alliance report submitted by ' + allianceTeams.join(', ') : '';
    const partnerLabel = partners?.length ? '. Partner: ' + partners.map(({ name, teamNumber }) => name + ', team ' + teamNumber).join('; ') : '';
    return <Pressable key={station} accessibilityRole="button" testID={match.key + '-' + station}
      accessibilityLabel={matchLabel + ', ' + station + (slot?.number ? ', team ' + slot.number : '') + ': ' + (partners?.length && !scouters.length && !slot?.externalReports ? 'Partner assigned' : state.label) + partnerLabel + submissionLabel}
      onPress={() => focus(match.key)} style={[matrix.cell, index === 0 && matrix.left, first && matrix.top, complete && { backgroundColor: alliance },
        first && index === 0 && matrix.topLeft, first && rightEdge && matrix.topRight,
        last && index === 0 && matrix.bottomLeft, last && rightEdge && matrix.bottomRight]}>
      <CoverageDots scouters={scouters} alliance={alliance} partner={!!partners?.length} scale={iconScale} />
    </Pressable>;
  };
  return <View testID={'scouting-coverage-row-' + match.key} style={matrix.row}>
    <Pressable accessibilityRole="button" accessibilityLabel={match.label}
      onPress={() => focus(match.key)} style={matrix.matchNumber}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={matrix.label}>{matchLabel}</Text>
    </Pressable>
    {stations.map(renderStation)}
    <View accessible={false} pointerEvents="none" style={matrix.trailingGutter} />
  </View>;
});

const gridLine = 'rgba(255, 255, 255, 0.12)';
const stroke = StyleSheet.hairlineWidth;
const { chipWidth: figmaChipWidth, chipHeight, inset: gridInset } = coverageDimensions;
const matrix = StyleSheet.create({
  list: { paddingTop: 4, paddingBottom: 24 },
  header: { paddingHorizontal: gridInset },
  listAboveFooter: { paddingBottom: 64 },
  separator: { alignSelf: 'center', height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 14 },
  help: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  helpIcon: { width: 18, height: 18 },
  row: { width: '100%', maxWidth: coverageMaxRowWidth, alignSelf: 'center', flexDirection: 'row', alignItems: 'center' },
  trailingGutter: { width: coverageSideWidth, flexShrink: 0 },
  matchNumber: { width: coverageSideWidth - coverageLabelGap, marginRight: coverageLabelGap, flexShrink: 0, alignItems: 'flex-end', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '500', color: colors.text },
  cell: { flexGrow: 1, flexBasis: 0, minWidth: 0, aspectRatio: figmaChipWidth / chipHeight, alignItems: 'center', justifyContent: 'center',
    borderRightWidth: stroke, borderBottomWidth: stroke, borderColor: gridLine, backgroundColor: colors.panel, overflow: 'hidden' },
  left: { borderLeftWidth: stroke },
  top: { borderTopWidth: stroke },
  topLeft: { borderTopLeftRadius: 7 },
  topRight: { borderTopRightRadius: 7 },
  bottomLeft: { borderBottomLeftRadius: 7 },
  bottomRight: { borderBottomRightRadius: 7 },
  dots: { flexDirection: 'row', gap: 1, alignItems: 'center', justifyContent: 'center' },
  partnerDot: { width: 9, height: 9, borderRadius: 2, borderWidth: 1, borderColor: colors.accent },
  more: { color: colors.text, fontSize: 9, lineHeight: 12 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendSample: { width: figmaChipWidth, height: chipHeight, alignItems: 'center', justifyContent: 'center', borderWidth: stroke, borderColor: gridLine, borderRadius: 4 },
});
