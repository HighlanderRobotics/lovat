export type AnswerPhoto = { kind: 'remote'; uri: string } | {kind:'bucket'; ref:string} | { kind: 'robot'; team: number; event?: string };

export function answerPhotos(answer: unknown): AnswerPhoto[] {
  const candidates = Array.isArray(answer) ? answer : [answer];
  return candidates.flatMap((value): AnswerPhoto[] => {
    if (typeof value !== 'string') return [];
    if (/^lovat-photo:forms\/\d+\/(?:[a-f0-9]{64}\/){4}\d+\/[a-f0-9]{64}$/.test(value)) return [{kind:'bucket',ref:value}];
    if (value === '/design-assets/baed9.png') return [{ kind: 'robot', team: 8033, event: '2026casnf' }];
    const local = /^\/robot-photos\/2026-(\d+)\.jpg$/.exec(value);
    if (local) return [{ kind: 'robot', team: Number(local[1]) }];
    if (/^data:image\/(?:jpeg|png|webp|gif|avif);base64,[a-z\d+/]+={0,2}$/i.test(value)) return [{ kind: 'remote', uri: value }];
    if (!/^https:\/\//i.test(value)) return [];
    try {
      const url = new URL(value);
      return url.hostname && !url.username && !url.password ? [{ kind: 'remote', uri: value }] : [];
    } catch {
      return [];
    }
  });
}

export function photoIndex(index: number, direction: number, count: number) {
  return count > 0 ? ((index + direction) % count + count) % count : 0;
}
