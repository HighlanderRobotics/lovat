import { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { Button, Dialog, IconButton, MatchCard, Message, Page, Row, Search, Segmented, TeamLogo, colors, styles } from '../components/ui';
import { request, type Match } from '../lib/api';
import { useLoad } from '../lib/load';
import { teamSearch, useDashboard } from '../lib/navigation';
import { TeamRow } from './Home';

const allianceColors = ['red', 'blue'] as const;
const format = (n: number | null | undefined) => n == null ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: 1 });
const title = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/^./, char => char.toUpperCase());
const matchLabel = (key: string) => key.split('_')[1]?.toUpperCase() ?? key;
const scoped = (event: string | undefined) => event ? '?' + new URLSearchParams({ tournamentKey: event }) : '';

export function Schedule({ scouting = false }: { scouting?: boolean }) {
  const { matches, roster, scheduleState, go, back, event } = useDashboard();
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState<Match | null>(null);
  const rows = matches.filter(match => (filter === 'All' || (filter === 'Qualifiers' ? match.qualification : !match.qualification)) &&
    (!query.trim() || match.label.toLowerCase().includes(query.trim().toLowerCase()) || [...match.red, ...match.blue].some(slot => String(slot.number).includes(query.trim()))));
  return <Page title={scouting ? 'Scouting Schedule' : 'Match Schedule'} back={back} compact
    action={scouting ? <IconButton label="Manage shifts" icon="▦" onPress={() => go({ name: 'scouters', archived: false })} /> : undefined}
    refresh={<RefreshControl refreshing={scheduleState.loading && !!matches.length} onRefresh={scheduleState.reload} tintColor={colors.accent} />}>
    <Search value={query} onChange={setQuery} placeholder="Search matches" />
    <Segmented items={['All', 'Qualifiers', 'Eliminations']} selected={filter} onSelect={setFilter} />
    <Message {...scheduleState} retry={scheduleState.reload} empty={!scheduleState.loading && !rows.length ? event ? 'No matching matches' : 'Choose a tournament' : undefined} />
    {rows.map(match => <MatchCard key={match.key} match={match} names={roster} onPress={() => scouting ? setFocused(match) : go({ name: 'match', key: match.key })} />)}
    <Dialog open={!!focused} title={focused?.label ?? ''} close={() => setFocused(null)}>
      {focused && allianceColors.map(color => <View key={color} style={{ gap: 5 }}>
        <Text style={styles.caption}>{title(color)}</Text>
        {focused[color].map(slot => <Row key={slot.number} title={String(slot.number)}
          subtitle={slot.scouters.map(scout => scout.name).join(', ') || 'Unassigned'}
          detail={slot.scouters.filter(scout => scout.scouted).length + ' / ' + slot.scouters.length} />)}
      </View>)}
    </Dialog>
  </Page>;
}

type Qualified = { teamNumber: number; rank: number | null; value: number | null; record: { wins: number; losses: number; ties: number } };
const rankingModes = ['Official Rank', 'Average Score', 'Record'];
export function Rankings() {
  const { back, roster, standings, rankingsState, event } = useDashboard();
  const [mode, setMode] = useState(rankingModes[0]);
  const [query, setQuery] = useState('');
  const official = mode === rankingModes[0];
  const extras = useLoad(event && !official ? event.key + ':' + mode : null, signal => request<Qualified[]>(
    '/v1/analysis/tournament/' + event!.key + (mode === rankingModes[1] ? '/average-score' : '/record'), { signal }));
  const allowed = new Set(teamSearch(roster.values(), query).map(team => team.number));
  const list = official ? standings.map(row => ({ number: row.number, rank: row.rank, detail: row.rankingPoints == null ? undefined : format(row.rankingPoints) + ' RP' }))
    : (extras.data ?? []).map(row => ({ number: row.teamNumber, rank: row.rank, detail: mode === rankingModes[1] ? format(row.value) : [row.record.wins, row.record.losses, row.record.ties].join('–') }));
  const state = official ? rankingsState : extras;
  const filtered = list.filter(row => !query.trim() || allowed.has(row.number) || String(row.number).includes(query.trim()));
  return <Page title="Team Rankings" back={back} compact>
    <Segmented items={rankingModes} selected={mode} onSelect={setMode} />
    <Search value={query} onChange={setQuery} placeholder="Search teams" />
    <Message {...state} retry={state.reload} empty={!state.loading && !filtered.length ? 'No rankings available' : undefined} />
    {filtered.map(row => <View key={row.number} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <Text style={[styles.caption, { width: 25, textAlign: 'center' }]}>{row.rank ?? '—'}</Text>
      <View style={styles.flexText}><TeamRow number={row.number} detail={row.detail} /></View>
    </View>)}
  </Page>;
}

type ReportSummary = { uuid: string; scouter?: { name?: string; sourceTeamNumber?: number }; startTime?: string; fuelScored?: number };
export function MatchPage({ matchKey }: { matchKey: string }) {
  const { matches, roster, profile, go, back } = useDashboard();
  const match = matches.find(item => item.key === matchKey);
  const [color, setColor] = useState<'Red' | 'Blue'>('Red');
  const alliance = color === 'Red' ? 'red' : 'blue';
  const slots = match?.[alliance] ?? [];
  const [selections, setSelections] = useState<Partial<Record<'Red' | 'Blue', number>>>({});
  const selected = selections[color] ?? slots[0]?.number;
  const slot = slots.findIndex(team => team.number === selected);
  const reportKey = slot === -1 ? null : matchKey + '_' + (alliance === 'red' ? slot : slot + 3);
  const reports = useLoad(reportKey, signal => request<ReportSummary[]>('/v1/analysis/scoutreports/match/' + reportKey, { signal }));
  const own = profile.team?.team.number;
  const ownMatch = match && [...match.red, ...match.blue].some(team => team.number === own);
  return <Page title={match?.label ?? matchLabel(matchKey)} back={back} compact>
    {match && <>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {allianceColors.map(side => <View key={side} style={[styles.card, { flex: 1, backgroundColor: colors[side], alignItems: 'center' }]}>
          <Text style={styles.caption}>{title(side)}</Text>
          <Text style={[styles.section, { fontSize: 27 }]}>{match.scores?.[side]?.score ?? '—'}</Text>
          {!!match.scores?.[side]?.rankingBonuses?.length && <Text style={styles.text} accessibilityLabel="Ranking bonuses">
            {match.scores[side].rankingBonuses?.map(earned => earned ? '✓' : '○').join('  ')}
          </Text>}
        </View>)}
      </View>
      <Segmented items={['Red', 'Blue']} selected={color} onSelect={value => setColor(value === 'Red' ? 'Red' : 'Blue')} />
      <Segmented items={slots.map(team => String(team.number))} selected={String(selected ?? '')} onSelect={value => setSelections({ ...selections, [color]: Number(value) })} />
      {selected != null && <Row card title={String(selected)} subtitle={roster.get(selected)?.name} onPress={() => go({ name: 'team', number: selected })} />}
      <Text style={styles.section}>Scouting Reports</Text>
      <Message {...reports} retry={reports.reload} empty={reports.data && !reports.data.length ? 'No scouting reports' : undefined} />
      {reports.data?.map(report => <Row key={report.uuid} card title={report.scouter?.name ?? 'Scouting Report'}
        subtitle={report.scouter?.sourceTeamNumber ? String(report.scouter.sourceTeamNumber) : undefined}
        onPress={() => go({ name: 'report', id: report.uuid, team: selected!, attribution: report.scouter?.name })} />)}
      {ownMatch && <Button label="Match Whiteboard" secondary onPress={() => go({ name: 'match-board', key: matchKey })} />}
    </>}
    {!match && <Message empty="Match unavailable" />}
  </Page>;
}

function metricsFrom(value: unknown): [string, number][] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  return Object.entries(value).filter((row): row is [string, number] => typeof row[1] === 'number' && Number.isFinite(row[1]));
}

export function Report({ id, team, attribution }: { id: string; team: number; attribution?: string }) {
  const { back, notice } = useDashboard();
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<boolean>();
  const data = useLoad(id, signal => request<Record<string, unknown>>('/v1/analysis/metrics/scoutreport/' + id, { signal }));
  const flag = useLoad(id, signal => request<{ flagged: boolean }>('/v1/manager/scoutreports/' + id + '/flag', { signal }));
  const flagged = pending ?? flag.data?.flagged;
  async function toggle() {
    if (flagged === undefined || saving) return;
    setSaving(true);
    try {
      await request('/v1/manager/scoutreports/setflag/' + id + '?flag=' + !flagged, { method: 'POST' });
      setPending(!flagged);
      notice(flagged ? 'Flag removed' : 'Report flagged');
    } catch (error) { notice(error instanceof Error ? error.message : 'Could not update flag.', true); }
    finally { setSaving(false); }
  }
  return <Page title={'Scouting Report · ' + team} back={back} compact
    action={flagged !== undefined ? <IconButton label={flagged ? 'Remove flag' : 'Flag report'} icon={flagged ? '⚑' : '⚐'} onPress={() => void toggle()} /> : undefined}>
    {!!attribution && <Text style={styles.section}>{attribution}</Text>}
    <Message {...data} retry={data.reload} />
    <Message error={flag.error} retry={flag.reload} />
    {metricsFrom(data.data).map(([key, number]) => <Row key={key} title={title(key)} detail={format(number)} card />)}
    {Array.isArray(data.data?.robotRoles) && <Row title="Roles" detail={data.data.robotRoles.map((role: number) => ['Cycling', 'Scoring', 'Feeding', 'Defending', 'Immobile'][role] ?? 'Unspecified').join(', ')} card />}
  </Page>;
}

type Stats = { rawLovatScore?: number; opr?: number; averageTotal?: number; averageAuto?: number; averageTeleop?: number };
type Note = { uuid?: string; match: string; scouterName?: string; notes?: string; robotBrokeDescription?: string };
const teamTabs = ['Overview', 'Data', 'Matches'];
const detailTabs = ['Metrics', 'Breakdowns', 'Notes'];
export function TeamPage({ number }: { number: number }) {
  const { event, roster, standings, matches, favorites, toggleFavorite, go, back } = useDashboard();
  const [tab, setTab] = useState(teamTabs[0]);
  const [dataTab, setDataTab] = useState(detailTabs[0]);
  const [noteIndex, setNoteIndex] = useState(0);
  const path = '/v1/analysis/';
  const scope = scoped(event?.key);
  const stats = useLoad(event ? number + scope : null, signal => request<Stats>(path + 'overview/team/' + number + scope, { signal }));
  const categories = useLoad(tab === 'Data' ? number + scope : null, signal => request<unknown>(path + 'category/team/' + number + scope, { signal }));
  const breakdown = useLoad(tab === 'Data' ? number + scope : null, signal => request<Record<string, Record<string, number | null>> | string>(path + 'breakdown/team/' + number + scope, { signal }));
  const notes = useLoad(tab === 'Data' ? number + scope : null, signal => request<Note[]>(path + 'notes/team/' + number + scope, { signal }));
  const team = roster.get(number) ?? { number, name: '' };
  const rank = standings.find(row => row.number === number)?.rank;
  const teamMatches = matches.filter(match => [...match.blue, ...match.red].some(slot => slot.number === number));
  const noteList = notes.data?.filter(row => row.notes || row.robotBrokeDescription) ?? [];
  const note = noteList[noteIndex];
  const rawCategories = typeof categories.data === 'object' && categories.data
    ? Object.entries(categories.data as Record<string, unknown>) : [];
  return <Page title="Team Lookup" back={back} compact action={<IconButton label={favorites.includes(number) ? 'Remove favorite' : 'Favorite team'}
    icon={favorites.includes(number) ? '★' : '☆'} onPress={() => toggleFavorite(number)} />}>
    <Row title={String(number)} subtitle={team.name} detail={rank == null ? undefined : '#' + rank} leading={<TeamLogo team={team} />} />
    <Segmented items={teamTabs} selected={tab} onSelect={setTab} />
    <View style={{ display: tab === 'Overview' ? 'flex' : 'none', gap: 8 }}>
      <Message {...stats} retry={stats.reload} />
      {!!stats.data && <>
        <Row title="Lovat" detail={format(stats.data.rawLovatScore)} card />
        <Row title="OPR" detail={format(stats.data.opr)} card />
        <Row title="Average Total" detail={format(stats.data.averageTotal)} card />
        <Row title="Average Auto" detail={format(stats.data.averageAuto)} card />
        <Row title="Average Tele" detail={format(stats.data.averageTeleop)} card />
      </>}
      <Text style={styles.section}>Match Scores</Text>
      <ScoreHistory matches={teamMatches} number={number} />
    </View>
    <View style={{ display: tab === 'Data' ? 'flex' : 'none', gap: 8 }}>
      <Segmented items={detailTabs} selected={dataTab} onSelect={setDataTab} />
      {dataTab === 'Metrics' && <>
        <Message {...categories} retry={categories.reload} empty={!categories.loading && !rawCategories.length ? 'No metrics available' : undefined} />
        {rawCategories.map(([category, value]) => typeof value === 'number'
          ? <Row key={category} title={title(category)} detail={format(value)} card onPress={() => go({ name: 'metric', path: category, number })} />
          : <View key={category} style={{ gap: 5 }}><Text style={styles.section}>{title(category)}</Text>
            {metricsFrom(value).map(([key, result]) => <Row key={key} title={title(key)} detail={format(result)} card onPress={() => go({ name: 'metric', path: key, number })} />)}
          </View>)}
      </>}
      {dataTab === 'Breakdowns' && <>
        <Message {...breakdown} retry={breakdown.reload} empty={typeof breakdown.data === 'string' || (breakdown.data && !Object.keys(breakdown.data).length) ? 'No breakdowns available' : undefined} />
        {typeof breakdown.data === 'object' && Object.entries(breakdown.data).map(([key, values]) =>
          <Pressable key={key} accessibilityRole="button" style={[styles.card, { gap: 6 }]} onPress={() => go({ name: 'breakdown', path: key, number })}>
            <Text style={styles.text}>{title(key)}</Text><BreakdownBar values={values} />
          </Pressable>)}
      </>}
      {dataTab === 'Notes' && <>
        <Message {...notes} retry={notes.reload} empty={notes.data && !noteList.length ? 'No notes' : undefined} />
        {note && <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <IconButton label="Previous note" icon="‹" onPress={() => setNoteIndex(Math.max(0, noteIndex - 1))} />
            <Text style={styles.caption}>{noteIndex + 1} / {noteList.length}</Text>
            <IconButton label="Next note" icon="›" onPress={() => setNoteIndex(Math.min(noteList.length - 1, noteIndex + 1))} />
          </View>
          <View style={styles.card}><Text style={styles.text}>{note.notes}</Text>{!!note.robotBrokeDescription && <Text style={styles.text}>{note.robotBrokeDescription}</Text>}
            <Text style={styles.caption}>{[note.scouterName, matchLabel(note.match)].filter(Boolean).join(' · ')}</Text></View>
        </>}
      </>}
    </View>
    <View style={{ display: tab === 'Matches' ? 'flex' : 'none', gap: 8 }}>
      {teamMatches.map(match => <MatchCard key={match.key} names={roster} match={match} onPress={() => go({ name: 'match', key: match.key })} />)}
      {!teamMatches.length && <Message empty="No matches" />}
    </View>
  </Page>;
}

function ScoreHistory({ matches, number }: { matches: Match[]; number: number }) {
  const { go } = useDashboard();
  const recent = matches.flatMap(match => {
    const alliance: 'red' | 'blue' = match.red.some(slot => slot.number === number) ? 'red' : 'blue';
    const score = match.scores?.[alliance]?.score;
    return score == null ? [] : [{ match, alliance, score }];
  }).slice(-8);
  const top = Math.max(1, ...recent.map(row => row.score));
  if (!recent.length) return <Message empty="No match scores" />;
  return <View style={[styles.card, { flexDirection: 'row', justifyContent: 'space-between' }]}>
    {recent.map(({ match, alliance, score }) => <Pressable key={match.key} accessibilityLabel={match.label + ', ' + score}
      onPress={() => go({ name: 'match', key: match.key })} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', minHeight: 105 }}>
      <Text style={[styles.caption, { fontSize: 10 }]}>{score}</Text>
      <View style={{ width: '65%', minHeight: 3, height: 68 * score / top, borderRadius: 3, backgroundColor: colors[alliance] }} />
      <Text style={[styles.caption, { fontSize: 10 }]}>{matchLabel(match.key)}</Text>
    </Pressable>)}
  </View>;
}

function BreakdownBar({ values }: { values: Record<string, number | null> }) {
  if (!values) return null;
  const segments = Object.entries(values).filter((entry): entry is [string, number] => entry[1] != null && entry[1] > 0);
  const palette = ['#a58adc', '#7eaed6', '#e6a269', '#80b99e'];
  const total = segments.reduce((sum, [, value]) => sum + value, 0);
  return <>
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {segments.map(([label, value], i) => <View key={label} style={{ backgroundColor: palette[i % palette.length], height: 15, minWidth: 6, flexGrow: value, flexBasis: 0, borderRadius: 3 }} />)}
    </View>
    <Text style={styles.caption}>{segments.map(([label, value]) => title(label) + ' ' + format(value * 100 / total) + '%').join(' · ')}</Text>
  </>;
}

type MetricDetail = { result?: number; array?: { uuid?: string; match: string; tournamentName?: string; dataPoint: number | null }[] };
type BreakdownDetail = { uuid?: string; key: string; tournamentName?: string; breakdown: string; scouter?: string };
export function AnalysisDetail({ number, path, kind }: { number: number; path: string; kind: 'metric' | 'breakdown' }) {
  const { back, go, event } = useDashboard();
  const scope = scoped(event?.key);
  const metric = useLoad(kind === 'metric' ? path + scope : null, signal => request<MetricDetail>(
    '/v1/analysis/metric/' + encodeURIComponent(path) + '/team/' + number + scope, { signal }));
  const breakdown = useLoad(kind === 'breakdown' ? path + scope : null, signal => request<BreakdownDetail[]>(
    '/v1/analysis/breakdown/team/' + number + '/' + encodeURIComponent(path) + scope, { signal }));
  const active = kind === 'metric' ? metric : breakdown;
  return <Page title={title(path) + ' · ' + number} back={back} compact>
    <Message {...active} retry={active.reload} />
    {metric.data?.result != null && <Row title="Average" detail={format(metric.data.result)} card />}
    {(metric.data?.array ?? []).filter(row => row.dataPoint != null).map((row, index) =>
      <Row key={row.match + index} title={matchLabel(row.match)} subtitle={row.tournamentName} detail={format(row.dataPoint)} card
        onPress={row.uuid ? () => go({ name: 'report', id: row.uuid!, team: number }) : row.match.startsWith((event?.key ?? '') + '_') ? () => go({ name: 'match', key: row.match.split('_').slice(0, 2).join('_') }) : undefined} />)}
    {(breakdown.data ?? []).map((row, index) =>
      <Row key={row.key + index} title={matchLabel(row.key)} subtitle={row.scouter ?? row.tournamentName} detail={title(row.breakdown)} card
        onPress={row.uuid ? () => go({ name: 'report', id: row.uuid!, team: number, attribution: row.scouter }) : undefined} />)}
    {active.data && !(metric.data?.array?.length || breakdown.data?.length) && <Message empty="No reports available" />}
  </Page>;
}

export function Alliances() {
  const { event, back } = useDashboard();
  const data = useLoad(event?.key ?? null, signal => request<{ alliances: { teams: number[]; backup: { in: number; out: number } | null }[] }>(
    '/v1/manager/tournament/' + event!.key + '/alliances', { signal }));
  return <Page title="Alliances" back={back} compact>
    <Message {...data} retry={data.reload} empty={!data.loading && !data.data?.alliances.length ? 'No alliances available' : undefined} />
    {data.data?.alliances.map((alliance, index) => <View key={index} style={{ gap: 5 }}>
      <Text style={styles.section}>Alliance {index + 1}</Text>
      {alliance.teams.map(number => <TeamRow key={number} number={number} />)}
      {alliance.backup && <TeamRow number={alliance.backup.in} detail="Backup" />}
    </View>)}
  </Page>;
}
