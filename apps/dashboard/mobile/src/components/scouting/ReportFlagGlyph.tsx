import { Image } from 'expo-image';
import { useMagnolia } from '@highlanderrobotics/magnolia-react-native/v2';
const flagOutline = require('../../../assets/scouting/report-flag-outline.svg');
const flagFilled = require('../../../assets/scouting/report-flag-filled.svg');

export function ReportFlagGlyph({ flagged, label }: { flagged: boolean; label?: string }) {
  const { colors: palette } = useMagnolia();
  return <Image source={flagged ? flagFilled : flagOutline} contentFit="contain"
    tintColor={flagged ? palette['color/fg/danger'] : undefined} accessible={Boolean(label)}
    accessibilityLabel={label} style={{ width: 24, height: 24 }} />;
}
