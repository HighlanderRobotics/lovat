import { picklistMetricLabel, formatPicklistScore } from '../../features/picklists/picklist-display';
import { Text,View } from 'react-native';
import { colors,styles } from '../../components/ui';
import { type ScoredTeam } from '../../features/picklists/picklist-model';

export function ScrollContributions({ contributions }: { contributions: NonNullable<ScoredTeam['breakdown']> }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.border }}>
    {contributions.map((item, index) => <View key={item.type} style={{ flexBasis: 100, flexGrow: Math.abs(item.result ?? 0),
      minWidth: 85, backgroundColor: index === 0 ? colors.accent : '#414141', paddingHorizontal: 10,
      paddingVertical: 5, borderRightWidth: 1, borderRightColor: colors.panel }}>
      <Text style={[styles.text, index === 0 && { color: '#161116' }]}>{formatPicklistScore(item.result)}</Text>
      <Text style={[styles.caption, index === 0 && { color: '#251827' }]} numberOfLines={1}>{picklistMetricLabel(item.type)}</Text>
    </View>)}
  </View>;
}
