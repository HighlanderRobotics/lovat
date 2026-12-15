import { SavedWorkspaceEdit } from './SavedWorkspaceEdit';
import { useAllianceNoteSave } from './usePublicationSaves';
import type { NoteSnapshot } from './workspace-draft-scopes';
import { predictionQuery, type Prediction } from './prediction-data';
import { useState } from 'react';
import { Card, Text as MagnoliaText } from '@highlanderrobotics/magnolia-react-native/v2';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { Button, Dialog, IconButton, Message, Page, Row, Search, Segmented, TeamLogo, colors, styles } from '../components/ui';
import { DialogContents, Field } from '../components/edit';
import { ApiError, request, workspace, type Team, type Match } from '../lib/api';
import { useLoad } from '../lib/load';
import { teamSearch, useDashboard } from '../lib/navigation';
import { matchHasTeam } from './schedule-filter';
import { useQualificationForecast } from './useQualificationForecast';
import { MatchAllianceWash } from './MatchDetailScoreboard';
import { knownOfficialScore, officialScoreboard, rankingBonusNames } from './match-detail-scoreboard';
import { useMetricRanks } from './useMetricRanks';

import { TeamTint } from '../components/TeamTint';
import { FieldBoard } from './Whiteboard';
import { phases, readBoard, type Phase, type Plan } from './strategy-board';

const pretty = (value?: number | null) => value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 1 });

function teamMatches(matches: readonly Match[], own?: number) {
  return own == null ? [] : matches.filter(match => !/_pm\d+$/i.test(match.key) && matchHasTeam(match, own));
}

async function sharedPlans(signal: AbortSignal) {
  try { return await workspace<Plan>('strategies', signal); }
  catch (error) {
    if (error instanceof ApiError && [404, 405, 501].includes(error.status)) return null;
    throw error;
  }
}

export function Strategy() {
  const { go, profile, event, matches, scheduleState } = useDashboard();
  const own = profile.team?.team.number;
  const ownMatches = teamMatches(scheduleState.unconfirmed ? [] : matches, own);
  const next = ownMatches.find(match => match.phase === 'Upcoming');
  const open = (key: string) => go({ name: 'match-strategy', key });
  return <Page title="Strategy" large backdrop={<MatchAllianceWash side="blue" />}>
    <Text style={styles.caption}>Match Strategy</Text>
    <View style={next ? { borderColor: colors.accent, borderWidth: 1, borderRadius: 8 } : undefined}>
      <Row title={own == null ? 'Next match' : own + '’s next match'} subtitle={next?.label ??
        (!event ? 'Choose a tournament' : scheduleState.unconfirmed ? 'Schedule needs a refresh' : 'No upcoming match')}
        card onPress={next ? () => open(next.key) : !event ? () => go({ name: 'events' }) : undefined} />
    </View>
    <Row title="Match Plans" subtitle={ownMatches.slice(0, 6).map(match => match.label).join(', ') || undefined}
      card onPress={() => go({ name: 'strategy-plan' })} />
    <Text style={styles.caption}>Tools</Text>
    <Row title="Predicted Qualification Rankings" card onPress={() => go({ name: 'predicted-rankings' })} />
    <Row title="Match Predictor" card onPress={() => go({ name: 'predictor' })} />
    <Row title="Alliance Viewer" card onPress={() => go({ name: 'alliance-viewer' })} />
    {profile.role === 'SCOUTING_LEAD' && <Row title="Quick Whiteboard" card onPress={() => go({ name: 'quick-board' })} />}
    <Row title="Alliance Selections" card onPress={() => go({ name: 'alliances' })} />
    {profile.team && <Row title="Export Data" card onPress={() => go({ name: 'export-data' })} />}
  </Page>;
}

export function MatchPlans() {
  const { profile, event, matches, scheduleState, back, go } = useDashboard();
  const [query, setQuery] = useState('');
  const own = profile.team?.team.number;
  const saved = useLoad(event?.key ?? null, sharedPlans);
  const scheduled = teamMatches(scheduleState.unconfirmed ? [] : matches, own);
  const byKey = new Map(matches.map(match => [match.key, match]));
  const scheduledKeys = new Set(scheduled.map(match => match.key));
  const seen = new Set<string>();
  const extra = (saved.data ?? []).flatMap(({ value }) => {
    const key = value.matchKey;
    if (value.private || value.eventId !== event?.key || !key || seen.has(key) || scheduledKeys.has(key)) return [];
    seen.add(key);
    return [{ key, label: value.label, match: byKey.get(key) }];
  });
  const filtered = (label: string) => label.toLowerCase().includes(query.trim().toLowerCase());
  const ownRows = scheduled.filter(match => filtered(match.label));
  const savedRows = extra.filter(item => filtered(item.label));
  return <Page title="Match Plans" back={back} compact>
    <Search placeholder="Search match plans" value={query} onChange={setQuery} />
    <Message error={scheduleState.unconfirmed ? 'Refresh the schedule to open match plans.' : undefined} retry={scheduleState.reload} />
    {ownRows.map(match => <Row key={match.key} card title={match.label}
      onPress={() => go({ name: 'match-strategy', key: match.key })} />)}
    {!!savedRows.length && <Text style={styles.caption}>Saved plans</Text>}
    {savedRows.map(item => <Row key={item.key} card title={item.label} subtitle={item.match ? undefined : 'Not in the current schedule'}
      onPress={item.match && !scheduleState.unconfirmed ? () => go({ name: 'match-strategy', key: item.key }) : undefined} />)}
    <Message {...saved} retry={saved.reload} />
    {!saved.loading && !ownRows.length && !savedRows.length && !scheduleState.unconfirmed &&
      <Message empty={!event ? 'Choose a tournament' : query.trim() ? 'No matching plans' : 'No match plans'} />}
  </Page>;
}

export function PredictedRankings() {
  const { event, back, roster, go } = useDashboard();
  const [ranking, setRanking] = useState('Rankings');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState(false);
  const result = useQualificationForecast(event?.key);
  const numbers = new Set(teamSearch(roster.values(), query).map(team => team.number));
  const rows = (result.data ?? []).filter(row => !query.trim() || numbers.has(row.teamNumber) || String(row.teamNumber).includes(query.trim()));
  return <Page title="Predicted Rankings" back={back}
    action={<IconButton label={search ? 'Close rankings search' : 'Search rankings'} icon={search ? 'Close' : 'Search'}
      onPress={() => { setSearch(!search); setQuery(''); }} />}>
    <Segmented items={['Rankings', 'RPs', 'Record']} selected={ranking} onSelect={setRanking} />
    {search && <Search placeholder="Search teams" value={query} onChange={setQuery} autoFocus />}
    <Message {...result} retry={result.reload} empty={!event ? 'Choose a tournament' :
      result.data && !rows.length ? query.trim() ? 'No matching teams' : 'No ranking forecast available' : undefined} />
    {rows.map(row => <StrategyTeamCard key={row.teamNumber} team={roster.get(row.teamNumber) ?? { number: row.teamNumber, name: '' }}
      subtitle={[roster.get(row.teamNumber)?.name, pretty(row.rankingPoints) + ' RP / ' + pretty(row.matchesPlayed) + ' QM'].filter(Boolean).join(' · ')}
      detail={ranking === 'Rankings' ? String(row.rank) : ranking === 'RPs' ? pretty(row.rankingPoints) :
        [row.wins, row.losses, row.ties].every(value => value !== null) ? [row.wins, row.losses, row.ties].join('–') : '—'}
      onPress={() => go({ name: 'team', number: row.teamNumber })} />)}
  </Page>;
}

type Alliance = 'red' | 'blue';
const roles = ['Cycling', 'Scoring', 'Feeding', 'Defending', 'Immobile'];
const allianceName = (side: Alliance) => side === 'red' ? 'Red' : 'Blue';

function ScoreBar({ prediction, match }: { prediction?: Prediction; match?: Match }) {
  const official = match ? officialScoreboard(match) : undefined;
  const hasOfficial = official?.red.score != null || official?.blue.score != null;
  const showForecast = match?.phase !== 'Completed' && !hasOfficial;
  const red = showForecast ? prediction?.redAlliance.totalPoints : official?.red.score;
  const blue = showForecast ? prediction?.blueAlliance.totalPoints : official?.blue.score;
  const redChance = showForecast ? prediction?.redWinning : null;
  const blueChance = showForecast ? prediction?.blueWinning : null;
  const split = redChance != null && Number.isFinite(redChance)
    ? Math.max(0.18, Math.min(0.82, redChance)) : 0.5;
  return <View style={{ borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: colors.border,
    minHeight: 44, flexDirection: 'row', alignItems: 'stretch' }}>
    <View style={{ flex: split, backgroundColor: colors.red, justifyContent: 'center', paddingLeft: 12 }}>
      {redChance != null && <Text style={styles.text}>{Math.round(redChance * 100)}%</Text>}
    </View>
    <View style={{ flex: 1 - split, backgroundColor: colors.blue, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 12 }}>
      {blueChance != null && <Text style={styles.text}>{Math.round(blueChance * 100)}%</Text>}
    </View>
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={[styles.text, { fontSize: 20 }]}>{pretty(red)} - {pretty(blue)}</Text>
      {(match?.phase === 'Completed' || showForecast && prediction) && <Text style={[styles.caption, { fontSize: 10, lineHeight: 12 }]}>
        {match?.phase === 'Completed' ? 'FINAL' : 'Predicted'}</Text>}
    </View>
  </View>;
}

function StrategyTeamCard({ team, detail, subtitle, onPress, style, compact = false, own = false, station }: {
  team?: Team; detail?: string; subtitle?: string; onPress: () => void; style?: ViewStyle; compact?: boolean; own?: boolean; station?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={team ? 'Team ' + team.number : 'Choose team'}
    accessibilityHint={[station, team?.name].filter(Boolean).join(' · ') || undefined} onPress={onPress} style={style} testID={compact ? 'strategy-lineup-team' : undefined}>
    <Card style={{ minHeight: compact ? 52 : 48, flexDirection: 'row', alignItems: 'center', gap: compact ? 6 : 8,
      paddingVertical: 6, paddingHorizontal: 6, borderRadius: 7, borderColor: own ? colors.accent : colors.border,
      backgroundColor: colors.panel, overflow: 'hidden' }}>
      {team ? <>
        <TeamTint number={team.number} />
        <TeamLogo team={team} size={compact ? 32 : 34} />
        <View style={styles.flexText}>
          <MagnoliaText style={{ color: colors.text, fontSize: 16, lineHeight: 19, fontWeight: '500' }}>{team.number}</MagnoliaText>
          {!!(subtitle ?? team.name) && <MagnoliaText numberOfLines={1} style={{ color: colors.text, fontSize: 10, lineHeight: 14 }}>
            {subtitle ?? team.name}
          </MagnoliaText>}
        </View>
        {!!detail && <MagnoliaText style={{ color: colors.text, fontSize: 18, lineHeight: 22 }}>{detail}</MagnoliaText>}
      </> : <MagnoliaText numberOfLines={1} style={[styles.caption, { textAlign: 'center', flex: 1 }]}>{station ?? 'Choose team'}</MagnoliaText>}
    </Card>
  </Pressable>;
}

export function Predictor({ allianceOnly }: { allianceOnly: boolean }) {
  const { back, event, roster, go, predictionRequests } = useDashboard();
  const [slots, setSlots] = useState<(number | null)[]>(Array(allianceOnly ? 3 : 6).fill(null));
  const [picker, setPicker] = useState<number>();
  const [query, setQuery] = useState('');
  const [side, setSide] = useState<Alliance>('blue');
  const params = predictionQuery(slots, allianceOnly);
  const matchResult = useLoad(predictionRequests.key(allianceOnly ? null : params), signal => predictionRequests.match(params!, signal));
  const allianceResult = useLoad(predictionRequests.key(allianceOnly ? params : null), signal => predictionRequests.alliance(params!, signal));
  const data = allianceOnly ? allianceResult : matchResult;
  const predicted = matchResult.data;
  const viewerMetrics = useMetricRanks(allianceOnly && params ? event?.key : undefined, ['totalDefenseTime', 'totalFuelOutputted']);
  const offered = teamSearch(roster.values(), query).filter(team => !slots.includes(team.number)).slice(0, 30);
  const selectedAlliance = slots.slice(allianceOnly || side === 'red' ? 0 : 3, allianceOnly || side === 'red' ? 3 : 6);
  const teamFor = (number: number) => roster.get(number) ?? { number, name: '' };
  const metric = (key: string, number: number) => viewerMetrics.data?.[key]?.find(row => row.team === number)?.value;
  const teamRows = selectedAlliance.filter((number): number is number => number != null);
  const analysis = allianceOnly ? allianceResult.data : side === 'red' ? predicted?.redAlliance : predicted?.blueAlliance;
  const show = (offset: number) => <View style={{ flex: 1, gap: 5, flexDirection: allianceOnly ? 'row' : 'column' }}>
    {slots.slice(offset, offset + 3).map((number, index) => <StrategyTeamCard key={index}
      team={number == null ? undefined : roster.get(number) ?? { number, name: '' }}
      station={(allianceOnly ? 'Team' : offset === 0 ? 'Red' : 'Blue') + ' ' + (index + 1)}
      compact style={allianceOnly ? { flex: 1, minWidth: 0 } : undefined}
      onPress={() => { setQuery(''); setPicker(offset + index); }} />)}
  </View>;
  return <Page title={allianceOnly ? 'Alliance Viewer' : 'Match Predictor'} back={back}
    backdrop={!allianceOnly ? <MatchAllianceWash side={side} /> : undefined}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      {show(0)}
      {!allianceOnly && <><Text style={styles.caption}>vs</Text>{show(3)}</>}
    </View>
    {!allianceOnly && params && <>
      {predicted && <ScoreBar prediction={predicted} />}
      <Segmented items={['Red', 'Blue']} selected={allianceName(side)} onSelect={value => setSide(value === 'Red' ? 'red' : 'blue')} />
    </>}
    <Message {...data} retry={data.reload} empty={params && !data.data && !data.loading ? 'Not enough scouting data for a prediction' : undefined} />
    {analysis && <>
      {allianceOnly && <>
        <Text style={styles.section}>Lineup</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={styles.flexText}><Row card title="Avg. fuel output" detail={pretty(analysis.totalFuelOutputted)} /></View>
          <View style={styles.flexText}><Row card title="Avg. points" detail={pretty(analysis.totalPoints)} /></View>
        </View>
      </>}
      <Text style={styles.section}>{allianceOnly ? 'Average Points' : 'Predicted Fuel'}</Text>
      {teamRows.map(number => {
        const team = analysis.teams.find(entry => entry.team === number);
        return <StrategyTeamCard key={number} team={teamFor(number)}
          detail={pretty(allianceOnly ? team?.averagePoints : team?.fuelScored)}
          subtitle={[roster.get(number)?.name, roles[team?.role ?? -1]].filter(Boolean).join(' · ')}
          onPress={() => go({ name: 'team', number })} />;
      })}
      {allianceOnly && <>
        <Message {...viewerMetrics} retry={viewerMetrics.reload} />
        {!viewerMetrics.loading && !viewerMetrics.error &&
          [['Average Fuel Output', 'totalFuelOutputted', ''], ['Defense Time', 'totalDefenseTime', ' s']].map(([heading, key, unit]) =>
            <View key={key} style={{ gap: 8 }}>
              <Text style={styles.section}>{heading}</Text>
              {teamRows.map(number => {
                const value = metric(key, number);
                return <StrategyTeamCard key={number} team={teamFor(number)} detail={value == null ? '—' : pretty(value) + unit}
                  onPress={() => go({ name: 'team', number })} />;
              })}
            </View>)}
      </>}
    </>}
    <Dialog open={picker !== undefined} close={() => setPicker(undefined)} title="Select Team">
      <Search placeholder="Search teams" value={query} onChange={setQuery} />
      <DialogContents>
        {!offered.length && <Message empty={query.trim() ? 'No matching teams' : 'No eligible teams'} />}
        {offered.map(team => <StrategyTeamCard key={team.number} team={team} onPress={() => {
          setSlots(slots.map((value, index) => index === picker ? team.number : value)); setPicker(undefined);
        }} />)}
        {picker !== undefined && slots[picker] != null && <Button label="Remove Team" secondary onPress={() => {
          setSlots(slots.map((value, index) => index === picker ? null : value)); setPicker(undefined);
        }} />}
      </DialogContents>
    </Dialog>
  </Page>;
}

export function MatchStrategy({ matchKey, current }: { matchKey: string; current: boolean }) {
  const { back, event, matches, notice, profile, roster, go, predictionRequests } = useDashboard();
  const match = matches.find(row => row.key === matchKey);
  const own = profile.team?.team.number;
  const ally = match?.blue.some(slot => slot.number === own) ? 'blue' : 'red';
  const ownMatch = own != null && !!match && matchHasTeam(match, own);
  const official = match ? officialScoreboard(match) : undefined;
  const showForecast = !!match && match.phase !== 'Completed' &&
    knownOfficialScore(official?.red.score) == null && knownOfficialScore(official?.blue.score) == null;
  const opponent = ally === 'red' ? 'blue' : 'red';
  const [tab, setTab] = useState('Overview');
  const [side, setSide] = useState<Alliance>(ally);
  const params = current && tab === 'Overview' && showForecast && match ? predictionQuery([...match.red, ...match.blue].map(slot => slot.number), false) : null;
  const prediction = useLoad(predictionRequests.key(params), signal => predictionRequests.match(params!, signal));
  const lineup = side === 'red' ? prediction.data?.redAlliance : prediction.data?.blueAlliance;
  const metricRanks = useMetricRanks(current && tab === 'Overview' && match ? event?.key : undefined,
    showForecast ? ['fuelPerSecond'] : []);
  const scheduledTeams = match?.[side] ?? [];

  const [editor, setEditor] = useState<{ team: number; body: string }>();
  const journal = useAllianceNoteSave(matchKey, current && tab === 'Notes' && ownMatch);
  const path = '/v1/manager/alliance-notes/' + encodeURIComponent(matchKey);
  const notes = useLoad(current && tab === 'Notes' && ownMatch ? path : null, async signal => {
    try {
      const payload = await request<NoteSnapshot>(path, { signal });
      if (!payload || !Array.isArray(payload.teams) || typeof payload.notes !== 'object' || !payload.notes || Array.isArray(payload.notes) ||
        typeof payload.revision !== 'string') throw new Error('Alliance notes are unavailable. Try again.');
      const teams = payload.teams.filter(team => match?.[ally].some(slot => slot.number === team));
      return { ...payload, teams };
    } catch (error) {
      if (error instanceof ApiError && [404, 405, 501].includes(error.status)) return null;
      throw error;
    }
  });
  const plans = useLoad(current && tab === 'Whiteboards' ? matchKey : null, sharedPlans);
  const plan = plans.data?.find(row => row.value.matchKey === matchKey)?.value;
  const actual = notes.data;
  async function save() {
    if (!editor || !actual || journal.locked || !journal.admin || !actual.teams.includes(editor.team) || editor.body.length > 10000) return;
    try {
      const saved = await journal.save({ value: editor, revision: actual.revision });
      setEditor(undefined);
      notes.reload();
      notice(saved.cleaned ? 'Note saved' : 'Note saved. The local retry entry could not be cleared.');
    } catch (error) { notice((error as Error).message, true); }
  }
  async function recover(discard: boolean) {
    try {
      if (discard) { await journal.discard(); notice('Saved note discarded'); }
      else {
        const saved = await journal.save();
        notice(saved.cleaned ? 'Note saved' : 'Note saved. The local retry entry could not be cleared.');
      }
      setEditor(undefined);
      notes.reload();
    } catch (error) { notice((error as Error).message, true); }
  }
  return <Page title={match && event ? event.name + ' · ' + match.label : match?.label ?? 'Match Strategy'} back={back}>
    {!match && <Message empty="Match unavailable" />}
    {match && <>
      {([ally, opponent] as const).map((side, index) => <View key={side} style={{ gap: 6 }}>
        {index === 1 && <Text style={[styles.caption, { alignSelf: 'center' }]}>vs</Text>}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {match[side].map(slot => <StrategyTeamCard key={slot.number} compact
            team={roster.get(slot.number) ?? { number: slot.number, name: '' }}
            own={index === 0 && slot.number === own} style={{ flex: 1, minWidth: 0 }}
            onPress={() => go({ name: 'team', number: slot.number })} />)}
        </View>
      </View>)}
      <Segmented items={['Overview', 'Whiteboards', 'Notes']} selected={tab} onSelect={setTab} />
      {tab === 'Overview' && <>
        <ScoreBar prediction={prediction.data} match={match} />
        {showForecast && <>
          <Segmented items={['Red', 'Blue']} selected={allianceName(side)} onSelect={value => setSide(value === 'Red' ? 'red' : 'blue')} />
          <Message {...prediction} retry={prediction.reload} empty={params && !prediction.data && !prediction.loading
            ? 'Not enough scouting data for a prediction' : undefined} />
          {lineup && <>
            <Row card title={allianceName(side) + ' alliance fuel'} detail={pretty(lineup.totalFuelOutputted)} />
            <Text style={styles.section}>Predicted Fuel</Text>
            <Message {...metricRanks} retry={metricRanks.reload} />
            {scheduledTeams.map(({ number }) => {
              const team = lineup.teams.find(row => row.team === number);
              const rate = metricRanks.data?.fuelPerSecond?.find(row => row.team === number)?.value;
              return <StrategyTeamCard key={number} team={roster.get(number) ?? { number, name: '' }}
                detail={pretty(team?.fuelScored)} subtitle={[
                  'Avg. points ' + pretty(team?.averagePoints), rate == null ? undefined : pretty(rate) + ' bps',
                ].filter(Boolean).join(' · ')} onPress={() => go({ name: 'team', number })} />;
            })}
          </>}
        </>}
        {match.qualification && match.phase === 'Completed' && !!official && <>
          <Text style={styles.section}>Qualification bonuses</Text>
          {rankingBonusNames.map((name, index) => {
            const status = (alliance: Alliance) => official[alliance].bonuses?.[index] == null ? '—'
              : official[alliance].bonuses?.[index] ? 'Earned' : 'Not earned';
            return <Row key={name} card title={name} subtitle={'Red: ' + status('red') + ' · Blue: ' + status('blue')} />;
          })}
        </>}
        <Button secondary label="Match Reports" onPress={() => go({ name: 'match', key: match.key })} />
      </>}
      {tab === 'Whiteboards' && <>
        <Message {...plans} retry={plans.reload} empty={plans.data === null ? 'Shared whiteboards are unavailable. Quick Whiteboard still works locally.' : undefined} />
        {plans.data && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(phases) as Phase[]).map(phase => {
            const board = readBoard(plan, phase, match.red.map(slot => slot.number), match.blue.map(slot => slot.number));
            const last = phase === 'endgame';
            return <Pressable key={phase} accessibilityRole="button" accessibilityLabel={phases[phase] + ' whiteboard'}
              style={{ width: last ? '100%' : '48%', gap: 7, paddingBottom: 10, alignItems: 'center' }}
              onPress={() => go({ name: 'match-board', key: matchKey, phase })}>
              <View style={{ backgroundColor: '#414141', borderRadius: 8, padding: 9 }}>
                <FieldBoard width={95} height={193} strokes={board.strokes}>
                  {board.markers.map(marker => <View key={marker.team} style={{ position: 'absolute',
                    left: marker.x * 95 - 2, top: marker.y * 193 - 2, width: 5, height: 5, borderRadius: 2,
                    backgroundColor: match.red.some(slot => slot.number === marker.team) ? '#a72d31' : '#3436b2' }} />)}
                </FieldBoard>
              </View>
              <Text style={styles.text}>{phases[phase]}</Text>
            </Pressable>;
          })}
        </View>}
      </>}
      {tab === 'Notes' && <>
        <SavedWorkspaceEdit admin={journal.admin} pending={journal.pending} busy={journal.busy} label="alliance note"
          onRetry={() => void recover(false)} onDiscard={() => void recover(true)}>
          {draft => <>
            <Text style={styles.section}>Team {draft.team}</Text>
            <Text selectable style={styles.text}>{draft.body || 'Clear this note'}</Text>
          </>}
        </SavedWorkspaceEdit>
        <Message {...notes} retry={notes.reload} empty={!ownMatch ? 'Alliance notes are only available for your team’s matches' :
          notes.data === null ? 'Shared alliance notes are unavailable' : actual && !actual.teams.length ? 'No alliance notes available' : undefined} />
        {actual?.teams.map(team => <View key={team} style={[styles.card, { gap: 6 }]}>
          <Row title={String(team)} subtitle={roster.get(team)?.name}
            onPress={journal.admin && !journal.locked ? () => setEditor({ team, body: actual.notes[String(team)] ?? '' }) : undefined} />
          {!!actual.notes[String(team)] && <Text style={styles.text}>{actual.notes[String(team)]}</Text>}
        </View>)}
      </>}
    </>}
    <Dialog open={!!editor} title={editor ? 'Team ' + editor.team : ''} close={() => { if (!journal.busy) setEditor(undefined); }}>
      {editor && <DialogContents>
        <Field label="Notes" multiline value={editor.body} onChangeText={body => setEditor({ ...editor, body })} />
        <Button label="Save Note" disabled={journal.locked || editor.body.length > 10000} onPress={() => void save()} />
      </DialogContents>}
    </Dialog>
  </Page>;
}
