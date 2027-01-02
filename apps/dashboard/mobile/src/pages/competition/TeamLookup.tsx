import { formResponseInEvent } from '@lovat/forms';
import { TeamMatchCard } from '../../components/competition/TeamMatchCard';
import { MetricTile } from '../../components/competition/MetricTile';
import * as competition from '../../lib/api/competition';
import { useLayoutEffect,useMemo,useRef,useState,type ComponentRef } from 'react';
import { Pressable,ScrollView,Text,View } from 'react-native';
import { Image } from 'expo-image';
import { Dialog,Icon,Message,Page,Row,Segmented,TeamLogo,colors,styles } from '../../components/ui';
import { DialogContents } from '../../components/edit';
import { workspace } from '../../lib/api';
import { useLoad } from '../../lib/data/load';
import { useDashboard } from '../../lib/navigation/navigation';
import type { Form } from '../../features/forms/form-model';
import { breakdownName,breakdownSegments,lookupMetricGroups } from '../../features/competition/lookup-metrics';
import { QualificationScoreChart } from '../../components/competition/QualificationScoreChart';
import { qualificationRecord,qualificationScores } from '../../features/competition/qualification-scores';
import { reportMatchLabel } from '../../features/scouting/report-match-label';
import { robotPhoto } from '../../features/competition/robot-photos';
import { matchHasTeam } from '../../features/competition/schedule-filter';
import { TeamFormResponses } from '../../components/forms/TeamForms';
import { useMetricRanks } from '../../features/competition/useMetricRanks';
import { noteMatchLabel,type Qualified } from '../../features/competition/analysis-display-model';
import { BreakdownBar,StatTile } from '../../components/competition/AnalysisCards';
import { ScoreHistory } from '../../components/competition/ScoreHistory';
import { TeamLookupEmpty } from '../../components/competition/TeamLookupEmpty';

type Stats = { rawLovatScore?: number; opr?: number; averageTotal?: number; averageAuto?: number; averageTeleop?: number };
type Note = { uuid?: string; match: string; tournamentName?: string; sourceTeam?: number; scouterName?: string; notes?: string; robotBrokeDescription?: string };
const teamTabs = ['Overview', 'Data', 'Matches'];
const detailTabs = ['Metrics', 'Breakdowns', 'Notes'];
export function TeamPage({ number }: { number: number }) {
  const { event, roster, standings, matches, favorites, toggleFavorite, go, back, scheduleState } = useDashboard();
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
  const team = roster.get(number) ?? { number, name: '' };
  const forms = useLoad(tab === 'Data' && !team.robotBuildId ? 'teamForms' : null, signal => workspace<Form>('forms', signal));
  const supported = !event || event.key.startsWith('2026');
  const analysisEvent = supported ? event?.key : undefined;
  const scope = competition.tournamentQuery(analysisEvent);
  const teamMatches = useMemo(() => matches.filter(match => matchHasTeam(match, number)), [matches, number]);
  const chartScores = useMemo(() => qualificationScores(teamMatches, number), [teamMatches, number]);
  const eventKey = event?.key;
  const visibleForms = useMemo(() => (team.robotBuildId ? [] : (forms.data ?? [])).map(({ value }) => ({ id: value.id, name: value.name, responses: value.responses.filter(response => {
    if (response.voided || response.formId !== value.id || !formResponseInEvent(response,eventKey)) return false;
    if (value.target === 'team') return response.team === number && response.match === null && response.alliance === null;
    if (value.target === 'match') return response.team === number && response.alliance === null && teamMatches.some(match => match.key === response.match);
    return response.team === null && response.alliance && teamMatches.some(match => match.key === response.match && match[response.alliance!].some(slot => slot.number === number));
  }) })), [forms.data, eventKey, number, teamMatches, team.robotBuildId]);
  const selectedForm = visibleForms.find(form => form.id === formId);
  const waitingForForm = !!formId && forms.loading;
  const readData = supported && tab === 'Data' && !selectedForm && !waitingForForm;
  const stats = useLoad(event && supported ? number + scope : null, signal => competition.teamOverview<Stats>(number, analysisEvent, signal));
  const categories = useLoad(readData && dataTab === 'Metrics' ? number + scope : null, signal => competition.teamCategories(number, analysisEvent, signal));
  const breakdown = useLoad(readData && dataTab === 'Breakdowns' ? number + scope : null, signal => competition.teamBreakdowns(number, analysisEvent, signal));
  const notes = useLoad(readData && dataTab === 'Notes' ? number + scope : null, signal => competition.teamNotes<Note[]>(number, analysisEvent, signal));
  const noShows = categories.data && typeof categories.data === 'object' && 'noShows' in categories.data && typeof categories.data.noShows === 'number' ? categories.data.noShows : undefined;
  const metricIds = useMemo(() => lookupMetricGroups(categories.data, '2026', number).flatMap(group => group.items.map(item => item.id)), [categories.data, number]);
  const metricRanks = useMetricRanks(event?.key, metricIds);
  const metricGroups = useMemo(() => lookupMetricGroups(categories.data, '2026', number, metricRanks.data), [categories.data, number, metricRanks.data]);
  const record = useLoad(event ? event.key + ':' + number : null, async signal => {
    const rows = await competition.qualificationStandings<Qualified>(event!.key, 'record', signal);
    return qualificationRecord(rows.find(row => row.teamNumber === number));
  });
  const photoKey = event?.key + ':' + number;
  const photo = !team.robotBuildId && brokenPhoto !== photoKey ? robotPhoto(event?.key, number) : undefined;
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
  const hasOverviewSummary = Object.values(stats.data ?? {}).some(value => typeof value === 'number' && Number.isFinite(value));
  const loadingMetrics = categories.loading || metricRanks.loading;
  const breakdowns = typeof breakdown.data === 'object' && breakdown.data
    ? Object.entries(breakdown.data).flatMap(([key, values]) => {
      const segments = values && typeof values === 'object' ? breakdownSegments(values) : [];
      return segments.length ? [{ key, segments }] : [];
    }) : [];
  return <Page title="Team Lookup" back={back}
    scrollProps={{ ref: scroll, scrollEventThrottle: 16, onScroll: event => { position.current[tab] = event.nativeEvent.contentOffset.y; } }}
    scrollHeader={tab === 'Overview' && photo ? <Image source={photo} contentFit="cover" accessibilityLabel={'Team ' + number + ' robot'}
      style={{ aspectRatio: 341 / 212, width: '100%', borderRadius: 10 }} onError={() => setBrokenPhoto(photoKey)} /> : undefined}
    scrollSticky={<>
    <View testID={'team-lookup-identity-' + number} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <TeamLogo team={team} />
      <View style={styles.flexText}>
        <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
          <Text style={[styles.section, { fontSize: 27, lineHeight: 34 }]}>{team.displayNumber ?? number}</Text>
          {!team.robotBuildId && <Pressable hitSlop={{ top: 9, bottom: 4, left: 3, right: 12 }} accessibilityRole="button"
            accessibilityLabel={favorite ? 'Remove favorite' : 'Favorite team'} accessibilityState={{ selected: favorite }}
            onPress={() => toggleFavorite(number)} style={{ height: 34, width: 28, justifyContent: 'center', alignItems: 'flex-start' }}>
            <Icon name={favorite ? 'FavoriteFilled' : 'Favorite'} size={20} color={favorite ? colors.accent : colors.text} />
          </Pressable>}
        </View>
        <Text style={styles.caption} numberOfLines={1}>{team.displayNumber ? 'Event alias · ' + number : team.name}</Text>
      </View>
      {(rank != null || record.data) && <View>
        {rank != null && <Text style={styles.section}>#{rank}</Text>}
        {record.data && <Text style={styles.caption}>{record.data}</Text>}
      </View>}
    </View>
    <Segmented items={teamTabs} selected={tab} onSelect={setTab} />
    {tab === 'Data' && <>
      <Row card title={selectedForm ? selectedForm.name + ' (' + (selectedForm.responses.length === 0 ? 'No reports' : selectedForm.responses.length + ' ' + (selectedForm.responses.length === 1 ? 'report' : 'reports')) + ')' : 'Lovat Match Scouting'}
        onPress={() => setSourceOpen(true)} />
      {!selectedForm && !waitingForForm && <Segmented items={detailTabs} selected={dataTab} onSelect={setDataTab} />}
    </>}
  </>}>
    <View style={{ display: tab === 'Overview' ? 'flex' : 'none', gap: 8 }}>
      <Message {...stats} retry={stats.reload} />
      {hasOverviewSummary && stats.data && <>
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
      {supported ? <ScoreHistory number={number} eventKey={analysisEvent}
        empty={!hasOverviewSummary && !stats.loading && !stats.error && !chartScores.length && !scheduleState.loading && !scheduleState.error
          ? <TeamLookupEmpty kind="overview" /> : undefined} /> : <Message empty="Analysis is unavailable for this season" />}
      <QualificationScoreChart key={number + scope} scores={chartScores} />
    </View>
    <View style={{ display: tab === 'Data' ? 'flex' : 'none', gap: 8 }}>
      {waitingForForm ? <Message loading /> : selectedForm ? selectedForm.responses.length
        ? <TeamFormResponses key={selectedForm.id} responses={selectedForm.responses} /> : <TeamLookupEmpty kind="data" /> : !supported ? <Message empty="Analysis is unavailable for this season" /> : <>
      {dataTab === 'Metrics' && <>
        <Message {...categories} loading={loadingMetrics} retry={categories.reload} />
        {!loadingMetrics && !categories.error && categories.data !== undefined && !metricGroups.length && noShows === undefined && <TeamLookupEmpty kind="data" />}
        {noShows !== undefined && <View style={{ gap: 7 }}><Text style={styles.section}>Attendance</Text><View style={{ flexDirection: "row" }}><StatTile label="No shows" value={noShows} /></View></View>}
        {!metricRanks.loading && metricGroups.map(group => <View key={group.label} style={{ gap: 7 }}>
          <Text style={styles.section}>{group.label}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {group.items.map(item => <MetricTile key={item.id} item={item} rank={metricRanks.data?.[item.id]?.find(row => row.team === number)?.rank}
              open={() => go({ name: 'metric', path: item.id, number, groupLabel: group.label, siblings: group.items.map(({ id, label }) => ({ id, label })) })} />)}
          </View>
        </View>)}
      </>}
      {dataTab === 'Breakdowns' && <>
        <Message {...breakdown} retry={breakdown.reload} />
        {!breakdown.loading && !breakdown.error && breakdown.data !== undefined && !breakdowns.length && <TeamLookupEmpty kind="data" />}
        {breakdowns.map(({ key, segments }) => {
          const open = () => go({ name: 'breakdown', path: key, number });
          return <View key={key} style={[styles.card, { paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden' }]}>
            <Pressable accessibilityRole="button" onPress={open}
              style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10 }}>
              <Text style={styles.text}>{breakdownName(key)}</Text><Icon name="Chevron" color={colors.secondary} />
            </Pressable>
            <BreakdownBar segments={segments} />
          </View>;
        })}
      </>}
      {dataTab === 'Notes' && <>
        <Message {...notes} retry={notes.reload} />
        {!notes.loading && !notes.error && notes.data && !noteGroups.size && <TeamLookupEmpty kind="notes" />}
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
      {teamMatches.map(match => <TeamMatchCard key={match.key} names={roster} match={match} selectedTeam={number}
        onPress={() => go({ name: 'match', key: match.key })} onTeam={number => go({ name: 'team', number })} />)}
      {!teamMatches.length && (scheduleState.loading || scheduleState.error
        ? <Message {...scheduleState} retry={scheduleState.reload} /> : <TeamLookupEmpty kind="matches" />)}
    </View>
  </Page>;
}
