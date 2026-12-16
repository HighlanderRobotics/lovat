import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Button, IconButton, MatchCard, Message, Page, TeamLogo, colors, styles } from '../../components/ui';
import { TeamTint } from '../../components/TeamTint';
import { request } from '../../lib/api';
import { useLoad } from '../../lib/load';
import { useDashboard } from '../../lib/navigation';
import { includesScheduleMatch } from '../match-level';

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
        <Image source={require('../../../assets/no-alliances.png')} accessible={false} contentFit="contain"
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
