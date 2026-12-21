import { useRef, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { Text, View } from 'react-native';
import { Button, Dialog, IconButton, Message, Page, Row, styles } from '../../components/ui';
import { DialogContents } from '../../components/edit';
import { AllianceDirectory, AvailabilityEditor, PartnerShiftList } from '../../components/scouting/ScoutingAlliancePanels';
import { useDashboard } from '../../lib/navigation/navigation';
import { useLoad } from '../../lib/data/load';
import { ApiError } from '../../lib/request-error';
import { changeScoutingAlliance, readScoutingAlliance, type AllianceCommand } from '../../lib/api/scouting-alliance';

export function ScoutingAlliance({ current }: { current: boolean }) {
  const { event, profile, back } = useDashboard();
  const allowed = profile.role === 'SCOUTING_LEAD';
  if (!allowed || !event) return <Page title="Scouting Alliance" back={back}>
    <Message empty={allowed ? 'Choose a tournament' : 'Scouting leads only'} />
  </Page>;
  return <AllianceScreen key={profile.id + ':' + (profile.team?.team.number ?? '') + ':' + event.key}
    event={event.key} name={event.name} current={current} back={back} />;
}

function AllianceScreen({ event, name, back, current }: { event: string; name: string; back: () => void; current: boolean }) {
  const result = useLoad(current ? event : null, signal => readScoutingAlliance(event, signal));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [leaving, setLeaving] = useState(false);
  const [showInvites, setShowInvites] = useState(false);
  const [showPartnerShifts, setShowPartnerShifts] = useState(false);
  const pending = useRef(false);
  const attempt = useRef<{ command: string; key: string } | null>(null);
  const data = result.data;
  async function submit(command: AllianceCommand) {
    if (!current || pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    const signature = JSON.stringify(command);
    if (attempt.current?.command !== signature) attempt.current = { command: signature, key: randomUUID() };
    try {
      await changeScoutingAlliance(event, command, attempt.current.key);
      attempt.current = null;
      result.reload();
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status < 500) attempt.current = null;
      setError(cause instanceof Error ? cause.message : 'Could not update the alliance.');
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const teamLabel = (teamNumber: number) => {
    const team = data?.teams.find(item => item.teamNumber === teamNumber);
    return team?.name ? teamNumber + ' · ' + team.name : 'Team ' + teamNumber;
  };
  return <Page title="Scouting Alliance" back={back} action={<IconButton label="Refresh alliance" icon="Refresh"
    onPress={result.reload} spinning={result.loading} disabled={busy} />}>
    <Text style={styles.caption}>{name}</Text>
    <Message {...result} retry={result.reload} />
    {error && <Message error={error} />}
    {data && <>
      {data.alliance ? <>
        <Text style={styles.section}>Your alliance</Text>
        {data.alliance.members.map(number => <Row key={number} card title={teamLabel(number)}
          subtitle={number === data.ownTeamNumber ? 'Your team' : data.teams.find(team => team.teamNumber === number)?.contact ?? undefined} />)}
        <Button label={showPartnerShifts ? 'Hide partner shifts' : 'Partner shifts'} secondary disabled={busy}
          onPress={() => setShowPartnerShifts(!showPartnerShifts)} />
        {showPartnerShifts && <PartnerShiftList shifts={data.partnerShifts} teamLabel={teamLabel} />}
        <Button label={showInvites ? 'Hide teams' : 'Invite teams'} secondary disabled={busy} onPress={() => setShowInvites(!showInvites)} />
        {showInvites && <AllianceDirectory data={data} busy={busy} submit={submit} />}
      </> : <>
        <Button label="Create alliance" disabled={busy} onPress={() => void submit({ action: 'create' })} />
        <AllianceDirectory data={data} busy={busy} submit={submit} />
      </>}
      {!!data.pending.length && <>
        <Text style={styles.section}>Invites and requests</Text>
        {data.pending.map(item => <View key={item.id} style={[styles.card, { gap: 8 }]}>
          <Text style={styles.text}>{teamLabel(item.teamNumber)}</Text>
          <Text style={styles.caption}>{item.direction === 'incoming'
            ? item.kind === 'invite' ? 'Alliance invitation' : 'Request to join'
            : item.kind === 'invite' ? 'Invite sent' : 'Join request sent'}</Text>
          {item.direction === 'incoming' && <Button label={item.kind === 'invite' ? 'Join alliance' : 'Approve request'}
            disabled={busy} onPress={() => void submit({ action: 'accept', pendingId: item.id })} />}
          <Button label={item.direction === 'incoming' ? 'Decline' : 'Cancel'} secondary disabled={busy}
            onPress={() => void submit({ action: 'decline', pendingId: item.id })} />
        </View>)}
      </>}
      <AvailabilityEditor state={data.availability} busy={busy} submit={submit} />
      {data.alliance && <Button label="Leave alliance" danger secondary disabled={busy} onPress={() => setLeaving(true)} />}
    </>}
    <Dialog title="Leave scouting alliance?" open={leaving && !!data?.alliance} close={() => setLeaving(false)}>
      <DialogContents>
        <Text style={styles.text}>You’ll stop seeing partner assignments. Your team keeps its shifts and reports.</Text>
        {error && <Message error={error} />}
        <Button label="Leave alliance" danger disabled={busy} onPress={async () => {
          if (await submit({ action: 'leave' })) { setLeaving(false); setShowInvites(false); setShowPartnerShifts(false); }
        }} />
        <Button label="Cancel" secondary disabled={busy} onPress={() => setLeaving(false)} />
      </DialogContents>
    </Dialog>
  </Page>;
}
