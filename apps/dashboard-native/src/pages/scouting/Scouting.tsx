import { CoverageSchedule,coverageLayout as matrix } from '../../components/scouting/ScoutingCoverage';
import { Directory,DirectoryDialog,type DirectoryMode } from '../../components/scouting/ScouterDirectory';
import { useState } from 'react';
import { ScrollView,View } from 'react-native';
import { Button,IconButton,Page,Segmented,styles } from '../../components/ui';
import { useDashboard } from '../../lib/navigation/navigation';
import { ScouterReports } from '../../components/scouting/ScouterReportList';

const tabs = ['Schedule', 'Scouters', 'Responses'];
export function Scouting({ current }: { current: boolean }) {
  const { profile, go } = useDashboard();
  const [tab, setTab] = useState(tabs[0]);
  const [dialog, setDialog] = useState<DirectoryMode>();
  const [generation, setGeneration] = useState(0);
  const admin = profile.role === 'SCOUTING_LEAD';
  return <Page title="Scouting" large wideActions scroll={false}
    action={<View style={{ flexDirection: 'row' }}>
      {tab === 'Scouters' && <IconButton label="Archived scouters" icon="Archive" onPress={() => go({ name: 'scouters', archived: true })} />}
      <IconButton label="Scan QR codes" icon="Scan" onPress={() => go({ name: 'report-scanner' })} />
    </View>}
    sticky={<Segmented items={tabs} selected={tab} onSelect={setTab} />}
    footerStyle={tab === 'Schedule' ? styles.assignmentFooter : undefined}
    footer={admin && tab !== 'Responses' ? <View style={styles.flexText}>
      <Button label={tab === 'Schedule' ? 'Manage assignments' : 'Add scouter'}
        onPress={() => tab === 'Schedule' ? go({ name: 'shifts' }) : setDialog({ kind: 'add' })} />
    </View> : undefined}>
    <View style={[styles.flexText, tab !== 'Schedule' && matrix.hidden]}><CoverageSchedule current={current && tab === 'Schedule'} hasFooter={admin} /></View>
    <ScrollView style={[styles.flexText, tab !== 'Scouters' && matrix.hidden]} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      <Directory archived={false} current={current && tab === 'Scouters'} revision={generation}
        onArchive={admin ? person => setDialog({ kind: 'archive', person }) : undefined} />
    </ScrollView>
    <ScrollView style={[styles.flexText, tab !== 'Responses' && matrix.hidden]} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      <ScouterReports current={current && tab === 'Responses'} />
    </ScrollView>
    {!!dialog && <DirectoryDialog mode={dialog} archived={false} close={() => setDialog(undefined)} saved={() => {
      setDialog(undefined); setGeneration(value => value + 1);
    }} />}
  </Page>;
}

export function Scouters({ archived, current }: { archived: boolean; current: boolean }) {
  const { back, profile } = useDashboard();
  const [dialog, setDialog] = useState<DirectoryMode>();
  const [generation, setGeneration] = useState(0);
  return <Page title={archived ? 'Archived Scouters' : 'Scouters'} back={back}>
    <Directory archived={archived} current={current} revision={generation}
      onArchive={profile.role === 'SCOUTING_LEAD' ? person => setDialog({ kind: 'archive', person }) : undefined} />
    {!!dialog && <DirectoryDialog mode={dialog} archived={archived} close={() => setDialog(undefined)} saved={() => {
      setDialog(undefined); setGeneration(value => value + 1);
    }} />}
  </Page>;
}
