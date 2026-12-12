import { useState } from 'react';
import { View } from 'react-native';
import { shareCsv } from '../lib/shareCsv';
import { Button, Message, Page, Row, Segmented, styles } from '../components/ui';
import { request } from '../lib/api';
import { useDashboard } from '../lib/navigation';

const formats = { 'Team Averages': 'csvplain', 'Individual Reports': 'reportcsv', 'Match Data': 'matchcsv' };
const phases = ['All', 'Auto', 'Teleop'];
export function ExportData() {
  const { back, event, notice } = useDashboard();
  const [format, setFormat] = useState<keyof typeof formats>('Team Averages');
  const [phase, setPhase] = useState(phases[0]);
  const [busy, setBusy] = useState(false);
  async function share() {
    if (busy || !event) return;
    setBusy(true);
    try {
      const query = new URLSearchParams({ tournamentKey: event.key });
      if (phase !== 'All') query.set(phase.toLowerCase(), '');
      const csv = await request<string>('/v1/analysis/' + formats[format] + '?' + query);
      await shareCsv(event.key + '-' + formats[format] + '-' + phase.toLowerCase(), csv);
    } catch (cause) { notice((cause as Error).message, true); }
    finally { setBusy(false); }
  }
  return <Page title="Export Data" back={back} footer={<View style={styles.flexText}>
    <Button label="Export Data" disabled={!event || busy} onPress={() => void share()} />
  </View>}>
    {!event && <Message empty="Choose a tournament" />}
    {(Object.keys(formats) as (keyof typeof formats)[]).map(item => <Row key={item} title={item} card
      detail={item === format ? '✓' : undefined} onPress={() => setFormat(item)} />)}
    <Segmented items={phases} selected={phase} onSelect={setPhase} />
  </Page>;
}
