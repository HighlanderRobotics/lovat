import { useState } from 'react';
import { Text, View } from 'react-native';
import { Field } from '../edit';
import { Button, Message, Row, Search, Segmented, styles } from '../ui';
import { allianceStations, type AllianceCommand, type AllianceState, type PartnerShift } from '../../lib/api/scouting-alliance';

type Submit = (command: AllianceCommand) => Promise<boolean>;

export function AvailabilityEditor({ state, busy, submit }: { state: AllianceState['availability']; busy: boolean; submit: Submit }) {
  const [draft, setDraft] = useState({ looking: state.looking, note: state.note ?? '', contact: state.contact ?? '' });
  return <View style={[styles.card, { gap: 8 }]}>
    <Text style={styles.section}>Your availability</Text>
    <Segmented items={['Not listed', 'Looking']} selected={draft.looking ? 'Looking' : 'Not listed'}
      onSelect={value => setDraft(prior => ({ ...prior, looking: value === 'Looking' }))} />
    <Field label="Capacity note" placeholder="We can scout 2 robots per match" value={draft.note} maxLength={160}
      editable={!busy} onChangeText={note => setDraft(prior => ({ ...prior, note }))} />
    <Field label="Team contact" placeholder="Team email, phone, or Discord" value={draft.contact} maxLength={160}
      editable={!busy} autoCapitalize="none" onChangeText={contact => setDraft(prior => ({ ...prior, contact }))} />
    <Text style={styles.caption}>Only alliance leads see your contact. Follow FIRST Youth Protection (YPP): use a team-managed contact, not a student’s personal details.</Text>
    <Button label="Save availability" disabled={busy} onPress={() => void submit({ action: 'availability', ...draft, note: draft.note.trim(), contact: draft.contact.trim() })} />
  </View>;
}

export function AllianceDirectory({ data, busy, submit }: { data: AllianceState; busy: boolean; submit: Submit }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const teams = data.teams.filter(team => team.teamNumber !== data.ownTeamNumber && (
    data.alliance ? !team.allianceId : (team.looking || team.allianceId)
  ) && (!term || String(team.teamNumber).includes(term) || team.name.toLowerCase().includes(term)))
    .sort((a,b) => Number(b.looking) - Number(a.looking) || a.teamNumber - b.teamNumber);
  return <View style={{ gap: 8 }}>
    <Text style={styles.section}>{data.alliance ? 'Teams at this event' : 'Find an alliance'}</Text>
    <Search value={query} onChange={setQuery} placeholder="Search teams" />
    {!teams.length && <Message empty={term ? 'No matching teams' : 'No teams listed yet'} />}
    {teams.map(team => {
      const pending = data.pending.some(item => item.teamNumber === team.teamNumber ||
        (!data.alliance && item.allianceId === team.allianceId));
      const action = data.alliance ? { action: 'invite', teamNumber: team.teamNumber } as const :
        team.allianceId ? { action: 'request', allianceId: team.allianceId } as const : null;
      return <Row card key={team.teamNumber} title={team.teamNumber + ' · ' + team.name}
        subtitle={[team.looking ? 'Looking for an alliance' : team.allianceId ? 'Has an alliance' : '', team.note].filter(Boolean).join(' · ') || undefined}
        trailing={action && (pending
          ? <Text style={styles.caption}>Pending</Text>
          : <Button label={data.alliance ? 'Invite' : 'Request'} secondary disabled={busy} onPress={() => void submit(action)} />)} />;
    })}
  </View>;
}

export function PartnerShiftList({ shifts, teamLabel }: { shifts: PartnerShift[]; teamLabel: (team: number) => string }) {
  if (!shifts.length) return <Message empty="No partner shifts scheduled" />;
  return <View style={{ gap: 8 }}>
    {shifts.map((shift, index) => <Row
      key={shift.teamNumber + ':' + shift.startOrdinal + ':' + shift.endOrdinal + ':' + index}
      card title={teamLabel(shift.teamNumber)} detail={'Shift range ' + shift.startOrdinal + '–' + shift.endOrdinal}
      subtitle={allianceStations.filter(station => shift.slots[station]?.length)
        .map(station => station + ': ' + shift.slots[station].join(', ')).join(' · ') || 'Unassigned'} />)}
  </View>;
}
