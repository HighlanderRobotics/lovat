import * as competition from '../../lib/api/competition';
import { formatStatistic } from '../../lib/format-statistic';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { IconButton, Message, Page, Search, Segmented, TeamLogo, styles } from '../../components/ui';
import { useLoad } from '../../lib/data/load';
import { teamSearch, useDashboard } from '../../lib/navigation/navigation';
import { qualificationRecord } from '../../features/competition/qualification-scores';
import { type Qualified } from '../../features/competition/analysis-display-model';

const rankingModes = ['Official Rank', 'Average Score', 'Record'];
export function Rankings() {
  const { back, roster, standings, rankingsState, event, go } = useDashboard();
  const [mode, setMode] = useState(rankingModes[0]);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const official = mode === rankingModes[0];
  const extras = useLoad(event && !official ? event.key + ':' + mode : null, signal => competition.qualificationStandings<Qualified>(event!.key, mode === rankingModes[1] ? 'average-score' : 'record', signal));
  const allowed = new Set(teamSearch(roster.values(), query).map(team => team.number));
  const list = official ? standings.map(row => ({ number: row.number, rank: row.rank, detail: row.rankingPoints == null ? undefined : formatStatistic(row.rankingPoints) + ' RP' + (row.matchesPlayed == null ? '' : ' / ' + row.matchesPlayed + ' QM') }))
    : (extras.data ?? []).map(row => ({ number: row.teamNumber, rank: row.rank, detail: mode === rankingModes[1] ? formatStatistic(row.value) : qualificationRecord(row) }));
  const state = official ? rankingsState : extras;
  const filtered = list.filter(row => !query.trim() || allowed.has(row.number) || String(row.number).includes(query.trim()));
  return <Page title="Teams" back={back}
    wideActions action={<View style={{ flexDirection: 'row' }}>
      <IconButton label="Favorite Teams" icon="FavoriteFilled" onPress={() => go({ name: 'favorites' })} />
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
          <Text style={styles.text} numberOfLines={1}>{team.displayNumber ?? team.number}{team.displayNumber ? ' · ' + team.number : team.name ? ' - ' + team.name : ''} ›</Text>
          {!!row.detail && <Text style={styles.caption}>{row.detail}</Text>}
        </View>
        <Text style={[styles.section, { width: 39, textAlign: 'center', fontSize: 23 }]}>{row.rank ?? '—'}</Text>
      </Pressable>;
    })}
  </Page>;
}
