import type { Event, Profile } from '../api';

export type BrowserMode = 'native' | 'preview' | 'authenticated' | 'disabled';
export type BrowserSeed = { profile: Profile; event: Event };
export const browserMode: BrowserMode = 'native';
export const browserSeed: BrowserSeed | undefined = undefined;
export function browserRequest(_path: string, _method: string): { status: number; value: unknown } {
  return { status: 404, value: { message: 'Browser preview unavailable.' } };
}
