import type { ReactNode, Ref } from 'react';
import type { Route } from './navigation';

export type SceneCommand = 'push' | 'pop' | 'tab';
export type NativeSceneHandle = { change(next: Route[], mode: SceneCommand): boolean };
export type NativeSceneProps = {
  ref: Ref<NativeSceneHandle>;
  reduceMotion: boolean;
  renderRoot: (focused: boolean) => ReactNode;
  renderDetail: (route: Route, focused: boolean) => ReactNode;
  onDetailsChange: (details: Route[]) => void;
};
