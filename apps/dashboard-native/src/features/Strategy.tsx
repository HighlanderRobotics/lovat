import { SavedWorkspaceEdit } from './SavedWorkspaceEdit';
import { useAllianceNoteSave } from './usePublicationSaves';
import type { NoteSnapshot } from './workspace-draft-scopes';
import { predictionQuery, type Prediction } from './prediction-data';
import { useState } from 'react';
import { Card, Text as MagnoliaText } from '@highlanderrobotics/magnolia-react-native/v2';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { Button, Dialog, IconButton, Message, Page, Row, Search, Segmented, TeamLogo, colors, styles } from '../components/ui';
import { DialogContents, Field } from '../components/edit';
import { request, workspace, type Team, type Match } from '../lib/api';
import { useLoad } from '../lib/load';
import { teamSearch, useDashboard } from '../lib/navigation';
import { TeamRow } from './Home';

import { TeamTint } from '../components/TeamTint';
import { FieldBoard } from './Whiteboard';
import { phases, readBoard, type Phase, type Plan } from './strategy-board';

const pretty = (value?: number | null) => value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 1 });

export function Strategy() {
  const { go, profile } = useDashboard();
  return <Page title="Strategy" large>
    <Text style={styles.section}>Match Strategy</Text>
    <Row title="Match Plans" card onPress={() => go({ name: 'strategy-plan' })} />
    {profile.role === 'SCOUTING_LEAD' && <Row title="Quick Whiteboard" card onPress={() => go({ name: 'quick-board' })} />}
    <Text style={styles.section}>Analysis</Text>
    <Row title="Predicted Qualification Rankings" card onPress={() => go({ name: 'predicted-rankings' })} />
    <Row title="Match Predictor" card onPress={() => go({ name: 'predictor' })} />
    <Row title="Alliance Viewer" card onPress={() => go({ name: 'alliance-viewer' })} />
    <Row title="Alliance Selections" card onPress={() => go({ name: 'alliances' })} />
    <Row title="Export Data" card onPress={() => go({ name: 'export-data' })} />
  </Page>;
}

export function MatchPlans() {
  const { profile, matches, roster, back, go } = useDashboard();
  const [query, setQuery] = useState('');
  const own = profile.team?.team.number;
  const rows = matches.filter(match => [...match.red, ...match.blue].some(slot => slot.number === own))
    .filter(match => match.label.toLowerCase().includes(query.trim().toLowerCase()));
  return <Page title="Match Plans" back={back} compact>
    <Search placeholder="Search match plans" value={query} onChange={setQuery} />
    {rows.map(match => <Row key={match.key} title={match.label} subtitle={[...match.red, ...match.blue].map(slot => roster.get(slot.number)?.number ?? slot.number).join(', ')}
      card onPress={() => go({ name: 'match-strategy', key: match.key })} />)}
    {!rows.length && <Message empty="No match plans" />}
  </Page>;
}

type Forecast = { teamNumber: number; rankingPoints: number | null; matchesPlayed: number; wins: number; losses: number; ties: number };
export function PredictedRankings() {
  const { event, back, roster } = useDashboard();
  const [ranking, setRanking] = useState('Rankings');
  const [query, setQuery] = useState('');
  const result = useLoad(event?.key ?? null, signal => request<Forecast[]>(
    '/v1/analysis/qualrankingprediction?' + new URLSearchParams({ tournamentKey: event!.key }), { signal }));
  const numbers = new Set(teamSearch(roster.values(), query).map(team => team.number));
  const ordered = [...(result.data ?? [])].sort((a, b) => (b.rankingPoints ?? -Infinity) - (a.rankingPoints ?? -Infinity) || b.wins - a.wins || a.teamNumber - b.teamNumber);
  let rank = 0;
  const rows = ordered.map((team, index) => {
    if (index === 0 || team.rankingPoints !== ordered[index - 1].rankingPoints) rank = index + 1;
    return { ...team, rank };
  })
    .filter(row => !query.trim() || numbers.has(row.teamNumber) || String(row.teamNumber).includes(query.trim()));
  return <Page title="Predicted Qual Rankings" back={back} compact>
    <Segmented items={['Rankings', 'RPs', 'Record']} selected={ranking} onSelect={setRanking} />
    <Search placeholder="Search teams" value={query} onChange={setQuery} />
    <Message {...result} retry={result.reload} empty={result.data && !rows.length ? 'No rankings available' : undefined} />
    {rows.map(row => <View key={row.teamNumber} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={styles.flexText}><TeamRow number={row.teamNumber} detail={ranking === 'Rankings' ? String(row.rank) :
        ranking === 'RPs' ? pretty(row.rankingPoints) : [row.wins, row.losses, row.ties].join('–')} /></View>
    </View>)}
  </Page>;
}

type Alliance = 'red' | 'blue';
const roles = ['Cycling', 'Scoring', 'Feeding', 'Defending', 'Immobile'];
const allianceName = (side: Alliance) => side === 'red' ? 'Red' : 'Blue';

function ScoreBar({ prediction, match }: { prediction?: Prediction; match?: Match }) {
  const complete = match?.phase === 'Completed' && match.scores;
  const red = complete ? match.scores?.red.score : prediction?.redAlliance.totalPoints;
  const blue = complete ? match.scores?.blue.score : prediction?.blueAlliance.totalPoints;
  const redChance = prediction?.redWinning;
  const blueChance = prediction?.blueWinning;
  const split = redChance != null && Number.isFinite(redChance)
    ? Math.max(0.18, Math.min(0.82, redChance)) : 0.5;
  return <View style={{ borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: colors.border,
    minHeight: 44, flexDirection: 'row', alignItems: 'stretch' }}>
    <View style={{ flex: split, backgroundColor: colors.red, justifyContent: 'center', paddingLeft: 12 }}>
      {!complete && redChance != null && <Text style={styles.text}>{Math.round(redChance * 100)}%</Text>}
    </View>
    <View style={{ flex: 1 - split, backgroundColor: colors.blue, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 12 }}>
      {!complete && blueChance != null && <Text style={styles.text}>{Math.round(blueChance * 100)}%</Text>}
    </View>
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={[styles.text, { fontSize: 20 }]}>{pretty(red)} - {pretty(blue)}</Text>
      {!complete && <Text style={[styles.caption, { fontSize: 10, lineHeight: 12 }]}>Predicted</Text>}
    </View>
  </View>;
}

function StrategyTeamCard({ team, detail, subtitle, onPress, style, compact = false, own = false }: {
  team?: Team; detail?: string; subtitle?: string; onPress: () => void; style?: ViewStyle; compact?: boolean; own?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={team ? 'Team ' + team.number : 'Choose team'}
    accessibilityHint={team?.name} onPress={onPress} style={style} testID={compact ? 'strategy-lineup-team' : undefined}>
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
      </> : <MagnoliaText numberOfLines={1} style={[styles.caption, { textAlign: 'center', flex: 1 }]}>Choose Team</MagnoliaText>}
    </Card>
  </Pressable>;
}

export function Predictor({ allianceOnly }: { allianceOnly: boolean }) {
  const { back, roster, go, predictionRequests } = useDashboard();
  const [slots, setSlots] = useState<(number | null)[]>(Array(allianceOnly ? 3 : 6).fill(null));
  const [picker, setPicker] = useState<number>();
  const [query, setQuery] = useState('');
  const [side, setSide] = useState<Alliance>('blue');
  const params = predictionQuery(slots, allianceOnly);
  const matchResult = useLoad(predictionRequests.key(allianceOnly ? null : params), signal => predictionRequests.match(params!, signal));
  const allianceResult = useLoad(predictionRequests.key(allianceOnly ? params : null), signal => predictionRequests.alliance(params!, signal));
  const data = allianceOnly ? allianceResult : matchResult;
  const predicted = matchResult.data;
  const analysis = allianceOnly ? allianceResult.data : side === 'red' ? predicted?.redAlliance : predicted?.blueAlliance;
  const show = (offset: number) => <View style={{ flex: 1, gap: 5, flexDirection: allianceOnly ? 'row' : 'column' }}>
    {slots.slice(offset, offset + 3).map((number, index) => <StrategyTeamCard key={index}
      team={number == null ? undefined : roster.get(number) ?? { number, name: '' }}
      compact style={allianceOnly ? { flex: 1, minWidth: 0 } : undefined}
      onPress={() => { setQuery(''); setPicker(offset + index); }} />)}
  </View>;
  return <Page title={allianceOnly ? 'Alliance Viewer' : 'Match Predictor'} back={back}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      {show(0)}
      {!allianceOnly && <><Text style={styles.caption}>vs</Text>{show(3)}</>}
    </View>
    {!allianceOnly && <>
      <ScoreBar prediction={predicted} />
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
      {analysis.teams?.map(team => <StrategyTeamCard key={team.team} team={roster.get(team.team) ?? { number: team.team, name: '' }}
        detail={pretty(allianceOnly ? team.averagePoints : team.fuelScored)}
        subtitle={roles[team.role ?? -1] ? [roster.get(team.team)?.name, roles[team.role!]].filter(Boolean).join(' · ') : undefined}
        onPress={() => go({ name: 'team', number: team.team })} />)}
    </>}
    <Dialog open={picker !== undefined} close={() => setPicker(undefined)} title="Select Team">
      <Search placeholder="Search teams" value={query} onChange={setQuery} />
      <DialogContents>
        {teamSearch(roster.values(), query).filter(team => !slots.includes(team.number)).slice(0, 30).map(team => <StrategyTeamCard key={team.number} team={team} onPress={() => {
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
  const opponent = ally === 'red' ? 'blue' : 'red';
  const [tab, setTab] = useState('Overview');
  const [side, setSide] = useState<Alliance>(ally);
  const params = current && tab === 'Overview' && match ? predictionQuery([...match.red, ...match.blue].map(slot => slot.number), false) : null;
  const prediction = useLoad(predictionRequests.key(params), signal => predictionRequests.match(params!, signal));
  const lineup = side === 'red' ? prediction.data?.redAlliance : prediction.data?.blueAlliance;

  const [editor, setEditor] = useState<{ team: number; body: string }>();
  const journal = useAllianceNoteSave(matchKey, current && tab === 'Notes');
  const path = '/v1/manager/alliance-notes/' + encodeURIComponent(matchKey);
  const notes = useLoad(current && tab === 'Notes' ? path : null, signal => request<NoteSnapshot>(path, { signal }));
  const plans = useLoad(current && tab === 'Whiteboards' ? matchKey : null, signal => workspace<Plan>('strategies', signal));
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
        <Segmented items={['Red', 'Blue']} selected={allianceName(side)} onSelect={value => setSide(value === 'Red' ? 'red' : 'blue')} />
        <Message {...prediction} retry={prediction.reload} empty={params && !prediction.data && !prediction.loading ? 'Not enough scouting data for a prediction' : undefined} />
        {lineup && <>
          <Text style={styles.section}>Predicted Fuel</Text>
          {lineup.teams?.map(team => <StrategyTeamCard key={team.team} team={roster.get(team.team) ?? { number: team.team, name: '' }}
            detail={pretty(team.fuelScored)} subtitle={roles[team.role ?? -1] ? [roster.get(team.team)?.name, roles[team.role!]].filter(Boolean).join(' · ') : undefined}
            onPress={() => go({ name: 'team', number: team.team })} />)}
        </>}
        {match.qualification && match.phase === 'Completed' && !!match.scores?.[side].rankingBonuses?.length && <>
          <Text style={styles.section}>Qualification bonuses</Text>
          {match.scores[side].rankingBonuses?.map((earned, index) => <Row key={index} card title={['Energized', 'Supercharged', 'Traversal'][index] ?? 'Ranking point'}
            detail={earned ? 'Earned' : 'Not earned'} />)}
        </>}
        <Button secondary label="Match Reports" onPress={() => go({ name: 'match', key: match.key })} />
      </>}
      {tab === 'Whiteboards' && <>
        <Message {...plans} retry={plans.reload} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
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
        </View>
      </>}
      {tab === 'Notes' && <>
        <SavedWorkspaceEdit admin={journal.admin} pending={journal.pending} busy={journal.busy} label="alliance note"
          onRetry={() => void recover(false)} onDiscard={() => void recover(true)}>
          {draft => <>
            <Text style={styles.section}>Team {draft.team}</Text>
            <Text selectable style={styles.text}>{draft.body || 'Clear this note'}</Text>
          </>}
        </SavedWorkspaceEdit>
        <Message {...notes} retry={notes.reload} />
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
