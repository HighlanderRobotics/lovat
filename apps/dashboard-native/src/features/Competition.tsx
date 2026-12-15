import { useRef, useState, useLayoutEffect, useMemo, type ComponentRef } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { Button, Dialog, Icon, IconButton, MatchCard, Message, Page, Row, Search, Segmented, TeamLogo, colors, styles } from '../components/ui';
import { reportMatchLabel } from './report-match-label';
import { request, workspace, type Match } from '../lib/api';
import { useLoad } from '../lib/load';
import { teamSearch, useDashboard } from '../lib/navigation';
import { TeamRow } from './Home';
import { DialogContents } from '../components/edit';
import { TeamTint } from '../components/TeamTint';
import { TeamFormResponses } from './TeamForms';
import type { Form } from './form-model';
import { breakdownName, breakdownSegments, lookupMetricGroups, segmentName, type MetricValue } from './lookup-metrics';
import { useMetricRanks } from './useMetricRanks';
import { robotPhoto } from './robot-photos';
import { PostMatchReview } from './PostMatchReview';
import { MatchDetailScoreboard } from './MatchDetailScoreboard';
import { knownOfficialScore } from './match-detail-scoreboard';
import { useMatchPrediction } from './useMatchPrediction';
import { useQualificationForecast } from './useQualificationForecast';
import { qualificationRecord, qualificationScores, type QualificationRecordRow } from './qualification-scores';
import { QualificationScoreChart } from './QualificationScoreChart';
import { includesScheduleMatch, type ScheduleFilter } from './match-level';
import { filterSchedule, matchHasTeam } from './schedule-filter';

const format = (n: number | null | undefined) => n == null ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: 1 });
const title = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/^./, char => char.toUpperCase());
const matchLabel = (key: string) => key.split('_')[1]?.toUpperCase() ?? key;
const scoped = (event: string | undefined) => event ? '?' + new URLSearchParams({ tournamentKey: event }) : '';

export function Schedule({ team }: { team?: number }) {
  const { matches, roster, scheduleState, go, back, event } = useDashboard();
  const [filter, setFilter] = useState<ScheduleFilter>('All');
  const [query, setQuery] = useState('');
  const list = useRef<FlatList<Match>>(null);
  const rows = useMemo(() => filterSchedule(matches, filter, query, team), [matches, filter, query, team]);
  return <Page title={team ? "Match Schedule · " + team : "Match Schedule"} back={back} horizontalInset={26} scroll={false}
    action={event ? scheduleState.loading ? <ActivityIndicator accessibilityLabel="Refreshing match schedule" color={colors.accent} />
      : <IconButton label="Refresh match schedule" icon="Refresh" onPress={scheduleState.reload} /> : undefined}
    sticky={<>
      <Search value={query} onChange={value => {
        list.current?.scrollToOffset({ offset: 0, animated: false });
        setQuery(value);
      }} placeholder="Search matches" />
      <Segmented items={['All', 'Qualifiers', 'Eliminations']} selected={filter} onSelect={value => {
        list.current?.scrollToOffset({ offset: 0, animated: false });
        setFilter(value as ScheduleFilter);
      }} />
    </>}>
    <FlatList ref={list} testID="match-schedule-list" style={{ flex: 1 }}
      data={rows} keyExtractor={match => match.key} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5}
      // Keep variable-height coverage rows measured; do not guess a fixed card height.
      contentContainerStyle={[styles.body, { paddingTop: 0, gap: 0 }]} keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      refreshControl={<RefreshControl refreshing={scheduleState.loading && !!matches.length} onRefresh={scheduleState.reload} tintColor={colors.accent} />}
      ListHeaderComponent={<Message {...scheduleState} loading={scheduleState.loading && !matches.length} retry={scheduleState.reload}
        empty={!scheduleState.loading && !rows.length ? event ? 'No matching matches' : 'Choose a tournament' : undefined} />}
      ItemSeparatorComponent={ScheduleSeparator}
      renderItem={({ item }) => <MatchCard coverage={!scheduleState.unconfirmed} match={item} names={roster} onPress={() => go({ name: 'match', key: item.key })} />}
    />
  </Page>;
}

function ScheduleSeparator() { return <View style={{ height: 10 }} />; }

type Qualified = QualificationRecordRow & { rank: number | null };
const rankingModes = ['Official Rank', 'Average Score', 'Record'];
export function Rankings() {
  const { back, roster, standings, rankingsState, event, go } = useDashboard();
  const [mode, setMode] = useState(rankingModes[0]);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const official = mode === rankingModes[0];
  const extras = useLoad(event && !official ? event.key + ':' + mode : null, signal => request<Qualified[]>(
    '/v1/analysis/tournament/' + event!.key + (mode === rankingModes[1] ? '/average-score' : '/record'), { signal }));
  const allowed = new Set(teamSearch(roster.values(), query).map(team => team.number));
  const list = official ? standings.map(row => ({ number: row.number, rank: row.rank, detail: row.rankingPoints == null ? undefined : format(row.rankingPoints) + ' RP' + (row.matchesPlayed == null ? '' : ' / ' + row.matchesPlayed + ' QM') }))
    : (extras.data ?? []).map(row => ({ number: row.teamNumber, rank: row.rank, detail: mode === rankingModes[1] ? format(row.value) : qualificationRecord(row) }));
  const state = official ? rankingsState : extras;
  const filtered = list.filter(row => !query.trim() || allowed.has(row.number) || String(row.number).includes(query.trim()));
  return <Page title="Teams" back={back}
    wideActions action={<View style={{ flexDirection: 'row' }}>
      <IconButton label="Favorite Teams" icon="Favorite" onPress={() => go({ name: 'favorites' })} />
      <IconButton label={searching ? 'Close team search' : 'Search teams'} icon={searching ? 'Close' : 'Search'}
        onPress={() => { setSearching(!searching); setQuery(''); }} />
    </View>}>
    <Segmented items={rankingModes} selected={mode} onSelect={setMode} />
    {searching && <Search value={query} onChange={setQuery} placeholder="Search teams" autoFocus />}
    <Message {...state} retry={state.reload} empty={!state.loading && !filtered.length ? query.trim() ? 'No matching teams' : 'No rankings available' : undefined} />
    {filtered.map(row => {
      const team = roster.get(row.number) ?? { number: row.number, name: '' };
      return <Pressable key={row.number} accessibilityRole="button" onPress={() => go({ name: 'team', number: row.number })}
        style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 6, minHeight: 52 }]}>
        <TeamLogo team={team} />
        <View style={styles.flexText}>
          <Text style={styles.text} numberOfLines={1}>{team.number}{team.name ? ' - ' + team.name : ''} ›</Text>
          {!!row.detail && <Text style={styles.caption}>{row.detail}</Text>}
        </View>
        <Text style={[styles.section, { width: 39, textAlign: 'center', fontSize: 23 }]}>{row.rank ?? '—'}</Text>
      </Pressable>;
    })}
  </Page>;
}

type ReportSummary = { uuid: string; scouter?: { name?: string; sourceTeamNumber?: number }; startTime?: string; fuelScored?: number };
export function MatchPage({ matchKey }: { matchKey: string }) {
  const { matches, roster, standings, profile, go, back } = useDashboard();
  const match = matches.find(item => item.key === matchKey);
  const prediction = useMatchPrediction(match);
  const pre = match?.phase !== 'Completed' && knownOfficialScore(match?.scores?.red?.score) === null && knownOfficialScore(match?.scores?.blue?.score) === null;
  const [color, setColor] = useState<'Red' | 'Blue'>('Red');
  const alliance = color === 'Red' ? 'red' : 'blue';
  const slots = match?.[alliance] ?? [];
  const [selections, setSelections] = useState<Partial<Record<'Red' | 'Blue', number>>>({});
  const selected = selections[color] ?? slots[0]?.number;
  const slot = slots.findIndex(team => team.number === selected);
  const reportKey = slot === -1 || pre ? null : matchKey + '_' + (alliance === 'red' ? slot : slot + 3);
  const reports = useLoad(reportKey, signal => request<ReportSummary[]>('/v1/analysis/scoutreports/match/' + reportKey, { signal }));
  const own = profile.team?.team.number;
  const ownMatch = match && own != null && matchHasTeam(match, own);
  const forecast = useQualificationForecast(match?.qualification && pre ? match.key.split('_')[0] : undefined);
  return <Page title={match?.label ?? matchLabel(matchKey)} back={back} horizontalInset={26}
    sticky={match ? <>
      <MatchDetailScoreboard match={match} estimate={prediction.data} loading={prediction.loading} />
      <Segmented items={['Red', 'Blue']} selected={color} onSelect={value => setColor(value === 'Red' ? 'Red' : 'Blue')} />
    </> : undefined}>
    {match && <>
      {pre ? <>
        {prediction.error && <Message {...prediction} retry={prediction.reload} />}
        <Text style={styles.section}>Predicted Fuel</Text>
        {slots.map(team => {
          const value = prediction.data?.teams[alliance].find(row => row.team === team.number);
          const role = ['Cycling', 'Scoring', 'Feeding', 'Defending', 'Immobile'][value?.role ?? -1];
          return <Row key={team.number} card title={String(team.number)} subtitle={[roster.get(team.number)?.name, role].filter(Boolean).join(' · ')}
            detail={format(value?.fuelScored)} onPress={() => go({ name: 'team', number: team.number })} />;
        })}
        {match.qualification && <>
          <Text style={styles.section}>Tournament forecast</Text>
          <Message {...forecast} retry={forecast.reload} empty={forecast.data && !forecast.data.length ? 'No ranking forecast available' : undefined} />
          {slots.map(team => {
            const before = standings.find(row => row.number === team.number)?.rank;
            const after = forecast.data?.find(row => row.teamNumber === team.number)?.rank;
            return <Row key={team.number} card title={String(team.number)} subtitle={roster.get(team.number)?.name}
              detail={(before == null ? '—' : '#' + before) + ' → ' + (after == null ? '—' : '#' + after)}
              onPress={() => go({ name: 'team', number: team.number })} />;
          })}
        </>}
      </> : <>
        <Segmented items={slots.map(team => String(team.number))} selected={String(selected ?? '')} onSelect={value => setSelections({ ...selections, [color]: Number(value) })} />
        {selected != null && <Row card title={String(selected)} subtitle={roster.get(selected)?.name} onPress={() => go({ name: 'team', number: selected })} />}
        <Text style={styles.section}>Scouting Reports</Text>
        <Message {...reports} retry={reports.reload} empty={reports.data && !reports.data.length ? 'No scouting reports' : undefined} />
        {reports.data?.map(report => <Row key={report.uuid} card title={report.scouter?.name ?? 'Scouting Report'}
          subtitle={report.scouter?.sourceTeamNumber ? String(report.scouter.sourceTeamNumber) : undefined}
          detail={report.fuelScored == null ? undefined : format(report.fuelScored)}
          onPress={() => go({ name: 'report', id: report.uuid, team: selected!, attribution: report.scouter?.name, matchLabel: reportMatchLabel(matchKey) })} />)}
        {match.phase === 'Completed' && <PostMatchReview key={match.key + ':' + alliance} match={match} side={alliance} roster={roster} viewerTeam={own} />}
      </>}
      {ownMatch && <Button label="Match Strategy" secondary onPress={() => go({ name: 'match-strategy', key: matchKey })} />}
    </>}
    {!match && <Message empty="Match unavailable" />}
  </Page>;
}

export { ScoutReportDetail as Report } from './ScoutReportDetail';

type Stats = { rawLovatScore?: number; opr?: number; averageTotal?: number; averageAuto?: number; averageTeleop?: number };
type Note = { uuid?: string; match: string; tournamentName?: string; sourceTeam?: number; scouterName?: string; notes?: string; robotBrokeDescription?: string };
function noteMatchLabel(key: string) {
  const qual = /^qm(\d+)$/i.exec(matchLabel(key));
  return qual ? 'Qualification ' + qual[1] : matchLabel(key);
}
const teamTabs = ['Overview', 'Data', 'Matches'];
const detailTabs = ['Metrics', 'Breakdowns', 'Notes'];
export function TeamPage({ number }: { number: number }) {
  const { event, roster, standings, matches, favorites, toggleFavorite, go, back } = useDashboard();
  const [tab, setTab] = useState(teamTabs[0]);
  const [dataTab, setDataTab] = useState(detailTabs[0]);
  const [closedNoteEvents, setClosedNoteEvents] = useState<ReadonlySet<string>>(() => new Set());
  const [formId, setFormId] = useState<string>();
  const [sourceOpen, setSourceOpen] = useState(false);
  const [brokenPhoto, setBrokenPhoto] = useState<string>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const position = useRef<Record<string, number>>({});
  const previous = useRef(tab);
  useLayoutEffect(() => {
    if (previous.current === tab) return;
    previous.current = tab;
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y: position.current[tab] ?? 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const forms = useLoad(tab === 'Data' ? 'teamForms' : null, signal => workspace<Form>('forms', signal));
  const path = '/v1/analysis/';
  const supported = !event || event.key.startsWith('2026');
  const scope = scoped(supported ? event?.key : undefined);
  const teamMatches = useMemo(() => matches.filter(match => matchHasTeam(match, number)), [matches, number]);
  const chartScores = useMemo(() => qualificationScores(teamMatches, number), [teamMatches, number]);
  const eventKey = event?.key;
  const visibleForms = useMemo(() => (forms.data ?? []).map(({ value }) => ({ id: value.id, name: value.name, responses: value.responses.filter(response => {
    if (response.voided) return false;
    if (response.match && eventKey && !response.match.startsWith(eventKey + '_')) return false;
    if (response.team === number) return true;
    return response.alliance && teamMatches.some(match => match.key === response.match && match[response.alliance!].some(slot => slot.number === number));
  }) })), [forms.data, eventKey, number, teamMatches]);
  const selectedForm = visibleForms.find(form => form.id === formId);
  const waitingForForm = !!formId && forms.loading;
  const readData = supported && tab === 'Data' && !selectedForm && !waitingForForm;
  const stats = useLoad(event && supported ? number + scope : null, signal => request<Stats>(path + 'overview/team/' + number + scope, { signal }));
  const categories = useLoad(readData && dataTab === 'Metrics' ? number + scope : null, signal => request<unknown>(path + 'category/team/' + number + scope, { signal }));
  const breakdown = useLoad(readData && dataTab === 'Breakdowns' ? number + scope : null, signal => request<Record<string, Record<string, number | null>> | string>(path + 'breakdown/team/' + number + scope, { signal }));
  const notes = useLoad(readData && dataTab === 'Notes' ? number + scope : null, signal => request<Note[]>(path + 'notes/team/' + number + scope, { signal }));
  const metricIds = useMemo(() => lookupMetricGroups(categories.data, '2026', number).flatMap(group => group.items.map(item => item.id)), [categories.data, number]);
  const metricRanks = useMetricRanks(event?.key, metricIds);
  const metricGroups = useMemo(() => lookupMetricGroups(categories.data, '2026', number, metricRanks.data), [categories.data, number, metricRanks.data]);
  const record = useLoad(event ? event.key + ':' + number : null, async signal => {
    const rows = await request<Qualified[]>('/v1/analysis/tournament/' + encodeURIComponent(event!.key) + '/record', { signal });
    return qualificationRecord(rows.find(row => row.teamNumber === number));
  });
  const photoKey = event?.key + ':' + number;
  const photo = brokenPhoto !== photoKey ? robotPhoto(event?.key, number) : undefined;
  const team = roster.get(number) ?? { number, name: '' };
  const rank = standings.find(row => row.number === number)?.rank;
  const noteGroups = useMemo(() => {
    const groups = new Map<string, { label: string; rows: Note[] }>();
    for (const row of notes.data ?? []) {
      if (!row.notes?.trim() && !row.robotBrokeDescription?.trim()) continue;
      const key = row.match.split('_')[0] || row.tournamentName || 'other';
      const label = row.tournamentName || (key === eventKey ? event?.name : undefined) || key.toUpperCase();
      const group = groups.get(key);
      if (group) group.rows.push(row);
      else groups.set(key, { label, rows: [row] });
    }
    return groups;
  }, [notes.data, eventKey, event?.name]);
  const favorite = favorites.includes(number);
  return <Page title="Team Lookup" back={back}
    scrollProps={{ ref: scroll, scrollEventThrottle: 16, onScroll: event => { position.current[tab] = event.nativeEvent.contentOffset.y; } }}
    scrollHeader={tab === 'Overview' && photo ? <Image source={photo} contentFit="cover" accessibilityLabel={'Team ' + number + ' robot'}
      style={{ aspectRatio: 341 / 212, width: '100%', borderRadius: 10 }} onError={() => setBrokenPhoto(photoKey)} /> : undefined}
    scrollSticky={<>
    <View testID={'team-lookup-identity-' + number} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <TeamLogo team={team} />
      <View style={styles.flexText}>
        <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
          <Text style={[styles.section, { fontSize: 27, lineHeight: 34 }]}>{number}</Text>
          <Pressable hitSlop={{ top: 9, bottom: 4, left: 3, right: 12 }} accessibilityRole="button"
            accessibilityLabel={favorite ? 'Remove favorite' : 'Favorite team'} accessibilityState={{ selected: favorite }}
            onPress={() => toggleFavorite(number)} style={{ height: 34, width: 28, justifyContent: 'center', alignItems: 'flex-start' }}>
            <Icon name="Favorite" size={20} color={favorite ? colors.accent : colors.text} />
          </Pressable>
        </View>
        <Text style={styles.caption} numberOfLines={1}>{team.name}</Text>
      </View>
      {(rank != null || record.data) && <View>
        {rank != null && <Text style={styles.section}>#{rank}</Text>}
        {record.data && <Text style={styles.caption}>{record.data}</Text>}
      </View>}
    </View>
    <Segmented items={teamTabs} selected={tab} onSelect={setTab} />
    {tab === 'Data' && <>
      <Row card title={selectedForm ? selectedForm.name + ' (' + selectedForm.responses.length + ' ' + (selectedForm.responses.length === 1 ? 'report' : 'reports') + ')' : 'Lovat Match Scouting'}
        onPress={() => setSourceOpen(true)} />
      {!selectedForm && !waitingForForm && <Segmented items={detailTabs} selected={dataTab} onSelect={setDataTab} />}
    </>}
  </>}>
    <View style={{ display: tab === 'Overview' ? 'flex' : 'none', gap: 8 }}>
      <Message {...stats} retry={stats.reload} />
      {!!stats.data && <>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <StatTile label="Lovat" value={stats.data.rawLovatScore} />
          <StatTile label="OPR" value={stats.data.opr} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <StatTile label="Average Total" value={stats.data.averageTotal} />
          <StatTile label="Average Auto" value={stats.data.averageAuto} />
          <StatTile label="Average Tele" value={stats.data.averageTeleop} />
        </View>
      </>}
      {supported ? <ScoreHistory number={number} scope={scope} /> : <Message empty="Analysis is unavailable for this season" />}
      <QualificationScoreChart key={number + scope} scores={chartScores} />
    </View>
    <View style={{ display: tab === 'Data' ? 'flex' : 'none', gap: 8 }}>
      {waitingForForm ? <Message loading /> : selectedForm ? <TeamFormResponses key={selectedForm.id} responses={selectedForm.responses} /> : !supported ? <Message empty="Analysis is unavailable for this season" /> : <>
      {dataTab === 'Metrics' && <>
        <Message {...categories} loading={categories.loading || metricRanks.loading} retry={categories.reload}
          empty={!categories.loading && !metricRanks.loading && !metricGroups.length ? 'No metrics available' : undefined} />
        {!metricRanks.loading && metricGroups.map(group => <View key={group.label} style={{ gap: 7 }}>
          <Text style={styles.section}>{group.label}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {group.items.map(item => <MetricTile key={item.id} item={item} rank={metricRanks.data?.[item.id]?.find(row => row.team === number)?.rank}
              open={() => go({ name: 'metric', path: item.id, number, groupLabel: group.label, siblings: group.items.map(({ id, label }) => ({ id, label })) })} />)}
          </View>
        </View>)}
      </>}
      {dataTab === 'Breakdowns' && <>
        <Message {...breakdown} retry={breakdown.reload}
          empty={typeof breakdown.data === 'string' || (breakdown.data && !Object.values(breakdown.data).some(value => typeof value === 'object' && value && breakdownSegments(value).length)) ? 'No breakdowns available' : undefined} />
        {breakdown.data && typeof breakdown.data === 'object' && Object.entries(breakdown.data).map(([key, values]) => {
          const segments = values && typeof values === 'object' ? breakdownSegments(values) : [];
          if (!segments.length) return null;
          return <Pressable key={key} accessibilityRole="button" style={[styles.card, { paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden' }]}
            onPress={() => go({ name: 'breakdown', path: key, number })}>
            <View style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10 }}>
              <Text style={styles.text}>{breakdownName(key)}</Text><Icon name="Chevron" color={colors.secondary} />
            </View>
            <BreakdownBar segments={segments} />
          </Pressable>;
        })}
      </>}
      {dataTab === 'Notes' && <>
        <Message {...notes} retry={notes.reload} empty={notes.data && !noteGroups.size ? 'No notes' : undefined} />
        {[...noteGroups].map(([key, group]) => {
          const expanded = !closedNoteEvents.has(key);
          return <View key={key} style={{ gap: 9, marginBottom: 6 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
              onPress={() => setClosedNoteEvents(previous => {
                const next = new Set(previous);
                if (next.has(key)) next.delete(key);
                else next.add(key);
                return next;
              })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 }}>
              <Text style={[styles.section, { flexShrink: 1 }]}>{group.label}</Text>
              <Icon name={expanded ? 'Expand' : 'Next'} size={16} color={colors.secondary} />
            </Pressable>
            {expanded && group.rows.map((note, index) => {
              const body = <View style={[styles.flexText, { gap: 4 }]}>
                {!!note.notes?.trim() && <Text style={[styles.text, { lineHeight: 20 }]}>{note.notes}</Text>}
                {!!note.robotBrokeDescription?.trim() && <Text style={[styles.text, { lineHeight: 20 }]}>{note.robotBrokeDescription}</Text>}
                <Text style={styles.caption}>{[note.scouterName ?? (note.sourceTeam ? note.sourceTeam + ' Scout' : ''), noteMatchLabel(note.match)].filter(Boolean).join(' • ')}</Text>
              </View>;
              const card = [styles.card, { minHeight: 64, padding: 12, flexDirection: 'row' as const, alignItems: 'center' as const }];
              return note.uuid ? <Pressable key={note.uuid} style={card} accessibilityRole="button"
                onPress={() => go({ name: 'report', id: note.uuid!, team: number, attribution: note.scouterName, matchLabel: reportMatchLabel(note.match) })}>
                {body}<Icon name="Next" size={16} color={colors.secondary} />
              </Pressable> : <View key={note.match + ':' + index} style={card}>{body}</View>;
            })}
          </View>;
        })}
      </>}
      </>}
      <Dialog open={sourceOpen} title="Data Source" close={() => setSourceOpen(false)}>
        <DialogContents>
          <Row card title="Lovat Match Scouting" detail={!selectedForm ? '✓' : undefined} onPress={() => { setFormId(undefined); setSourceOpen(false); }} />
          <Message {...forms} retry={forms.reload} />
          {visibleForms.map(form => <Row key={form.id} card title={form.name} detail={formId === form.id ? '✓' : String(form.responses.length)}
            onPress={() => { setFormId(form.id); setSourceOpen(false); }} />)}
        </DialogContents>
      </Dialog>
    </View>
    <View style={{ display: tab === 'Matches' ? 'flex' : 'none', gap: 8 }}>
      {teamMatches.map(match => <MatchCard key={match.key} names={roster} match={match} onPress={() => go({ name: 'match', key: match.key })} />)}
      {!teamMatches.length && <Message empty="No matches" />}
    </View>
  </Page>;
}

function MetricTile({ item, rank, open }: { item: MetricValue; rank?: number; open: () => void }) {
  return <Pressable accessibilityRole="button" style={[styles.card, { minWidth: '29%', minHeight: 64, paddingVertical: 8, alignItems: 'center', flexGrow: 1 }]} onPress={open}>
    <Text style={styles.text}>{format(item.value) + (item.unit ?? '')}
      {!!rank && <Text style={[styles.caption, { color: colors.accent }]}>  #{rank}</Text>}
    </Text>
    <Text style={[styles.caption, { textAlign: 'center' }]}>{item.label}</Text>
  </Pressable>;
}
function StatTile({ label, value, rank, signed, onRankPress }: {
  label: string; value?: number | null; rank?: number; signed?: boolean; onRankPress?: () => void;
}) {
  const card = [styles.card, { flex: 1, alignItems: 'center' as const, paddingHorizontal: 5 }];
  const amount = (signed && value != null && value > 0 ? '+' : '') + format(value);
  const content = <>
    <Text style={styles.section}>{amount}{rank != null && <Text style={[styles.caption, { color: colors.accent }]}>  #{rank}</Text>}</Text>
    <Text style={[styles.caption, { textAlign: 'center' }]}>{label}</Text>
  </>;
  return onRankPress && rank != null
    ? <Pressable style={card} accessibilityRole="button" accessibilityLabel={'Tournament rankings, team rank ' + rank + ', ' + amount}
      onPress={onRankPress}>{content}</Pressable>
    : <View style={card}>{content}</View>;
}

const chartTracks = [
  { path: 'totalPoints', label: 'Total', color: '#b59aff' },
  { path: 'teleopPoints', label: 'Tele', color: '#f7b95c' },
  { path: 'autoPoints', label: 'Auto', color: '#79d2d5' },
];
function ScoreHistory({ number, scope }: { number: number; scope: string }) {
  const history = useLoad(number + scope, async signal => {
    const results = await Promise.allSettled(chartTracks.map(track => request<MetricDetail>(
      '/v1/analysis/metric/' + track.path + '/team/' + number + scope, { signal })));
    if (results.every(entry => entry.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason;
    return results.map(entry => {
      const matchValues = new Map<string, number[]>();
      if (entry.status !== 'fulfilled') return matchValues;
      for (const row of entry.value.array ?? []) {
        if (row.dataPoint == null || !Number.isFinite(row.dataPoint)) continue;
        const match = row.match.split('_').slice(0, 2).join('_');
        const points = matchValues.get(match) ?? [];
        points.push(row.dataPoint);
        matchValues.set(match, points);
      }
      return matchValues;
    });
  });
  const values = history.data ?? [];
  const matches = [...new Set(values.flatMap(track => [...track.keys()]))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).slice(-8);
  const means = values.map(track => matches.map(match => {
    const points = track.get(match);
    return points?.length ? points.reduce((sum, point) => sum + point, 0) / points.length : null;
  }));
  const maximum = Math.max(3, ...means.flatMap(track => track.filter((value): value is number => value != null)));
  const ticks = 3;
  const round = Math.pow(10, Math.floor(Math.log10(maximum / ticks)));
  const step = Math.ceil(maximum / ticks / round) * round;
  const height = 204;
  const top = 14;
  const left = 29;
  const plotWidth = 239;
  const x = (index: number) => left + index * plotWidth / Math.max(1, matches.length - 1);
  const y = (value: number) => top + height - value * height / (step * ticks);
  return <View style={styles.chartCard}>
    <Text style={styles.chartTitle}>Match Scores</Text>
    <Message {...history} retry={history.reload} empty={history.data && !matches.length ? 'No match scores' : undefined} />
    {matches.length > 0 && <View style={styles.chartCanvas} testID="match-score-chart"><Svg width="100%" height="100%" viewBox="0 0 320 242" accessibilityLabel="Total, teleop, and autonomous match scores">
      {Array.from({ length: ticks + 1 }, (_, i) => i * step).map(value => <G key={value}>
        <Line x1={left} x2={left + plotWidth} y1={y(value)} y2={y(value)} stroke={colors.border} strokeWidth={0.6} />
        <SvgText x={left - 7} y={y(value) + 4} fill={colors.secondary} textAnchor="end" fontSize={10}>{format(value)}</SvgText>
      </G>)}
      {matches.map((match, index) => <SvgText key={match} x={x(index)} y={top + height + 13} fill={colors.secondary}
        textAnchor="middle" fontSize={10}>{noteMatchLabel(match).replace('Qualification ', 'Q')}</SvgText>)}
      {means.map((track, index) => {
        const { label, color } = chartTracks[index];
        const segments: [number, number][][] = [];
        let segment: [number, number][] = [];
        track.forEach((value, position) => {
          if (value != null) segment.push([x(position), y(value)]);
          else if (segment.length) { segments.push(segment); segment = []; }
        });
        if (segment.length) segments.push(segment);
        const final = segments.at(-1)?.at(-1);
        return <G key={label}>
          {segments.map((segment, i) => segment.length === 1
            ? <Circle key={i} cx={segment[0][0]} cy={segment[0][1]} r={2} fill={color} />
            : <Polyline key={i} points={segment.map(point => point.join(',')).join(' ')} stroke={color} strokeWidth={1.5}
              strokeDasharray={index === 0 ? undefined : '4 3'} fill="none" />)}
          {final && <SvgText x={left + plotWidth + 8} y={final[1] + 3} fill={colors.text} fontSize={11}>{label}</SvgText>}
        </G>;
      })}
    </Svg></View>}
  </View>;
}

function BreakdownBar({ segments }: { segments: ReturnType<typeof breakdownSegments> }) {
  const primary = segments.reduce((best, item) => best == null || item.percent > best.percent ? item : best, undefined as typeof segments[number] | undefined);
  const minSegment = Math.min(19, 86 / Math.max(1, segments.length));
  return <View testID="breakdown-track" style={{ flexDirection: 'row', backgroundColor: colors.panel, gap: 1 }}>
    {segments.map(item => {
      const highlight = item.id === primary?.id;
      return <View key={item.id} accessibilityLabel={item.label + ' ' + format(item.percent) + '%'}
        style={{ flexGrow: Math.max(1, item.percent - minSegment), flexBasis: `${minSegment}%`, minWidth: 0, paddingHorizontal: segments.length > 4 ? 4 : 6, paddingVertical: 7,
          minHeight: 50, backgroundColor: highlight ? colors.accent : colors.border }}>
        <Text numberOfLines={1} style={{ color: highlight ? '#21142e' : colors.text, fontSize: 14, lineHeight: 18, fontWeight: '500' }}>{Math.round(item.percent)}%</Text>
        <Text style={{ color: highlight ? '#21142e' : colors.text, fontSize: 12, lineHeight: 16 }} numberOfLines={1}>{item.label}</Text>
      </View>;
    })}
  </View>;
}
type MetricDetail = { result?: number; all?: number; difference?: number; array?: { uuid?: string; match: string; tournamentName?: string; dataPoint: number | null }[] };
type BreakdownDetail = { uuid?: string; key: string; tournamentName?: string; breakdown: string; scouter?: string };
export function AnalysisDetail({ number, path, kind, groupLabel, siblings }: {
  number: number; path: string; kind: 'metric' | 'breakdown'; groupLabel?: string; siblings?: { id: string; label: string }[];
}) {
  const { back, go, event, matches, roster } = useDashboard();
  const [selected, select] = useState(path);
  const [rankDialogKey, setRankDialogKey] = useState<string>();
  const [reportMatch, setReportMatch] = useState<string>();
  const scope = scoped(event?.key);
  const metric = useLoad(kind === 'metric' ? selected + scope : null, signal => request<MetricDetail>(
    '/v1/analysis/metric/' + encodeURIComponent(selected) + '/team/' + number + scope, { signal }));
  const ranking = useMetricRanks(event?.key, kind === 'metric' ? [selected] : []);
  const rankedTeams = (ranking.data?.[selected] ?? [])
    .filter(team => Number.isInteger(team.team) && team.team > 0 && Number.isInteger(team.rank) && team.rank > 0 && Number.isFinite(team.value));
  const rank = rankedTeams.find(team => team.team === number);
  const selectedScope = selected + scope;
  const breakdown = useLoad(kind === 'breakdown' ? path + scope : null, signal => request<BreakdownDetail[]>(
    '/v1/analysis/breakdown/team/' + number + '/' + encodeURIComponent(path) + scope, { signal }));
  const reports = useLoad(reportMatch ?? null, signal => request<ReportSummary[]>(
    '/v1/analysis/scoutreports/match/' + encodeURIComponent(reportMatch!), { signal }));
  const rows = (metric.data?.array ?? []).filter((row): row is typeof row & { dataPoint: number } => typeof row.dataPoint === 'number' && Number.isFinite(row.dataPoint));
  const active = kind === 'metric' ? metric : breakdown;
  const metricLabel = siblings?.find(item => item.id === selected)?.label ?? title(selected);
  const scopedStanding = rank?.value ?? metric.data?.result;
  const difference = scopedStanding != null && metric.data?.all != null ? scopedStanding - metric.data.all : metric.data?.difference;
  const totalBreakdown = (breakdown.data ?? []).reduce<Record<string, number>>((counts, item) => {
    counts[item.breakdown] = (counts[item.breakdown] ?? 0) + 1;
    return counts;
  }, {});
  function openMatch(key: string, reportId?: string) {
    if (reportId) { go({ name: 'report', id: reportId, team: number, matchLabel: reportMatchLabel(key) }); return; }
    if (/_\d+$/.test(key)) { setReportMatch(key); return; }
    const match = matches.find(row => row.key === key);
    const slot = match ? [...match.red, ...match.blue].findIndex(item => item.number === number) : -1;
    if (slot !== -1) setReportMatch(key + '_' + slot);
  }
  return <Page title={(kind === 'metric' ? groupLabel ?? metricLabel : breakdownName(path)) + ' - ' + number} back={back}>
    {kind === 'metric' && !!siblings && siblings.length > 1 &&
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap: 4 }}>
        {siblings.map(item => <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: selected === item.id }}
          onPress={() => select(item.id)} style={[styles.segment, { flexGrow: 1, minWidth: 84 }, selected === item.id && styles.selected]}>
          <Text style={selected === item.id ? styles.text : styles.caption}>{item.label}</Text>
        </Pressable>)}
      </ScrollView>}
    <Message {...active} retry={active.reload} />
    {metric.data && <>
      {(rows.length > 0 || !!rank) && <View style={{ flexDirection: 'row', gap: 7 }}>
        <StatTile label="This team" value={scopedStanding} rank={rank?.rank} onRankPress={() => setRankDialogKey(selectedScope)} />
        <StatTile label="All teams" value={metric.data.all} />
        <StatTile label="Difference" value={difference} signed />
      </View>}
      {ranking.error && <Message error="Could not load tournament rankings." retry={ranking.reload} />}
      {rows.length > 0 && <>
        <MetricSeries label={metricLabel} points={rows} open={openMatch} />
        {rows.map((row, index) => <Row key={row.match + index} title={matchLabel(row.match)} subtitle={row.tournamentName}
          detail={format(row.dataPoint)} card onPress={() => openMatch(row.match, row.uuid)} />)}
      </>}
      {!rows.length && <Message empty="No reports available" />}
    </>}
    {breakdown.data && <>
      {!!breakdown.data.length ? <View style={[styles.card, { paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden' }]}>
        <BreakdownBar segments={breakdownSegments(totalBreakdown)} />
      </View> : <Message empty="No reports available" />}
      {breakdown.data.map((row, index) => <Row key={row.key + index} title={matchLabel(row.key)}
        subtitle={row.scouter ?? row.tournamentName} detail={segmentName(row.breakdown)} card
        onPress={() => openMatch(row.key, row.uuid)} />)}
    </>}
    <Dialog open={!!rankDialogKey && rankDialogKey === selectedScope} title="Tournament rankings" close={() => setRankDialogKey(undefined)}>
      <Text style={styles.caption}>{[event?.name, metricLabel].filter(Boolean).join(' · ')}</Text>
      <DialogContents>
        <Message {...ranking} retry={ranking.reload} empty={!ranking.loading && !rankedTeams.length ? 'No ranked teams' : undefined} />
        {rankedTeams.map(row => <Row key={row.team} card title={String(row.team)}
          subtitle={row.name || roster.get(row.team)?.name} detail={format(row.value)}
          leading={<Text style={[styles.caption, { color: colors.accent }]}>#{row.rank}</Text>}
          onPress={() => {
            setRankDialogKey(undefined);
            if (row.team !== number) go({ name: 'team', number: row.team });
          }} />)}
      </DialogContents>
    </Dialog>
    <Dialog open={!!reportMatch} title={reportMatch ? matchLabel(reportMatch) + ' · Reports' : 'Match reports'}
      close={() => setReportMatch(undefined)}>
      <DialogContents>
        <Message {...reports} retry={reports.reload} empty={reports.data && !reports.data.length ? 'No scouting reports' : undefined} />
        {reports.data?.map(report => <Row key={report.uuid} title={report.scouter?.name ?? 'Scouting Report'} card onPress={() => {
          setReportMatch(undefined);
          go({ name: 'report', id: report.uuid, team: number, attribution: report.scouter?.name, matchLabel: reportMatch && reportMatchLabel(reportMatch) });
        }} />)}
      </DialogContents>
    </Dialog>
  </Page>;
}

function MetricSeries({ label, points, open }: {
  label: string; points: { match: string; dataPoint: number; tournamentName?: string; uuid?: string }[];
  open: (match: string, id?: string) => void;
}) {
  const low = Math.min(0, ...points.map(point => point.dataPoint));
  const high = Math.max(1, ...points.map(point => point.dataPoint));
  const extent = high - low;
  const height = 205;
  const zero = height * high / extent;
  return <View style={styles.chartCard}>
    <Text style={styles.chartTitle}>{label}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View accessibilityLabel={label} style={{ width: 38, height: height + 16 + 19, marginTop: 9, marginBottom: 9, alignItems: 'flex-end' }}>
        {Array.from({ length: 5 }, (_, i) => <Text key={i} style={[styles.caption, { position: 'absolute', top: 8 + height * i / 4 }]}>
          {format(high - extent * i / 4)}
        </Text>)}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingVertical: 9 }} style={styles.flexText}>
        {points.map((point, index) => {
          const length = Math.max(2, Math.abs(point.dataPoint) * height / extent);
          const start = point.dataPoint >= 0 ? zero - length : zero;
          return <Pressable key={point.match + index} accessibilityRole="button" accessibilityLabel={matchLabel(point.match) + ', ' + format(point.dataPoint)}
            onPress={() => open(point.match, point.uuid)} style={{ width: 42, alignItems: 'center' }}>
            <View style={{ height: height + 16, width: '100%' }}>
              {Array.from({ length: 5 }, (_, line) => <View key={line} style={{ position: 'absolute', left: -3, right: -3,
                top: 16 + height * line / 4, height: 0.7, backgroundColor: colors.border }} />)}
              <View style={{ position: 'absolute', top: start + 16, left: 7, right: 7, height: length, borderRadius: 3, backgroundColor: colors.accent }} />
              <Text style={[styles.caption, { position: 'absolute', top: Math.max(0, start), width: '100%', textAlign: 'center' }]}>{format(point.dataPoint)}</Text>
            </View>
            <Text style={styles.caption}>{matchLabel(point.match)}</Text>
          </Pressable>;
        })}
      </ScrollView>
    </View>
  </View>;
}

export function Alliances() {
  const { event, back, go, roster, matches, scheduleState } = useDashboard();
  const data = useLoad(event?.key ?? null, signal => request<{
    selectionTime?: string;
    alliances: { teams: number[]; backup: { in: number; out: number } | null; status?: 'winner' | 'finalist'; eliminatedIn?: string }[];
  }>('/v1/manager/tournament/' + encodeURIComponent(event!.key) + '/alliances', { signal }));
  const playoff = scheduleState.unconfirmed ? [] : matches.filter(match => includesScheduleMatch('Eliminations', match.key));
  const selectionTime = data.data?.selectionTime ? new Date(data.data.selectionTime) : undefined;
  const hasSelectionTime = selectionTime && Number.isFinite(selectionTime.getTime()) && selectionTime.getTime() > Date.now();
  const refreshing = data.loading || scheduleState.loading;
  const refresh = () => {
    if (!event || refreshing) return;
    data.reload();
    scheduleState.reload();
  };
  return <Page title="Alliances" back={back} compact
    action={event ? refreshing ? <ActivityIndicator accessibilityLabel="Refreshing alliances" color={colors.accent} />
      : <IconButton label="Refresh alliances" icon="Refresh" onPress={refresh} /> : undefined}>
    {!event ? <>
      <Message empty="Select an event" />
      <Button secondary label="Choose tournament" onPress={() => go({ name: 'events' })} />
    </> : <>
      <Message {...data} retry={data.reload} />
      {data.data && !data.data.alliances.length && <View style={{ gap: 10, alignItems: 'center', paddingTop: 32 }}>
        <Image source={require('../../assets/no-alliances.png')} accessible={false} contentFit="contain"
          style={{ width: '100%', maxWidth: 341, aspectRatio: 1098 / 402 }} />
        <Text accessibilityRole="header" style={[styles.section, { fontSize: 28, lineHeight: 36 }]}>No alliances yet</Text>
        <Text style={[styles.text, { textAlign: 'center' }]}>{hasSelectionTime
          ? 'Check back after ' + selectionTime.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
          : 'Alliance selections haven’t been posted'}</Text>
      </View>}
      {data.data?.alliances.map((alliance, index) => <View key={index} style={[styles.card, { gap: 9, overflow: 'hidden' }]}>
        {alliance.teams[0] != null && <TeamTint number={alliance.teams[0]} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text accessibilityRole="header" style={styles.text}>Alliance {index + 1}</Text>
          {(alliance.status || alliance.eliminatedIn) && <Text style={styles.caption}>{alliance.status === 'winner' ? 'Winner' :
            alliance.status === 'finalist' ? 'Finalist' : 'Eliminated in ' + alliance.eliminatedIn}</Text>}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {alliance.teams.map((number, pick) => {
            const team = roster.get(number) ?? { number, name: '' };
            return <Pressable key={number} accessibilityRole="button" accessibilityLabel={[number, team.name].filter(Boolean).join(' ')}
              style={[styles.flexText, { flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 44 }]}
              accessibilityHint={['Captain', '1st Pick', '2nd Pick'][pick] ?? 'Additional pick'}
              onPress={() => go({ name: 'team', number })}>
              <TeamLogo team={team} size={28} />
              <View style={styles.flexText}><Text style={styles.text} numberOfLines={1}>{number}</Text>
                <Text style={[styles.caption, { fontSize: 10 }]} numberOfLines={1}>
                  {['Captain', '1st Pick', '2nd Pick'][pick] ?? 'Additional pick'}
                </Text></View>
            </Pressable>;
          })}
        </View>
        {alliance.backup && <Text style={styles.caption}>Backup {alliance.backup.in} replaces {alliance.backup.out}</Text>}
      </View>)}
      {!!playoff.length && <Text accessibilityRole="header" style={styles.section}>Playoff Matches</Text>}
      <Message {...scheduleState} loading={scheduleState.loading && !data.loading}
        error={scheduleState.unconfirmed ? 'Refresh the schedule to see playoff matches' : scheduleState.error} retry={scheduleState.reload} />
      {playoff.map(match => <MatchCard key={match.key} match={match} names={roster}
        onPress={() => go({ name: 'match', key: match.key })} />)}
    </>}
  </Page>;
}
