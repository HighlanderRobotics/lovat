import { stationCoverage } from '../features/coverage-markers';
import { displayMatchScores, type MatchScores } from '../features/home-matches';
import type { ComponentProps, ComponentRef, ReactNode, RefObject } from 'react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Icon as MagnoliaIcon } from '@highlanderrobotics/magnolia-react-native/v2';
import { BlurTargetView, BlurView } from 'expo-blur';
import type { Match, Team } from '../lib/api';

export const colors = {
  bg: '#1f1f1f', panel: '#292929', field: '#171717', border: '#424242',
  text: '#e6e6e6', secondary: '#b7b7b7', accent: '#b59aff',
  red: '#793f3e', blue: '#364077',
} as const;
const lovatIcons = {
  Home: require('../../assets/home.svg'), Scouting: require('../../assets/scouting.svg'),
  Forms: require('../../assets/forms.svg'), Picklists: require('../../assets/picklists.svg'),
  Strategy: require('../../assets/strategy.svg'), Search: require('../../assets/search.svg'),
  Chevron: require('../../assets/chevron.svg'),
  Rename: require('../../assets/scouter-rename.svg'),
  Archive: require('../../assets/scouter-archive.svg'),
  PicklistSettings: require('../../assets/picklist-settings.svg'),
  QuestionPreview: require('../../assets/form-preview.svg'),
  Flagged: require('../../assets/scouter-flagged.svg'),
};
export type Tab = 'Home' | 'Scouting' | 'Forms' | 'Picklists' | 'Strategy';
export const tabs: Tab[] = ['Home', 'Scouting', 'Forms', 'Picklists', 'Strategy'];

// Keep Lovat’s branded assets and use the Magnolia set for standard controls.
const actionIcons = {
  Back: 'chevron-left', Next: 'chevron-right', Expand: 'chevron-down',
  Close: 'x', Add: 'plus', Refresh: 'refresh-cw', Settings: 'settings',
  Favorite: 'star', Restore: 'undo-2', Scan: 'scan-qr-code', Flag: 'flag',
  Delete: 'trash',
} as const satisfies Record<string, ComponentProps<typeof MagnoliaIcon>['name']>;
export type DashboardIcon = keyof typeof lovatIcons | keyof typeof actionIcons;
type IconSize = 14 | 16 | 20 | 24;
export const flaggedColor = '#ff8a8a';

export function Icon({ name, color = colors.text, size = 24, label }: {
  name: DashboardIcon; color?: string; size?: IconSize; label?: string;
}) {
  if (name in actionIcons) {
    return <MagnoliaIcon name={actionIcons[name as keyof typeof actionIcons]} size={size} color={color} label={label} />;
  }
  const width = name === 'Chevron' ? 8 : name === 'Search' && size === 24 ? 22 : size;
  return <Image source={lovatIcons[name as keyof typeof lovatIcons]} contentFit="contain"
    accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}
    style={{ width, height: size, flexShrink: 0 }} tintColor={color} />;
}

export function IconButton({ label, icon, onPress, disabled, selected, tone, size = 20 }: {
  label: string; icon: DashboardIcon; onPress: () => void; disabled?: boolean; selected?: boolean;
  tone?: 'danger'; size?: IconSize;
}) {
  const color = tone === 'danger' ? flaggedColor : selected ? colors.accent : colors.text;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }}
    onPress={onPress} disabled={disabled} style={({ pressed }) => [
      styles.iconButton, selected && styles.iconSelected, pressed && styles.iconPressed, disabled && styles.disabled,
    ]}>
    <Icon name={icon} color={color} size={size} />
  </Pressable>;
}

export function TabBar({ selected, onSelect }: { selected: Tab; onSelect: (tab: Tab) => void }) {
  const focus = useRef(new Animated.Value(tabs.indexOf(selected))).current;
  const width = useRef(0);
  const indicator = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(focus, { toValue: tabs.indexOf(selected), duration: 150, useNativeDriver: false }).start();
  }, [focus, selected]);
  return <View style={styles.tabBar} onLayout={({ nativeEvent }) => {
    width.current = nativeEvent.layout.width / tabs.length;
    indicator.setValue(width.current);
  }}>
    <Animated.View pointerEvents="none" style={[styles.indicator, { width: indicator, left: Animated.multiply(focus, indicator) }]} />
    {tabs.map(tab => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: selected === tab }} onPress={() => onSelect(tab)} style={styles.tab}>
      <Icon name={tab} color={selected === tab ? colors.accent : colors.secondary} />
      <Text style={[styles.caption, selected === tab && styles.active]}>{tab}</Text>
    </Pressable>)}
  </View>;
}

export function Page({ title, titleControl, back, action, large, children, footer, refresh, compact, sticky, wideActions, scrollProps, scrollHeader, scrollSticky, backdrop, scroll = true }: {
  scroll?: boolean; title: string; titleControl?: ReactNode; back?: () => void; action?: ReactNode; large?: boolean; children: ReactNode; backdrop?: ReactNode;
  footer?: ReactNode; scrollHeader?: ReactNode; scrollSticky?: ReactNode; wideActions?: boolean; scrollProps?: ComponentProps<typeof ScrollView>; sticky?: ReactNode; refresh?: React.ReactElement<import('react-native').RefreshControlProps>; compact?: boolean;
}) {
  return <View style={styles.fill}>
    {backdrop}
    <View style={styles.topbar}>
      <View style={[styles.side, wideActions && { width: 88 }]}>{back && <IconButton label="Back" icon="Back" onPress={back} />}</View>
      {!large && (titleControl || <Text style={styles.title} numberOfLines={1}>{title}</Text>)}
      <View style={[styles.side, styles.right, wideActions && { width: 88 }]}>{action}</View>
    </View>
    {large && <Text style={styles.large}>{title}</Text>}
    {sticky && <View style={{ paddingHorizontal: compact ? 16 : 26, gap: 7, paddingBottom: 6 }}>{sticky}</View>}
    {scroll ? <ScrollView automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} {...scrollProps} keyboardShouldPersistTaps="handled" refreshControl={refresh}
      stickyHeaderIndices={scrollSticky ? [1] : undefined}
      contentContainerStyle={scrollSticky ? { paddingBottom: 24 } : [styles.body, compact && styles.compact]}>
      {scrollSticky ? <>
        <View style={{ paddingHorizontal: compact ? 16 : 26 }}>{scrollHeader}</View>
        <View style={{ backgroundColor: colors.bg, paddingHorizontal: compact ? 16 : 26, paddingVertical: 8, gap: 7 }}>{scrollSticky}</View>
        <View style={[styles.body, compact && styles.compact]}>{children}</View>
      </> : children}
    </ScrollView> : children}
    {!!footer && <View style={styles.footer}>{footer}</View>}
  </View>;
}

export function Row({ title, subtitle, detail, onPress, card, leading, trailing }: {
  title: string; subtitle?: string; detail?: string; onPress?: () => void; card?: boolean; leading?: ReactNode; trailing?: ReactNode;
}) {
  return <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={[styles.row, card && styles.card]}>
    {leading}<View style={styles.flexText}>
      <Text numberOfLines={1} style={styles.text}>{title}</Text>
      {!!subtitle && <Text numberOfLines={1} style={styles.caption}>{subtitle}</Text>}
    </View>
    {!!detail && <Text numberOfLines={1} style={[styles.caption, { maxWidth: '64%' }]}>{detail}</Text>}
    {trailing}
    {!!onPress && <Icon name="Chevron" color={colors.secondary} />}
  </Pressable>;
}

export function Search({ value, onChange, placeholder, autoFocus, header }: { value: string; onChange: (s: string) => void; placeholder: string; autoFocus?: boolean; header?: boolean }) {
  return <View style={[styles.search, header && { flex: 1, borderColor: colors.accent }]}>
    {!header && <Icon name="Search" color={colors.secondary} />}
    <TextInput accessibilityLabel={placeholder} autoFocus={autoFocus} autoCorrect={false} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.secondary} style={[styles.text, styles.flexText, !!value && { color: '#fff' }]} />
    {!header && !!value && <IconButton label="Clear search" icon="Close" onPress={() => onChange('')} />}
  </View>;
}

export function Button({ label, onPress, secondary, danger, disabled }: { label: string; onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, danger && { backgroundColor: "#a82d2a" }, disabled && styles.disabled]}>
    <Text style={[styles.buttonText, (secondary || danger) && styles.text]}>{label}</Text>
  </Pressable>;
}

export function Segmented({ items, selected, onSelect }: { items: readonly string[]; selected: string; onSelect: (value: string) => void }) {
  return <View style={styles.segmented}>{items.map(item =>
    <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: selected === item }} style={[styles.segment, item === selected && styles.selected]} onPress={() => onSelect(item)}>
      <Text style={item === selected ? styles.text : styles.caption}>{item}</Text>
    </Pressable>)}</View>;
}

function SkeletonRows() {
  const opacity = useRef(new Animated.Value(0.42)).current;
  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.82, duration: 620, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.42, duration: 620, useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);
  return <Animated.View accessibilityLabel="Loading" style={{ gap: 8, opacity }}>
    {[0, 1, 2].map(index => <View key={index} style={{ minHeight: 48, borderRadius: 7, backgroundColor: '#393939', opacity: 1 - index * 0.17 }} />)}
  </Animated.View>;
}

export function Message({ loading, error, empty, retry }: { loading?: boolean; error?: string; empty?: string; retry?: () => void }) {
  if (loading) return <SkeletonRows />;
  if (!error && !empty) return null;
  return <View style={styles.empty}>
    <Text style={styles.title}>{error ?? empty}</Text>
    {error && retry && <Button secondary label="Retry" onPress={retry} />}
  </View>;
}

type Toast = { message: string; error: boolean; opacity: Animated.Value };
export const ToastContext = createContext<Toast | undefined>(undefined);

export function ToastNotice({ bottom = 12 }: { bottom?: number }) {
  const toast = useContext(ToastContext);
  if (!toast) return null;
  return <Animated.View pointerEvents="none" style={[styles.card, {
    position: 'absolute', left: 16, right: 16, bottom, opacity: toast.opacity, borderColor: toast.error ? colors.red : colors.border,
  }]}>
    <Text accessibilityLiveRegion="polite" style={styles.text}>{toast.message}</Text>
  </Animated.View>;
}

const BlurContext = createContext<RefObject<ComponentRef<typeof View> | null> | undefined>(undefined);

export function DialogBackground({ children }: { children: ReactNode }) {
  const target = useRef<ComponentRef<typeof View>>(null);
  if (Platform.OS !== 'android') return <>{children}</>;
  return <BlurContext.Provider value={target}>
    <BlurTargetView ref={target} style={styles.fill}>{children}</BlurTargetView>
  </BlurContext.Provider>;
}

export function DialogBackdrop({ close, label = 'Dismiss dialog' }: { close: () => void; label?: string }) {
  const target = useContext(BlurContext);
  return <>
    <BlurView pointerEvents="none" style={StyleSheet.absoluteFill} tint="dark" intensity={28} blurTarget={target}
      blurMethod={target ? 'dimezisBlurView' : 'none'} />
    <Pressable accessibilityRole="button" accessibilityLabel={label} style={styles.scrim} onPress={close} />
  </>;
}

export function Dialog({ open, title, close, children }: { open: boolean; title: string; close: () => void; children: ReactNode }) {
  return <Modal animationType="fade" transparent visible={open} onRequestClose={close}>
    <DialogBackdrop close={close} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents="box-none" style={styles.dialogCenter}>
      <View accessibilityViewIsModal style={styles.dialog}>
        <Text accessibilityRole="header" style={styles.dialogTitle}>{title}</Text>
        {children}
      </View>
      {open && <ToastNotice />}
    </KeyboardAvoidingView>
  </Modal>;
}

export function TeamLogo({ team }: { team: Team }) {
  const url = team.avatar
    ? /^(https?:|data:)/.test(team.avatar) ? team.avatar : 'data:image/png;base64,' + team.avatar
    : 'https://avatars.frc.sh/teams/' + team.number + '.png';
  const [failed, setFailed] = useState<string>();
  return <View style={styles.logo}>
    <Text style={styles.logoText}>{team.number}</Text>
    {failed !== url && <Image recyclingKey={url} source={{ uri: url }} onError={() => setFailed(url)}
      style={[StyleSheet.absoluteFill, { backgroundColor: '#505050' }]} contentFit="contain" />}
  </View>;
}

export function MatchCard({ match, names, onPress, badge, onTeam, compact = false, showScores = !compact, estimatedScores, coverage = false }: {
  match: Match; names: Map<number, Team>; onPress: () => void; badge?: string; onTeam?: (number: number) => void; compact?: boolean; showScores?: boolean; estimatedScores?: MatchScores; coverage?: boolean;
}) {
  const scores = displayMatchScores(match, estimatedScores);
  return <View style={styles.match}>
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.matchHeading}>
      <Text style={styles.text}>{match.label}</Text>
      <Text style={styles.badge}>{(badge ?? (match.scouted ? 'Scouted' : match.phase)).toUpperCase()}</Text>
      <View style={styles.flexText} />
      {showScores && scores.predicted && <Text style={styles.caption}>Predicted</Text>}
      <Icon name="Chevron" />
    </Pressable>
    {(['blue', 'red'] as const).map(color => <View key={color} style={[styles.alliance, { backgroundColor: colors[color] }]}>
      {match[color].map((slot, index) => {
        const teamName = names.get(slot.number)?.name;
        const markers = coverage ? stationCoverage(slot.scouters, slot.externalReports) : undefined;
        return <Pressable key={slot.number} onPress={() => onTeam ? onTeam(slot.number) : onPress()} accessibilityRole="button"
          accessibilityLabel={[slot.number, teamName, markers?.label].filter(Boolean).join(', ')}
          style={[styles.slot, markers && { flexDirection: color === 'blue' ? 'row' : 'row-reverse', alignItems: 'center', gap: 4, paddingVertical: 3 }]}>
          {markers && <View importantForAccessibility="no-hide-descendants" style={{ alignItems: 'center' }}>
            {markers.shown.map((marker, i) => <Text key={i} style={[styles.caption, styles.matchSmall]}>{marker}</Text>)}
            {markers.reportCount > 0 && <Text style={[styles.caption, styles.matchSmall]}>+{markers.reportCount} ext</Text>}
          </View>}
          <View style={markers ? styles.flexText : undefined}>
            <Text style={[styles.text, index === 1 && styles.centerText, index === 2 && styles.endText]}>{slot.number}</Text>
            {!compact && <Text numberOfLines={1} style={[styles.caption, styles.matchSmall, index === 1 && styles.centerText, index === 2 && styles.endText]}>
              {teamName ?? slot.scouters[0]?.name}
            </Text>}
          </View>
        </Pressable>;
      })}
      {showScores && scores[color] != null && <Text style={styles.score}
        accessibilityLabel={(scores.predicted ? 'Predicted ' : '') + color + ' score ' + scores[color]}>
        {scores[color]}
      </Text>}
    </View>)}
  </View>;
}

export const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  caption: { color: colors.secondary, fontSize: 13, lineHeight: 19 },
  title: { color: colors.text, fontSize: 17, fontWeight: '500', textAlign: 'center', flexShrink: 1 },
  large: { color: colors.text, fontSize: 28, fontWeight: '500', lineHeight: 36, marginHorizontal: 16, marginBottom: 12 },
  section: { color: colors.text, fontSize: 20, fontWeight: '500', lineHeight: 28 },
  topbar: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  side: { width: 48, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  body: { paddingHorizontal: 26, paddingTop: 10, paddingBottom: 24, gap: 10, flexGrow: 1 },
  compact: { paddingHorizontal: 16, paddingTop: 0 },
  footer: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 8, gap: 8 },
  iconButton: { width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  iconSelected: { backgroundColor: '#b59aff19' },
  iconPressed: { backgroundColor: '#b59aff28' },
  tabBar: { position: 'relative', flexDirection: 'row', minHeight: 60, borderTopColor: colors.border, borderTopWidth: 1 },
  tab: { flex: 1, gap: 1, alignItems: 'center', justifyContent: 'center' },
  indicator: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#b59aff08' },
  active: { color: colors.accent },
  flexText: { flex: 1, minWidth: 0 },
  row: { minHeight: 52, gap: 10, flexDirection: 'row', alignItems: 'center' },
  card: { backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 8 },
  search: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8, borderColor: '#666', borderWidth: 1, borderRadius: 8, backgroundColor: colors.field },
  button: { minHeight: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, backgroundColor: colors.accent, flexShrink: 0 },
  secondary: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border },
  buttonText: { color: '#211631', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.42 },
  segmented: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 38, borderRadius: 8, paddingHorizontal: 5 },
  selected: { backgroundColor: colors.border },
  empty: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 10 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: '#0005' },
  dialogCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 400, minHeight: 100, backgroundColor: '#262626', borderColor: colors.border, borderWidth: 1, padding: 24, borderRadius: 16, gap: 12 },
  dialogTitle: { color: colors.text, fontSize: 20, fontWeight: '500', lineHeight: 28 },
  match: { borderRadius: 7, backgroundColor: colors.panel, overflow: 'hidden' },
  matchHeading: { minHeight: 43, flexDirection: 'row', gap: 7, alignItems: 'center', paddingHorizontal: 10 },
  badge: { color: colors.text, backgroundColor: colors.border, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 3, fontSize: 10 },
  alliance: { paddingHorizontal: 10, minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7 },
  slot: { flex: 1, minWidth: 0 },
  score: { width: 38, color: colors.text, textAlign: 'center', fontSize: 18, fontWeight: '600' },
  matchSmall: { fontSize: 9, lineHeight: 12 },
  centerText: { textAlign: 'center' },
  endText: { textAlign: 'right' },
  logo: { width: 38, height: 38, justifyContent: 'center', alignItems: 'center', backgroundColor: '#505050', borderRadius: 4, overflow: 'hidden' },
  logoText: { color: '#f0f0f0', fontSize: 11, fontWeight: '700' },
}) satisfies Record<string, ViewStyle | object>;
