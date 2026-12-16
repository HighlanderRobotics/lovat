import * as competition from '../../lib/api/competition';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Card, Radio } from '@highlanderrobotics/magnolia-react-native/v2';
import { shareCsv } from '../../lib/shareCsv';
import { Button, Message, Page, Segmented, colors, styles } from '../../components/ui';
import { useDashboard } from '../../lib/navigation/navigation';

const formats = [
  { id: 'reportcsv', title: 'By report', description: 'Each row is one report’s data' },
  { id: 'csvplain', title: 'By team', description: 'Each row is one team’s data' },
] as const;
type Format = typeof formats[number]['id'];
const phases = ['All', 'Auto', 'Teleop'];
export function ExportData() {
  const { back, event, notice } = useDashboard();
  const [format, setFormat] = useState<Format>('reportcsv');
  const [phase, setPhase] = useState(phases[0]);
  const [busy, setBusy] = useState(false);
  async function share() {
    if (busy || !event) return;
    setBusy(true);
    try {
      const query = new URLSearchParams({ tournamentKey: event.key });
      if (phase !== 'All') query.set(phase.toLowerCase(), '');
      const csv = await competition.exportAnalysis(format, query);
      await shareCsv(event.key + '-' + format + '-' + phase.toLowerCase(), csv);
    } catch (cause) { notice((cause as Error).message, true); }
    finally { setBusy(false); }
  }
  return <Page title="Export Data" back={back} footer={<View style={styles.flexText}>
    <Button label="Export Data" disabled={!event || busy} onPress={() => void share()} />
  </View>}>
    {!event && <Message empty="Choose a tournament" />}
    <View accessibilityRole="radiogroup" accessibilityLabel="Export format" style={{ gap: 10 }}>
      {formats.map(item => <Card key={item.id} style={{ padding: 7, paddingBottom: 12, gap: 0, borderRadius: 10,
        borderColor: item.id === format ? colors.accent : colors.border, backgroundColor: item.id === format ? '#34313d' : colors.panel }}>
        <Radio label={item.title} value={item.id} checked={item.id === format} disabled={busy} onValueChange={() => setFormat(item.id)} />
        <Text style={[styles.caption, { marginLeft: 36 }]}>{item.description}</Text>
      </Card>)}
    </View>
    <Segmented items={phases} selected={phase} onSelect={setPhase} />
  </Page>;
}
