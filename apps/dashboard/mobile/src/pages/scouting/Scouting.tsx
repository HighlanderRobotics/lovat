import { PostMatchQuestions } from '../../components/scouting/PostMatchQuestions';
import { CoverageInfoButton, CoverageSchedule } from '../../components/scouting/ScoutingCoverage';
import { Directory,DirectoryDialog,type DirectoryMode } from '../../components/scouting/ScouterDirectory';
import { useEffect, useState } from 'react';
import { AppState,StyleSheet,View } from 'react-native';
import { Button,FloatingFooter,IconButton,Page,Segmented,flaggedColor,styles } from '../../components/ui';
import { useDashboard } from '../../lib/navigation/navigation';
import { ScouterReports } from '../../components/scouting/ScouterReportList';
import { SlidingTabContent } from '../../components/navigation/SlidingTabContent';

import { readScoutingAlliance } from '../../lib/api/scouting-alliance';
import { useLoad } from '../../lib/data/load';

const tabs = ['Schedule', 'Scouters', 'Responses'];
export function Scouting({ current }: { current: boolean }) {
  const { profile, event, go, matches, scheduleState } = useDashboard();
  const [tab, setTab] = useState(tabs[0]);
  const [legendOpen, setLegendOpen] = useState(false);
  const [postMatch, setPostMatch] = useState(false);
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
  const showInfo = tab === 'Schedule' && matches.length > 0 && !scheduleState.unconfirmed;
  const actionWidth = 44 * (2 + Number(showInfo) + Number(tab === 'Scouters' || !!(admin && event && tab === 'Schedule')));
  return <Page title="Scouting" large wideActions={actionWidth} scroll={false}
    action={<View testID="scouting-header-actions" style={{ flexDirection: 'row' }}>
      {showInfo && <CoverageInfoButton onPress={() => setLegendOpen(true)} />}
      {tab === 'Scouters' && <IconButton label="Archived scouters" icon="Archive" onPress={() => go({ name: 'scouters', archived: true })} />}
      {admin && event && tab === 'Schedule' && <View>
        <IconButton label={hasPending ? 'Scouting alliance, pending requests or invites' : 'Scouting alliance'}
          icon="ScoutingAlliance" onPress={() => go({ name: 'scouting-alliance' })} />
        {hasPending && <View testID="scouting-alliance-pending-dot" pointerEvents="none" style={scoutingStyles.pendingDot} />}
      </View>}
      <IconButton label="Post-match questions" icon="Forms" onPress={() => setPostMatch(true)} />
      <IconButton label="Scan QR codes" icon="Scan" onPress={() => go({ name: 'report-scanner' })} />
    </View>}
    sticky={<Segmented items={tabs} selected={tab} onSelect={setTab} />}>
    <SlidingTabContent keys={tabs} active={tab} focused={current} testIDPrefix="scouting-pane-" render={(pane, active) => {
      if (pane === 'Responses') return <ScouterReports current={active} stickySearch />;
      const schedule = pane === 'Schedule';
      return <View style={styles.fill}>
        {schedule ? <CoverageSchedule current={active} hasFooter={admin} alliance={alliance} legendOpen={active && legendOpen} closeLegend={() => setLegendOpen(false)} /> :
          <Directory archived={false} current={active} revision={generation} hasFooter={admin}
            onArchive={admin ? person => setDialog({ kind: 'archive', person }) : undefined} />}
        {admin && <FloatingFooter testID={schedule ? 'manage-assignments-footer' : 'add-scouter-footer'}>
          <Button label={schedule ? 'Manage assignments' : 'Add scouter'}
            onPress={() => schedule ? go({ name: 'shifts' }) : setDialog({ kind: 'add' })} />
        </FloatingFooter>}
      </View>;
    }} />
    {postMatch && <PostMatchQuestions key={profile.id + ':' + profile.team?.team.number} close={() => setPostMatch(false)} canEdit={admin} />}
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
});
