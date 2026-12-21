import { tabs, type Tab } from '../lib/navigation/dashboard-tabs';
import { stationCoverage } from '../features/scouting/coverage-markers';
import type { ComponentProps, ComponentRef, ReactNode, RefObject } from 'react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Card as MagnoliaCard, Icon as MagnoliaIcon, Text as MagnoliaText, Toast as MagnoliaToast } from '@highlanderrobotics/magnolia-react-native/v2';
import Svg, { Path } from 'react-native-svg';
import { BlurTargetView, BlurView } from 'expo-blur';
import type { Match, Team } from '../lib/api';
import { teamArtworkSize, teamLogoTile } from './team-logo-style';
import { useReduceMotion } from '../lib/navigation/motion';

export const colors = {
  bg: '#1f1f1f', panel: '#292929', field: '#171717', border: '#424242',
  text: '#e6e6e6', secondary: '#b7b7b7', accent: '#b59aff',
  red: '#793f3e', blue: '#364077',
} as const;
const lovatIcons = {
  Home: require('../../assets/navigation/home.svg'), Scouting: require('../../assets/navigation/scouting.svg'),
  Forms: require('../../assets/navigation/forms.svg'), Picklists: require('../../assets/navigation/picklists.svg'),
  Strategy: require('../../assets/navigation/strategy.svg'), Search: require('../../assets/navigation/search.svg'),
  Chevron: require('../../assets/navigation/chevron.svg'),
  Rename: require('../../assets/scouting/scouter-rename.svg'),
  Archive: require('../../assets/scouting/scouter-archive.svg'),
  PicklistSettings: require('../../assets/picklists/picklist-settings.svg'),
  QuestionPreview: require('../../assets/forms/form-preview.svg'),
  Flagged: require('../../assets/scouting/scouter-flagged.svg'),
  Scan: require('../../assets/scouting/qr-scanner.svg'),
  MatchPrediction: require('../../assets/competition/match-schedule-chart.svg'),
  MatchChevron: require('../../assets/competition/match-chevron.svg'),
};

// Keep Lovat’s branded assets and use the Magnolia set for standard controls.
const actionIcons = {
  Back: 'chevron-left', Next: 'chevron-right', Expand: 'chevron-down',
  Close: 'x', Add: 'plus', Refresh: 'refresh-cw', Settings: 'settings',
  Favorite: 'star', Restore: 'undo-2', Flag: 'flag',
  Delete: 'trash', ScoutingAlliance: 'users',
} as const satisfies Record<string, ComponentProps<typeof MagnoliaIcon>['name']>;
export type DashboardIcon = keyof typeof lovatIcons | keyof typeof actionIcons | 'FavoriteFilled';
type IconSize = 14 | 16 | 20 | 24;
export const flaggedColor = '#ff8a8a';

export function Icon({ name, color = colors.text, size = 24, label }: {
  name: DashboardIcon; color?: string; size?: IconSize; label?: string;
}) {
  if (name === 'FavoriteFilled') return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={!!label} accessibilityLabel={label} testID="favorite-filled-glyph">
    <Path d="M11.48 2.32a.6.6 0 0 1 1.04 0l2.61 5.29 5.84.85a.6.6 0 0 1 .33 1.02l-4.22 4.12 1 5.81a.6.6 0 0 1-.87.63L12 17.3l-5.22 2.74a.6.6 0 0 1-.87-.63l1-5.81-4.22-4.12a.6.6 0 0 1 .33-1.02l5.84-.85z"
      fill={color} stroke={color} strokeWidth={1.75} strokeLinejoin="round" />
  </Svg>;
  if (name in actionIcons) {
    return <MagnoliaIcon name={actionIcons[name as keyof typeof actionIcons]} size={size} color={color} label={label} />;
  }
  const width = name === 'Chevron' ? 8 : name === 'Search' && size === 24 ? 22 : size;
  return <Image source={lovatIcons[name as keyof typeof lovatIcons]} contentFit="contain"
    accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}
    style={{ width, height: size, flexShrink: 0 }} tintColor={color} />;
}

export function IconButton({ label, icon, onPress, disabled, selected, tone, spinning = false, size = 20 }: {
  label: string; icon: DashboardIcon; onPress: () => void; disabled?: boolean; selected?: boolean;
  tone?: 'danger'; size?: IconSize; spinning?: boolean;
}) {
  const color = tone === 'danger' ? flaggedColor : selected ? colors.accent : colors.text;
  const [hovered, setHovered] = useState(false);
  const reduceMotion = useReduceMotion();
  const rotation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    rotation.setValue(0);
    if (!spinning || reduceMotion) return;
    const animation = Animated.loop(Animated.timing(rotation, {
      toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [rotation, spinning, reduceMotion]);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || spinning, selected, busy: spinning }}
    onPress={onPress} disabled={disabled || spinning} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} style={({ pressed }) => [
      styles.iconButton, selected && styles.iconSelected, !disabled && !spinning && hovered && styles.iconHover, pressed && styles.iconPressed, disabled && styles.disabled,
    ]}>
    {spinning && !reduceMotion ? <Animated.View testID="spinning-reload-icon"
      style={{ transform: [{ rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <Icon name={icon} color={color} size={size} />
    </Animated.View> : <Icon name={icon} color={color} size={size} />}
  </Pressable>;
}

export const dashboardTabBarHeight = 60;

export function TabBar({ selected, onSelect }: { selected: Tab; onSelect: (tab: Tab) => void }) {
  return <View testID="dashboard-bottom-tab-bar" style={styles.tabBar}>
    {tabs.map(tab => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: selected === tab }}
      onPress={() => onSelect(tab)} style={styles.tab}>
      <Icon name={tab} color={selected === tab ? colors.accent : colors.secondary} />
      <Text numberOfLines={1} style={[styles.tabLabel, selected === tab && styles.active]}>{tab}</Text>
    </Pressable>)}
  </View>;
}

export function Page({ title, titleControl, back, action, large, children, footer, footerStyle, refresh, compact, sticky, wideActions, scrollProps, scrollHeader, scrollSticky, backdrop, horizontalInset, scroll = true }: {
  scroll?: boolean; horizontalInset?: number; title: string; titleControl?: ReactNode; back?: () => void; action?: ReactNode; large?: boolean; children: ReactNode; backdrop?: ReactNode;
  footer?: ReactNode; footerStyle?: ViewStyle; scrollHeader?: ReactNode; scrollSticky?: ReactNode; wideActions?: boolean; scrollProps?: ComponentProps<typeof ScrollView>; sticky?: ReactNode; refresh?: React.ReactElement<import('react-native').RefreshControlProps>; compact?: boolean;
}) {
  return <View style={styles.fill}>
    {backdrop}
    <View style={styles.topbar}>
      <View style={[styles.side, wideActions && { width: 88 }]}>{back && <IconButton label="Back" icon="Back" onPress={back} />}</View>
      {!large && (titleControl || <Text style={styles.title} numberOfLines={1}>{title}</Text>)}
      <View style={[styles.side, styles.right, wideActions && { width: 88 }]}>{action}</View>
    </View>
    {large && <Text style={styles.large}>{title}</Text>}
    {sticky && <View style={{ paddingHorizontal: horizontalInset ?? (compact ? 16 : 26), gap: horizontalInset == null ? 7 : 10, paddingBottom: horizontalInset == null ? 6 : 10 }}>{sticky}</View>}
    {scroll ? <ScrollView automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never" {...scrollProps} style={[styles.scroll, scrollProps?.style]}
      keyboardShouldPersistTaps="handled" refreshControl={refresh}
      stickyHeaderIndices={scrollSticky ? [1] : undefined}
      contentContainerStyle={scrollSticky ? { paddingBottom: 24 } : [styles.body, compact && styles.compact]}>
      {scrollSticky ? <>
        <View style={{ paddingHorizontal: compact ? 16 : 26 }}>{scrollHeader}</View>
        <View style={{ backgroundColor: colors.bg, paddingHorizontal: compact ? 16 : 26, paddingVertical: 8, gap: 7 }}>{scrollSticky}</View>
        <View style={[styles.body, compact && styles.compact]}>{children}</View>
      </> : children}
    </ScrollView> : children}
    {!!footer && <View style={[styles.footer, footerStyle]}>{footer}</View>}
  </View>;
}

export function Row({ title, subtitle, detail, onPress, card, leading, trailing, titleAccessory }: {
  title: string; subtitle?: string; detail?: string; onPress?: () => void; card?: boolean; leading?: ReactNode; trailing?: ReactNode; titleAccessory?: ReactNode;
}) {
  return <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={[styles.row, card && styles.card]}>
    {leading}<View style={styles.flexText}>
      {titleAccessory ? <View testID="row-title-with-accessory" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text numberOfLines={1} style={[styles.text, { flexShrink: 1, minWidth: 0 }]}>{title}</Text>
        {titleAccessory}
      </View> : <Text numberOfLines={1} style={styles.text}>{title}</Text>}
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
    <TextInput accessibilityLabel={placeholder} autoFocus={autoFocus} autoCorrect={false} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.secondary} style={[styles.inputText, styles.flexText]} />
    {!header && !!value && <IconButton label="Clear search" icon="Close" onPress={() => onChange('')} />}
  </View>;
}

export function Button({ label, onPress, secondary, danger, disabled }: { label: string; onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean }) {
  const [hovered, setHovered] = useState(false);
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
    style={({ pressed }) => [styles.button, secondary && styles.secondary, danger && styles.dangerButton,
      !disabled && (hovered || pressed) && (pressed ? styles.buttonDown : styles.buttonHover), disabled && styles.disabled]}>
    {({ pressed }) => <Text style={[styles.buttonText, (secondary || danger || (!disabled && (hovered || pressed))) && styles.buttonLightText]}>{label}</Text>}
  </Pressable>;
}

export function Segmented({ items, selected, onSelect }: { items: readonly string[]; selected: string; onSelect: (value: string) => void }) {
  return <View style={styles.segmented}>{items.map(item =>
    <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: selected === item }} style={[styles.segment, item === selected && styles.selected]} onPress={() => onSelect(item)}>
      <Text style={[styles.segmentLabel, item === selected && styles.segmentLabelSelected]}>{item}</Text>
    </Pressable>)}</View>;
}

function SkeletonRows() {
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0.62)).current;
  useEffect(() => {
    if (reduceMotion) return;
    opacity.setValue(0.62);
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.76, duration: 800, useNativeDriver: true, isInteraction: false }),
      Animated.timing(opacity, { toValue: 0.62, duration: 800, useNativeDriver: true, isInteraction: false }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [opacity, reduceMotion]);
  return <Animated.View accessibilityLabel="Loading" style={{ gap: 8, opacity: reduceMotion ? 0.62 : opacity }}>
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

type Toast = { message: string; error: boolean; key: number; opacity: Animated.Value; dismiss: () => void };
export const ToastContext = createContext<Toast | undefined>(undefined);

export function ToastNotice({ bottom = 12 }: { bottom?: number }) {
  const toast = useContext(ToastContext);
  if (!toast) return null;
  return <Animated.View testID="dashboard-toast" pointerEvents="box-none" style={{
    position: 'absolute', left: 16, right: 16, bottom, alignItems: 'center', zIndex: 100, opacity: toast.opacity,
  }}>
    <MagnoliaToast key={toast.key} open message={toast.message} tone={toast.error ? 'danger' : 'neutral'} duration={0}
      onOpenChange={open => { if (!open) toast.dismiss(); }} />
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

export function Dialog({ open, title, close, children, cardOnly = false, dismissLabel }: { open: boolean; title: string; close: () => void; children: ReactNode; cardOnly?: boolean; dismissLabel?: string }) {
  const reduceMotion = useReduceMotion();
  return <Modal animationType={reduceMotion ? 'none' : 'fade'} transparent visible={open} onRequestClose={close}>
    <DialogBackdrop close={close} label={dismissLabel ?? (cardOnly ? "Dismiss match focus" : undefined)} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents="box-none" style={styles.dialogCenter}>
      <View accessibilityViewIsModal style={[styles.dialog, cardOnly && styles.cardDialog]}>
        {!cardOnly && <Text accessibilityRole="header" style={styles.dialogTitle}>{title}</Text>}
        {children}
      </View>
      {open && <ToastNotice />}
    </KeyboardAvoidingView>
  </Modal>;
}

export function TeamLogo({ team, size = 38 }: { team: Team; size?: number }) {
  const url = team.avatar
    ? /^(https?:|data:)/.test(team.avatar) ? team.avatar : 'data:image/png;base64,' + team.avatar
    : 'https://avatars.frc.sh/teams/' + team.number + '.png';
  return <TeamLogoTile key={url} url={url} number={team.number} size={size} />;
}

function TeamLogoTile({ url, number, size }: { url: string; number: number; size: number }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const { backgroundColor, numberColor } = teamLogoTile(number, status !== 'failed');
  const artworkSize = teamArtworkSize(size);
  return <View testID={'team-logo-' + number} style={[styles.logo, { width: size, height: size, backgroundColor }]}>
    {status === 'failed' && <Text numberOfLines={1} style={[styles.logoText, { color: numberColor }]}>{number}</Text>}
    {status !== 'failed' && <Image recyclingKey={url} source={{ uri: url }} onDisplay={() => setStatus('ready')}
      onError={() => setStatus('failed')} style={{ position: 'absolute', width: artworkSize, height: artworkSize }}
      contentFit="contain" />}
  </View>;
}

export function MatchCard({ match, names, onPress, badge, onTeam, scoreboard, coverage = false, focus = false, home = false }: {
  match: Match; names: Map<number, Team>; onPress: () => void; badge?: string; onTeam?: (number: number) => void;
  scoreboard?: ReactNode; coverage?: boolean; focus?: boolean; home?: boolean;
}) {
  const allianceOrder = ['blue', 'red'] as const;
  return <View testID={focus ? 'scouting-focus-match-card' : 'dashboard-match-card'}>
    <MagnoliaCard style={styles.match}>
    <Pressable onPress={onPress} accessibilityRole="button" testID={home ? "home-match-heading" : undefined} style={[styles.matchHeading, home && styles.homeMatchHeading]}>
      <MagnoliaText accessibilityRole={focus ? 'header' : undefined} style={styles.matchName} numberOfLines={1}>{match.label}</MagnoliaText>
      <MagnoliaText style={[styles.badge, home && styles.homeMatchBadge]} numberOfLines={1}>{(badge ?? (match.scouted ? 'Scouted' : match.phase)).toUpperCase()}</MagnoliaText>
      <View style={styles.flexText} />
      {home
        ? <Image testID="home-match-chevron" source={lovatIcons.Chevron} accessible={false} style={styles.homeMatchChevron} contentFit="contain" />
        : <Icon name={match.phase === 'Upcoming' && !focus ? 'MatchPrediction' : 'MatchChevron'} size={24} />}
    </Pressable>
    {!home && scoreboard}
    {allianceOrder.map(color => <View key={color} testID={home ? "home-match-alliance-" + color : undefined} style={[styles.alliance, { backgroundColor: colors[color] }, coverage && styles.allianceCoverage, home && styles.homeMatchAlliance]}>
      {match[color].map((slot, index) => {
        const teamName = names.get(slot.number)?.name;
        const markers = coverage ? stationCoverage(slot.scouters, slot.externalReports) : undefined;
        const visibleScouts = focus ? slot.scouters : slot.scouters.slice(0, slot.scouters.length > 2 ? 1 : 2);
        const align = index === 1 ? 'center' : index === 2 ? 'flex-end' : 'flex-start';
        const textAlign = index === 1 ? 'center' : index === 2 ? 'right' : 'left';
        const metaStyle = [styles.matchSmall, { color: matchMetaColors[color], textAlign }] as const;
        return <Pressable key={index} onPress={() => onTeam ? onTeam(slot.number) : onPress()} accessibilityRole="button"
          accessibilityLabel={[slot.number, teamName, markers?.label].filter(Boolean).join(', ')}
          style={[styles.slot, { alignItems: align }]}>
          <MagnoliaText style={[styles.matchTeamNumber, home && styles.homeMatchTeamNumber]}>{slot.number}</MagnoliaText>
          {coverage ? <>
            {visibleScouts.map((scout, i) => <View key={i} style={styles.matchScout}>
              {scout.scouted && <Image source={matchSubmitted[color]} style={styles.matchCheck} accessible={false} contentFit="contain" />}
              <Text style={[...metaStyle, { flexShrink: 1 }]} numberOfLines={1}>{scout.name}</Text>
            </View>)}
            {!visibleScouts.length && focus && <Text style={metaStyle}>Unassigned</Text>}
            {visibleScouts.length < slot.scouters.length && <Text style={metaStyle}>+{slot.scouters.length - visibleScouts.length} scouters</Text>}
            {!!markers?.reportCount && <Text style={metaStyle} numberOfLines={1}>{markers.reportCount} external {markers.reportCount === 1 ? 'report' : 'reports'}</Text>}
          </> : !!teamName && <Text numberOfLines={1} style={[...metaStyle, home && styles.homeMatchTeamName]}>{teamName}</Text>}
        </Pressable>;
      })}
    </View>)}
    {home && scoreboard}
    </MagnoliaCard>
  </View>;
}

const matchMetaColors = { blue: '#9ba6e5', red: '#e4a29f' } as const;
const matchSubmitted = {
  blue: require('../../assets/competition/match-submitted-blue.svg'),
  red: require('../../assets/competition/match-submitted-red.svg'),
};

export const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  caption: { color: colors.secondary, fontSize: 13, lineHeight: 19 },
  inputText: { color: colors.text, fontSize: 15, minHeight: 42, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center' },
  title: { color: colors.text, fontSize: 17, fontWeight: '500', textAlign: 'center', flexShrink: 1 },
  large: { color: colors.text, fontSize: 28, fontWeight: '500', lineHeight: 36, marginHorizontal: 16, marginBottom: 12 },
  section: { color: colors.text, fontSize: 20, fontWeight: '500', lineHeight: 28 },
  topbar: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  side: { width: 48, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  body: { paddingHorizontal: 26, paddingTop: 10, paddingBottom: 24, gap: 10, flexGrow: 1 },
  pinnedSearch: { paddingHorizontal: 26, paddingVertical: 10 },
  belowPinnedSearch: { paddingTop: 0 },
  compact: { paddingHorizontal: 16, paddingTop: 0 },
  footer: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 8, gap: 8 },
  assignmentFooter: { paddingHorizontal: 26, paddingBottom: 10 },
  iconButton: { width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  iconSelected: { backgroundColor: '#393939' },
  iconHover: { backgroundColor: '#383838' },
  iconPressed: { backgroundColor: '#484848' },
  tabBar: { flexDirection: 'row', height: dashboardTabBarHeight, borderTopColor: colors.border, borderTopWidth: 1 },
  tab: { flex: 1, minWidth: 0, gap: 2, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { color: colors.secondary, fontSize: 12, lineHeight: 16, fontWeight: '500' },
  active: { color: colors.accent },
  flexText: { flex: 1, minWidth: 0 },
  row: { minHeight: 52, gap: 10, flexDirection: 'row', alignItems: 'center' },
  card: { backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 8 },
  chartCard: { backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: 7, padding: 14, gap: 8 },
  chartTitle: { color: colors.text, fontSize: 15, lineHeight: 20, fontWeight: '500' },
  chartCanvas: { width: '100%', maxWidth: 520, aspectRatio: 320 / 242, alignSelf: 'center' },
  search: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8, borderColor: '#666', borderWidth: 1, borderRadius: 8, backgroundColor: colors.field },
  button: { minHeight: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, backgroundColor: colors.accent, flexShrink: 0 },
  secondary: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border },
  buttonText: { color: '#211631', fontSize: 15, fontWeight: '600' },
  buttonLightText: { color: colors.text },
  buttonHover: { backgroundColor: '#424242' },
  buttonDown: { backgroundColor: '#4c4c4c' },
  dangerButton: { backgroundColor: '#a82d2a' },
  disabled: { opacity: 0.42 },
  segmented: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 38, borderRadius: 8, paddingHorizontal: 5 },
  selected: { backgroundColor: colors.border },
  segmentLabel: { color: colors.secondary, fontSize: 14, lineHeight: 20, textAlign: 'center', fontWeight: '500' },
  segmentLabelSelected: { color: colors.text },
  empty: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 10 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: '#0005' },
  dialogCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 400, minHeight: 100, backgroundColor: '#262626', borderColor: colors.border, borderWidth: 1, padding: 24, borderRadius: 16, gap: 12 },
  cardDialog: { maxWidth: 341, minHeight: 0, padding: 0, borderWidth: 0, backgroundColor: 'transparent' },
  dialogTitle: { color: colors.text, fontSize: 20, fontWeight: '500', lineHeight: 28 },
  match: { borderRadius: 7, borderWidth: 0, padding: 0, gap: 0, backgroundColor: colors.panel, overflow: 'hidden' },
  matchHeading: { minHeight: 44, flexDirection: 'row', gap: 7, alignItems: 'center', paddingHorizontal: 10 },
  homeMatchHeading: { minHeight: 41, paddingRight: 8 },
  homeMatchBadge: { flexShrink: 0, minHeight: 21, paddingHorizontal: 7, paddingVertical: 4 },
  homeMatchChevron: { width: 18, height: 18, flexShrink: 0 },
  homeMatchAlliance: { paddingVertical: 7, alignItems: 'center', gap: 0 },
  homeMatchTeamNumber: { color: '#e0e0e0', fontSize: 16, lineHeight: 24, fontWeight: '400' },
  homeMatchTeamName: { fontSize: 10, lineHeight: 12 },
  matchName: { color: colors.text, fontSize: 14, fontWeight: '500', lineHeight: 20, flexShrink: 1 },
  matchTeamNumber: { color: colors.text, fontSize: 18, lineHeight: 22, fontVariant: ['tabular-nums'] },
  matchScout: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' },
  matchCheck: { width: 18, height: 18 },
  badge: { color: colors.text, backgroundColor: colors.border, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 3, fontSize: 10, lineHeight: 13, fontWeight: '500', letterSpacing: 0.4, flexShrink: 1 },
  alliance: { paddingHorizontal: 10, paddingVertical: 8, minHeight: 38, flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  allianceCoverage: { minHeight: 72, paddingVertical: 9 },
  slot: { flex: 1, minWidth: 0, gap: 1 },
  matchSmall: { fontSize: 12, lineHeight: 15, maxWidth: '100%' },
  centerText: { textAlign: 'center' },
  endText: { textAlign: 'right' },
  logo: { width: 38, height: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 4, overflow: 'hidden' },
  logoText: { color: '#f0f0f0', fontSize: 11, fontWeight: '700' },
}) satisfies Record<string, ViewStyle | object>;
