import { Row, TeamLogo } from '../ui';
import { useDashboard } from '../../lib/navigation/navigation';

export function TeamRow({ number, detail, onPress }: { number: number; detail?: string; onPress?: () => void }) {
  const { roster, go } = useDashboard();
  const team = roster.get(number) ?? { number, name: '' };
  return <Row title={team.displayNumber ?? String(number)} subtitle={team.displayNumber ? 'Event alias · ' + number : team.name} detail={detail} leading={<TeamLogo team={team} />} card onPress={onPress ?? (() => go({ name: 'team', number }))} />;
}
