import { browserMode } from '../lib/browser-preview';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors } from './ui';

const cache = new Map<number, { expires: number; result: Promise<string | undefined> }>();

function primaryColor(team: number) {
  const cached = cache.get(team);
  if (cached && cached.expires > Date.now()) return cached.result;
  if (cache.size >= 512) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const result = (async () => {
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), 5000);
    try {
      if (browserMode !== 'native') return undefined;
      const response = await fetch(`https://api.frc-colors.com/v1/team/${team}`, { signal: control.signal });
      if (!response.ok) return;
      const { primaryHex } = await response.json();
      return typeof primaryHex === 'string' && /^#[0-9a-f]{6}$/i.test(primaryHex) ? primaryHex : undefined;
    } catch { return; }
    finally { clearTimeout(timer); }
  })();
  cache.set(team, { expires: Date.now() + 3_600_000, result });
  return result;
}

export function TeamTint({ number, flat = false }: { number: number; flat?: boolean }) {
  const [entry, setEntry] = useState<{ number: number; color: string }>();
  const palettes = ['#555555', '#346392', '#9a413d', '#857036', '#366c5b'];
  useEffect(() => {
    let current = true;
    if (Number.isSafeInteger(number) && number > 0) {
      void primaryColor(number).then(color => { if (current && color) setEntry({ number, color }); });
    }
    return () => { current = false; };
  }, [number]);
  const color = entry?.number === number ? entry.color : palettes[Math.abs(number) % palettes.length] ?? colors.panel;
  const [red, green, blue] = color.slice(1).match(/../g)!.map(channel => parseInt(channel, 16));
  const tint = red > green + 10 && blue > green + 15 && blue > red * 0.85 ? colors.panel : color;
  if (flat) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tint + '40', borderRadius: 7 }]} />;
  const id = 'team-tint-' + number;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 7, overflow: 'hidden' }]}>
    <Svg width="100%" height="100%">
      <Defs><LinearGradient id={id} x1="0%" x2="100%" y1="0%" y2="0%">
        <Stop offset="0" stopColor={tint} stopOpacity={0.45} /><Stop offset="1" stopColor={tint} stopOpacity={0} />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={'url(#' + id + ')'} />
    </Svg>
  </View>;
}
