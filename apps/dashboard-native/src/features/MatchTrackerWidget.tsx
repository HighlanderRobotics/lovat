import { Image, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, padding } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';
import type { TrackerContent } from './match-tracker-state';

function TrackerLayout(props: TrackerContent, environment: LiveActivityEnvironment) {
  'widget';
  const accent = environment.isLuminanceReduced ? '#FFFFFF' : '#b59aff';
  return {
    banner: (
      <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 14 })]}>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(accent)]}>{props.eventName}</Text>
        <Text modifiers={[font({ size: 20, weight: 'bold' })]}>{props.matchLabel} · {props.allianceName}</Text>
        <Text>Team {props.team}{props.partners ? ' · ' + props.partners : ''}</Text>
        {props.opponents ? <Text>Opponents: {props.opponents}</Text> : null}
        {environment.isStale ? <Text>Open Lovat to refresh</Text>
          : props.confirmedCurrent ? <Text>Now playing: {props.confirmedCurrent}</Text> : null}
      </VStack>
    ),
    compactLeading: <Image systemName="binoculars.fill" color={accent} />,
    compactTrailing: <Text>{props.matchLabel.replace('Qualification ', 'Q').replace('Elimination ', 'E')}</Text>,
    minimal: <Image systemName="binoculars.fill" color={accent} />,
    expandedLeading: <Text modifiers={[foregroundStyle(accent)]}>Team {props.team}</Text>,
    expandedTrailing: <Text>{props.allianceName}</Text>,
    expandedBottom: <VStack spacing={4}>
      <Text modifiers={[font({ size: 18, weight: 'bold' })]}>{props.matchLabel}</Text>
      <Text>{environment.isStale ? 'Open Lovat to refresh' : props.eventName}</Text>
    </VStack>,
  };
}

export default createLiveActivity('LovatMatchTracker', TrackerLayout);
