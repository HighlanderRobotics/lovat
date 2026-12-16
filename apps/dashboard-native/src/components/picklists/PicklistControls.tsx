
import { useRef } from 'react';
import { Modal,PanResponder,Pressable,Text,View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';

import { Slider } from '@highlanderrobotics/magnolia-react-native/v2';
import { DialogBackdrop,ToastNotice,colors,styles } from '../ui';











export function WeightSlider({ label, weight, set }: { label: string; weight: number; set: (weight: number) => void }) {
  return <Slider label={label} value={weight} min={0} max={10} step={1} formatValue={value => value + 'x'} onValueChange={set} />;
}

const sheetIcons = {
  share: require('../../../assets/picklists/picklist-share.svg'),
  edit: require('../../../assets/picklists/picklist-edit.svg'),
  unlock: require('../../../assets/picklists/picklist-unlock.svg'),
  duplicate: require('../../../assets/picklists/picklist-duplicate.svg'),
  export: require('../../../assets/picklists/picklist-export.svg'),
  delete: require('../../../assets/picklists/picklist-delete.svg'),
  close: require('../../../assets/picklists/picklist-close.svg'),
};
export type MenuItem = { icon: keyof typeof sheetIcons; label: string; action: () => void };

export function SettingsSheet({ title, close, actions }: { title: string; close: () => void; actions: MenuItem[] }) {
  return <Modal visible transparent animationType="slide" onRequestClose={close}>
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <DialogBackdrop label="Dismiss settings" close={close} />
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.panel, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, borderTopLeftRadius: 18, borderTopRightRadius: 18 }}>
        <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: '#666', alignSelf: 'center' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, marginTop: 8 }}>
          <Text style={[styles.text, styles.flexText]} numberOfLines={1}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={close}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={sheetIcons.close} style={{ width: 20, height: 20 }} contentFit="contain" />
          </Pressable>
        </View>
        {actions.map(action => <Pressable key={action.label} accessibilityRole="button" onPress={action.action}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image source={sheetIcons[action.icon]} style={{ width: 20, height: 20 }} contentFit="contain" />
          <Text style={[styles.text, action.icon === 'delete' && { color: '#ff8581' }]}>{action.label}</Text>
        </Pressable>)}
      </SafeAreaView>
      <ToastNotice />
    </View>
  </Modal>;
}

export const rowHeight = 62;
export function DragHandle({ number, index, length, start, move, end }: {
  number: number; index: number; length: number; start: (y: number) => void;
  move: (index: number, y: number) => void; end: () => void;
}) {
  const current = useRef({ index, length, start, move, end });
  current.current = { index, length, start, move, end };
  const gesture = useRef({ index: 0 });
  const controller = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: (event, state) => {
      gesture.current = { index: current.current.index };
      current.current.start(state.y0 || event.nativeEvent.pageY);
    },
    onPanResponderMove: (_, state) => current.current.move(gesture.current.index + state.dy / rowHeight, state.moveY),
    onPanResponderRelease: () => current.current.end(),
    onPanResponderTerminate: () => current.current.end(),
    onPanResponderTerminationRequest: () => false,
  })).current;
  return <View {...controller.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={'Reorder team ' + number}
    accessibilityValue={{ min: 1, max: length, now: index + 1 }}
    accessibilityActions={[{ name: 'decrement', label: 'Move up' }, { name: 'increment', label: 'Move down' }]}
    onAccessibilityAction={event => {
      current.current.move(index + (event.nativeEvent.actionName === 'decrement' ? -1 : 1), -1);
      current.current.end();
    }}
    style={{ width: 26, alignItems: 'center', justifyContent: 'center', minHeight: 52 }}>
    <Text style={[styles.text, { fontSize: 20 }]}>⠿</Text>
  </View>;
}
