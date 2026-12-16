import { ListSeparator } from '../../components/ListSeparator';
import { useMemo,useRef,useState } from 'react';
import { ActivityIndicator,FlatList,RefreshControl } from 'react-native';
import { IconButton,MatchCard,Message,Page,Search,Segmented,colors,styles } from '../../components/ui';
import type { Match } from '../../lib/api';
import { useDashboard } from '../../lib/navigation/navigation';
import type { ScheduleFilter } from '../../features/competition/match-level';
import { filterSchedule } from '../../features/competition/schedule-filter';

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
      ItemSeparatorComponent={ListSeparator}
      renderItem={({ item }) => <MatchCard coverage={!scheduleState.unconfirmed} match={item} names={roster} onPress={() => go({ name: 'match', key: item.key })} />}
    />
  </Page>;
}
