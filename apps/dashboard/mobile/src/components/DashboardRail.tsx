import type { Tab } from '../lib/navigation/dashboard-tabs';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Profile } from '../lib/api';
import type { Route } from '../lib/navigation/navigation';
import { wideRailWidth } from '../lib/navigation/wide-navigation';
import { Icon, colors, styles } from './ui';

type Page = { name: string; route: Route; leadsOnly?: boolean };
const main = (tab: Tab): Route => ({ name: 'root', tab });
const groups: { tab: Tab; pages: Page[] }[] = [
  { tab: 'Home', pages: [
    { name: 'Overview', route: main('Home') },
    { name: 'Match schedule', route: { name: 'schedule' } },
    { name: 'Team rankings', route: { name: 'rankings' } },
    { name: 'Alliances', route: { name: 'alliances' } },
  ] },
  { tab: 'Scouting', pages: [
    { name: 'Schedule', route: main('Scouting') },
    { name: 'Shifts', route: { name: 'shifts' }, leadsOnly: true },
    { name: 'Scouters', route: { name: 'scouters', archived: false } },
  ] },
  { tab: 'Forms', pages: [{ name: 'Forms library', route: main('Forms') }] },
  { tab: 'Picklists', pages: [{ name: 'Picklists', route: main('Picklists') }] },
  { tab: 'Strategy', pages: [
    { name: 'Strategy overview', route: main('Strategy') },
    { name: 'Match plans', route: { name: 'strategy-plan' } },
    { name: 'Match predictor', route: { name: 'predictor' } },
    { name: 'Alliance viewer', route: { name: 'alliance-viewer' } },
    { name: 'Predicted rankings', route: { name: 'predicted-rankings' } },
  ] },
];
const accountPages = new Set(['settings', 'manage-team', 'contact', 'profile', 'events', 'api-keys', 'members', 'member', 'promote',
  'data-source', 'team-source', 'tournament-source', 'export-data']);

export function DashboardRail({ activeTab, route, profile, open, openAccount }: {
  activeTab: Tab; route: Route; profile: Profile; open: (tab: Tab, target: Route) => void; openAccount: () => void;
}) {
  const activeAccount = accountPages.has(route.name);
  const selected = activeAccount ? null : activeTab;
  const routeId = route.name === 'root' ? 'root:' + route.tab : route.name;
  const [override, setOverride] = useState<{ route: string; group: Tab | null }>();
  const expanded = override?.route === routeId ? override.group : selected;
  const name = profile.username ?? profile.email;
  const initials = name.trim().split(/[ @]+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');
  return <View style={rail.root}>
    <Pressable accessibilityRole="button" accessibilityLabel="Lovat home" onPress={() => { setOverride(undefined); open('Home', main('Home')); }}>
      <Text style={rail.wordmark}>Lovat</Text>
    </Pressable>
    <ScrollView keyboardShouldPersistTaps="handled" style={styles.flexText} contentContainerStyle={{ gap: 4 }}>
      {groups.map(({ tab, pages }) => <View key={tab} style={{ gap: 3 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === tab, selected: selected === tab }}
          style={[rail.group, selected === tab && rail.selected]} onPress={() => setOverride({ route: routeId, group: expanded === tab ? null : tab })}>
          <Icon name={tab} color={selected === tab ? colors.accent : colors.secondary} />
          <Text style={[styles.text, styles.flexText]}>{tab}</Text>
          <Icon name={expanded === tab ? 'Expand' : 'Next'} size={16} color={colors.secondary} />
        </Pressable>
        {expanded === tab && pages.filter(page => !page.leadsOnly || profile.role === 'SCOUTING_LEAD').map(page => {
          const isSelected = selected === tab && (page.route.name === 'root' ? route.name === 'root' : route.name === page.route.name);
          return <Pressable key={page.name} accessibilityRole="button" accessibilityState={{ selected: isSelected }}
            style={[rail.subpage, isSelected && rail.selected]} onPress={() => { setOverride(undefined); open(tab, page.route); }}>
            <Text numberOfLines={1} style={[styles.caption, isSelected && styles.active]}>{page.name}</Text>
          </Pressable>;
        })}
      </View>)}
    </ScrollView>
    <Pressable accessibilityRole="button" accessibilityLabel="Account settings" accessibilityState={{ selected: activeAccount }}
      style={[rail.group, activeAccount && rail.selected]} onPress={() => { setOverride(undefined); openAccount(); }}>
      <View style={rail.avatar}><Text style={styles.caption}>{initials}</Text></View>
      <View style={styles.flexText}>
        <Text numberOfLines={1} style={styles.text}>{name}</Text>
        {profile.team && <Text style={styles.caption}>FRC {profile.team.team.number}</Text>}
      </View>
    </Pressable>
  </View>;
}

const rail = StyleSheet.create({
  root: { width: wideRailWidth, backgroundColor: '#222124', borderRightColor: colors.border, borderRightWidth: 1, padding: 16, gap: 18 },
  wordmark: { color: colors.accent, fontSize: 24, fontWeight: '600', lineHeight: 35 },
  group: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 8, borderRadius: 8 },
  subpage: { minHeight: 38, marginLeft: 24, paddingHorizontal: 8, justifyContent: 'center', borderRadius: 8 },
  selected: { backgroundColor: colors.border },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#393939' },
});
