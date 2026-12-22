import * as scouting from '../../lib/api/scouting';

import { useRef,useState } from 'react';
import { Platform,ScrollView,Text,View } from 'react-native';

import { Button,Dialog,Message,Row,Search,styles } from '../ui';
import { Field,DialogContents } from '../edit';
import { type Scout } from '../../lib/api';
import { useDashboard } from '../../lib/navigation/navigation';
import { useLoad } from '../../lib/data/load';



export type DirectoryMode = { kind: 'add' } | { kind: 'archive'; person: Scout };
type DirectoryRow = Scout & { reports?: number; missed?: number };


export function Directory({ archived, current, revision, hasFooter = false, onArchive }: {
  archived: boolean; current: boolean; revision: number; hasFooter?: boolean; onArchive?: (person: Scout) => void;
}) {
  const { event, go, profile } = useDashboard();
  const admin = profile.role === 'SCOUTING_LEAD';
  const [query, setQuery] = useState('');
  const state = useLoad(current ? [archived, revision, event?.key].join(':') : null, async signal => {
    if (!admin) return scouting.scouters(archived, signal) as Promise<DirectoryRow[]>;
    const rows = await scouting.directory(archived, event?.key, signal);
    return rows.map(row => ({ uuid: row.scouterUuid, name: row.scouterName, reports: row.matchesScouted, missed: row.missedMatches }));
  });
  const rows = (state.data ?? []).filter(scout => scout.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const gesture = useRef<{ x: number; y: number; handled: boolean } | undefined>(undefined);
  return <View style={styles.fill} testID={archived ? "archived-scouter-directory" : "active-scouter-directory"}>
    <View style={styles.pinnedSearch}>
      <Search value={query} onChange={setQuery} placeholder="Search scouters" />
    </View>
    <ScrollView testID="scouter-directory-list" style={styles.scroll}
      contentContainerStyle={[styles.body, styles.belowPinnedSearch, hasFooter && { paddingBottom: 64 }]} keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never">
      <Message {...state} retry={state.reload} empty={state.data && !rows.length ? 'No scouters found' : undefined} />
      {rows.map(scout => <View key={scout.uuid}
        onTouchStart={event => { gesture.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, handled: false }; }}
        onTouchEnd={event => {
          const start = gesture.current;
          if (!start || !onArchive) return;
          const dx = event.nativeEvent.pageX - start.x;
          const dy = event.nativeEvent.pageY - start.y;
          if (dx > -50 || Math.abs(dy) > 35) return;
          start.handled = true;
          onArchive(scout);
        }}>
        <Row title={scout.name} subtitle={scout.reports === undefined ? undefined :
          scout.reports + (scout.reports === 1 ? ' report' : ' reports') + ' · ' + (scout.missed ?? 0) + ' missed'}
          onPress={() => {
            if (!gesture.current?.handled) go({ name: 'scouter-profile', id: scout.uuid, archived });
          }} />
      </View>)}
    </ScrollView>
  </View>;
}

export function DirectoryDialog({ mode, archived, close, saved }: {
  mode: DirectoryMode; archived: boolean; close: () => void; saved: () => void;
}) {
  const { notice, scheduleState } = useDashboard();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const add = mode.kind === 'add';
  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      if (mode.kind === 'add') await scouting.addScouter(name.trim());
      else await scouting.archiveScouter(mode.person.uuid, archived);
      saved();
      scheduleState.reload();
      notice(add ? 'Scouter added' : archived ? 'Scouter restored' : 'Scouter archived');
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }
  return <Dialog open title={add ? 'Add scouter' : archived ? 'Restore scouter?' : 'Archive scouter?'} close={() => { if (!saving) close(); }}>
    <DialogContents>
      {mode.kind === 'add' ? <Field label="Name" value={name} onChangeText={setName} /> : <Text style={styles.text}>{mode.person.name}</Text>}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <Button secondary label="Cancel" disabled={saving} onPress={close} />
        <Button label={add ? 'Add scouter' : archived ? 'Restore' : 'Archive'} disabled={saving || (add && !name.trim())} onPress={() => void save()} />
      </View>
    </DialogContents>
  </Dialog>;
}
