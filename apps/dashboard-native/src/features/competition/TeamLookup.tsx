import { formatStatistic } from '../../lib/format-statistic';
import { useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Dialog, Icon, MatchCard, Message, Page, Row, Segmented, TeamLogo, colors, styles } from '../../components/ui';
import { DialogContents } from '../../components/edit';
import { request, workspace } from '../../lib/api';
import { useLoad } from '../../lib/load';
import { useDashboard } from '../../lib/navigation';
import type { Form } from '../form-model';
import { breakdownName, breakdownSegments, lookupMetricGroups, type MetricValue } from '../lookup-metrics';
import { QualificationScoreChart } from '../QualificationScoreChart';
import { qualificationRecord, qualificationScores } from '../qualification-scores';
import { reportMatchLabel } from '../report-match-label';
import { robotPhoto } from '../robot-photos';
import { matchHasTeam } from '../schedule-filter';
import { TeamFormResponses } from '../TeamForms';
import { useMetricRanks } from '../useMetricRanks';
import { noteMatchLabel, tournamentQuery, type Qualified } from './analysis-display-model';
import { BreakdownBar, StatTile } from './AnalysisCards';
import { ScoreHistory } from './ScoreHistory';

type Stats = { rawLovatScore?: number; opr?: number; averageTotal?: number; averageAuto?: number; averageTeleop?: number };
type Note = { uuid?: string; match: string; tournamentName?: string; sourceTeam?: number; scouterName?: string; notes?: string; robotBrokeDescription?: string };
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
  const scope = tournamentQuery(supported ? event?.key : undefined);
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
    <Text style={styles.text}>{formatStatistic(item.value) + (item.unit ?? '')}
      {!!rank && <Text style={[styles.caption, { color: colors.accent }]}>  #{rank}</Text>}
    </Text>
    <Text style={[styles.caption, { textAlign: 'center' }]}>{item.label}</Text>
  </Pressable>;
}
