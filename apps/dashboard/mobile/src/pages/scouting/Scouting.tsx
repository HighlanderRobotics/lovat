import { CoverageSchedule } from '../../components/scouting/ScoutingCoverage';
import { Directory,DirectoryDialog,type DirectoryMode } from '../../components/scouting/ScouterDirectory';
import { useEffect, useState } from 'react';
import { AppState,StyleSheet,View } from 'react-native';
import { Button,IconButton,Page,Segmented,flaggedColor,styles } from '../../components/ui';
import { useDashboard } from '../../lib/navigation/navigation';
import { ScouterReports } from '../../components/scouting/ScouterReportList';
import { SlidingTabContent } from '../../components/navigation/SlidingTabContent';

import { readScoutingAlliance } from '../../lib/api/scouting-alliance';
import { useLoad } from '../../lib/data/load';

const tabs = ['Schedule', 'Scouters', 'Responses'];
export function Scouting({ current }: { current: boolean }) {
  const { profile, event, go } = useDashboard();
  const [tab, setTab] = useState(tabs[0]);
  const [dialog, setDialog] = useState<DirectoryMode>();
  const [generation, setGeneration] = useState(0);
  const admin = profile.role === 'SCOUTING_LEAD';
  const scope = current && admin && event
    ? JSON.stringify([profile.id, profile.team?.team.number, event.key]) : null;
  const alliance = useLoad(scope, signal => readScoutingAlliance(event!.key, signal), true);
  useEffect(() => {
    if (!scope) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') alliance.reload();
    }, 30_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') alliance.reload();
    });
    return () => { clearInterval(timer); subscription.remove(); };
    // The event and lead identity are encoded in scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);
  const hasPending = alliance.data?.pending.some(item => item.direction === 'incoming') ?? false;
  return <Page title="Scouting" large wideActions scroll={false}
    action={<View style={{ flexDirection: 'row' }}>
      {tab === 'Scouters' && <IconButton label="Archived scouters" icon="Archive" onPress={() => go({ name: 'scouters', archived: true })} />}
      {admin && event && tab !== 'Scouters' && <View>
        <IconButton label={hasPending ? 'Scouting alliance, pending requests or invites' : 'Scouting alliance'}
          icon="ScoutingAlliance" onPress={() => go({ name: 'scouting-alliance' })} />
        {hasPending && <View testID="scouting-alliance-pending-dot" pointerEvents="none" style={scoutingStyles.pendingDot} />}
      </View>}
      <IconButton label="Scan QR codes" icon="Scan" onPress={() => go({ name: 'report-scanner' })} />
    </View>}
    sticky={<Segmented items={tabs} selected={tab} onSelect={setTab} />}>
    <SlidingTabContent keys={tabs} active={tab} focused={current} testIDPrefix="scouting-pane-" render={(pane, active) => {
      if (pane === 'Responses') return <ScouterReports current={active} stickySearch />;
      const schedule = pane === 'Schedule';
      return <View style={styles.fill}>
        {schedule ? <CoverageSchedule current={active} hasFooter={admin} alliance={alliance} /> :
          <Directory archived={false} current={active} revision={generation}
            onArchive={admin ? person => setDialog({ kind: 'archive', person }) : undefined} />}
        {admin && <View testID={schedule ? 'manage-assignments-footer' : undefined} pointerEvents={schedule ? 'box-none' : undefined}
          style={[styles.footer, schedule ? scoutingStyles.scheduleFooter : scoutingStyles.directoryFooter]}>
          <View style={styles.flexText}>
            <Button label={schedule ? 'Manage assignments' : 'Add scouter'}
              onPress={() => schedule ? go({ name: 'shifts' }) : setDialog({ kind: 'add' })} />
          </View>
        </View>}
      </View>;
    }} />
    {!!dialog && <DirectoryDialog mode={dialog} archived={false} close={() => setDialog(undefined)} saved={() => {
      setDialog(undefined); setGeneration(value => value + 1);
    }} />}
  </Page>;
}

export function Scouters({ archived, current }: { archived: boolean; current: boolean }) {
  const { back, profile } = useDashboard();
  const [dialog, setDialog] = useState<DirectoryMode>();
  const [generation, setGeneration] = useState(0);
  return <Page title={archived ? 'Archived Scouters' : 'Scouters'} back={back} scroll={false}>
    <Directory archived={archived} current={current} revision={generation}
      onArchive={profile.role === 'SCOUTING_LEAD' ? person => setDialog({ kind: 'archive', person }) : undefined} />
    {!!dialog && <DirectoryDialog mode={dialog} archived={archived} close={() => setDialog(undefined)} saved={() => {
      setDialog(undefined); setGeneration(value => value + 1);
    }} />}
  </Page>;
}

const scoutingStyles = StyleSheet.create({
  pendingDot: { position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: flaggedColor },
  // Like the design, the coverage sheet scrolls behind the button instead of
  // ending at a dark footer band. Only the button intercepts presses.
  scheduleFooter: { position: 'absolute', left: 0, right: 0, bottom: 10, paddingHorizontal: 26, paddingTop: 0 },
  directoryFooter: { paddingBottom: 16 },
});
