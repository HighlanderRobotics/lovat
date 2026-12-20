import type { NativeSceneProps } from './native-scene-types';

// The browser retains its existing route and keyboard behavior.
export const usesNativeStack = false;
export function NativeSceneStack(_props: NativeSceneProps) { return null; }
