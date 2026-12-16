import * as competition from '../../lib/api/competition';
import { Text, View } from 'react-native';
import { Message, colors, styles } from '../ui';
import { type Match, type Team } from '../../lib/api';
import { useLoad } from '../../lib/data/load';
import { allianceStats, notesForMatch } from '../../features/competition/post-match-review';

export function PostMatchReview({ match, side, roster, viewerTeam }: {
  match: Match; side: 'red' | 'blue'; roster: ReadonlyMap<number, Team>; viewerTeam?: number;
}) {
  return <View style={{ gap: 8 }}>
    <Text style={styles.section}>{side === 'red' ? 'Red' : 'Blue'} Alliance Stats</Text>
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {allianceStats(match.scores?.[side]).map(({ label, value }) =>
        <View key={label} style={[styles.card, { flex: 1, alignItems: 'center', paddingHorizontal: 3 }]}>
          <Text style={styles.section} accessibilityLabel={label + ': ' + (value ?? 'unavailable')}>{value ?? '—'}</Text>
          <Text style={styles.caption}>{label}</Text>
        </View>)}
    </View>
    <Text style={styles.section}>Match Notes</Text>
    {match[side].map((station, index) => <TeamMatchNotes key={station.number + ':' + index}
      number={station.number} name={roster.get(station.number)?.name} matchKey={match.key} viewerTeam={viewerTeam} />)}
  </View>;
}

function TeamMatchNotes({ number, name, matchKey, viewerTeam }: { number: number; name?: string; matchKey: string; viewerTeam?: number }) {
  const notes = useLoad(matchKey + ':' + number + ':' + (viewerTeam ?? ''), async signal => {
    const value = await competition.teamNotes(number, undefined, signal);
    // Error codes on the legacy route are sometimes returned as data.
    if (!Array.isArray(value)) {
      if (value && typeof value === 'object' && 'error' in value && value.error === 'NO_DATA_FOR_TEAM') return [];
      throw new Error('Could not load notes for this team.');
    }
    return notesForMatch(value, matchKey, viewerTeam);
  });
  return <View style={[styles.card, { gap: 6 }]}>
    <Text numberOfLines={1} style={styles.text}>{name ? number + ' · ' + name : String(number)}</Text>
    <Message {...notes} retry={notes.reload} empty={notes.data?.length === 0 ? 'No notes for this match' : undefined} />
    {notes.data?.map(({ text, kind, author }, index) => <View key={index} style={{ gap: 3,
      borderTopColor: colors.border, borderTopWidth: 1, paddingTop: 6 }}>
      <Text style={styles.text}>{text}</Text>
      <Text style={styles.caption}>{[kind === 'Robot issue' ? kind : null, author].filter(Boolean).join(' · ') || 'Scouting note'}</Text>
    </View>)}
  </View>;
}
