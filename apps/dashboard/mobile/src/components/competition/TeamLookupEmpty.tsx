import { Image } from 'expo-image';
import { Text } from '@highlanderrobotics/magnolia-react-native/v2';
import { StyleSheet, View } from 'react-native';
import { colors } from '../ui';

const configurations = {
  data: { title: 'No data for this team', detail: 'Try searching for another team or selecting another form', art: 'data' },
  notes: { title: 'No notes for this team', art: 'data' },
  matches: { title: 'No matches for this team', detail: 'Try searching for another team or waiting for the schedule to be released', art: 'schedule' },
  overview: { title: 'No info for this team', detail: 'Try searching for another team or switching your tournament', art: 'schedule' },
} as const;

const illustrations = {
  data: require('../../../assets/competition/team-lookup-no-data.png'),
  schedule: require('../../../assets/competition/team-lookup-no-matches.png'),
};

export function TeamLookupEmpty({ kind }: { kind: keyof typeof configurations }) {
  const content = configurations[kind];
  return <View testID={'team-lookup-empty-' + kind}
    style={[emptyStyles.container, content.art === 'schedule' && emptyStyles.schedule]}>
    <Image source={illustrations[content.art]} accessible={false} contentFit="cover"
      style={[emptyStyles.illustration, { aspectRatio: content.art === 'data' ? 341 / 333 : 341 / 125 }]} />
    <Text accessibilityRole="header" style={emptyStyles.heading}>{content.title}</Text>
    {'detail' in content && <Text style={emptyStyles.detail}>{content.detail}</Text>}
  </View>;
}

const emptyStyles = StyleSheet.create({
  container: { alignSelf: 'center', width: '100%', maxWidth: 341, alignItems: 'center', gap: 10 },
  schedule: { paddingTop: 22 },
  illustration: { width: '100%' },
  heading: { color: colors.text, textAlign: 'center', fontSize: 28, lineHeight: 36, fontWeight: '500', letterSpacing: -0.28 },
  detail: { color: colors.text, textAlign: 'center', fontSize: 16, lineHeight: 24 },
});
