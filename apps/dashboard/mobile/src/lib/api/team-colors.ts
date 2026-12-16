import { browserMode } from '../browser/browser-preview';

const cache = new Map<number, { expires: number; result: Promise<string | undefined> }>();

export function primaryColor(team: number) {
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
