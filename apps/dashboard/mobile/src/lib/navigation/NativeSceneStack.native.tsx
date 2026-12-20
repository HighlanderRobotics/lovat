import { NavigationContainer, DarkTheme, StackActions, useIsFocused, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useImperativeHandle, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { colors } from '../../components/ui';
import { routeKey } from './route-scenes';
import type { Route } from './navigation';
import type { NativeSceneProps } from './native-scene-types';

type Params = { Dashboard: undefined; Detail: { route: Route } };
const Stack = createNativeStackNavigator<Params>();
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg } };
const screenStyle = { backgroundColor: colors.bg };

export const usesNativeStack = true;

function Scene({ render }: { render: (focused: boolean) => ReactNode }) {
  const focused = useIsFocused();
  return render(focused);
}

export function NativeSceneStack({ ref, reduceMotion, renderRoot, renderDetail, onDetailsChange }: NativeSceneProps) {
  const navigation = useNavigationContainerRef<Params>();
  useImperativeHandle(ref, () => ({
    change(next, mode) {
      if (!navigation.isReady()) return false;
      const state = navigation.getRootState();
      if (!state) return false;

      const detail = next.length > 1 ? next[next.length - 1] : undefined;
      if (mode === 'tab') {
        // Keep the Dashboard route key so its visited tabs and scroll positions survive.
        if (detail) navigation.reset({ index: 1, routes: [{ name: 'Dashboard', key: state.routes[0].key }, { name: 'Detail', params: { route: detail } }] });
        else if (state.index > 0) navigation.dispatch(StackActions.popToTop());
      } else if (mode === 'pop') {
        const index = detail ? state.routes.findIndex(screen =>
          screen.name === 'Detail' && routeKey((screen.params as Params['Detail']).route) === routeKey(detail)) : 0;
        if (index < 0 || index >= state.index) return false;
        navigation.dispatch(StackActions.pop(state.index - index));
      } else if (detail) {
        const current = state.routes[state.index];
        const currentDetail = (current.params as Params['Detail'] | undefined)?.route;
        if (currentDetail && routeKey(currentDetail) === routeKey(detail)) return false;
        navigation.dispatch(next.length === state.routes.length && state.index > 0
          ? StackActions.replace('Detail', { route: detail })
          : StackActions.push('Detail', { route: detail }));
      }
      return true;
    },
  }), [navigation]);

  return <NavigationContainer ref={navigation} theme={theme} onStateChange={state => {
    if (!state) return;
    onDetailsChange(state.routes.slice(1, state.index + 1).flatMap(screen =>
      screen.name === 'Detail' && screen.params ? [(screen.params as Params['Detail']).route] : []));
  }}>
    <Stack.Navigator screenOptions={{
      headerShown: false, contentStyle: screenStyle,
      animation: reduceMotion ? 'none' : Platform.OS === 'android' ? 'slide_from_right' : 'default',
      gestureEnabled: true, fullScreenGestureEnabled: false,
    }}>
      <Stack.Screen name="Dashboard">{() => <Scene render={renderRoot} />}</Stack.Screen>
      <Stack.Screen name="Detail" options={({ route }) => ({
        // Settings used a vertical entrance before native navigation. Keep the native edge-back gesture.
        ...(route.params.route.name === 'settings' && !reduceMotion && { animation: 'slide_from_bottom' as const }),
      })}>{({ route }) => <Scene render={focused => renderDetail(route.params.route, focused)} />}</Stack.Screen>
    </Stack.Navigator>
  </NavigationContainer>;
}
