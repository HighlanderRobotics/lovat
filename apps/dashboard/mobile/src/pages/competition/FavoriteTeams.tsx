import { Message, Page } from '../../components/ui';
import { useDashboard } from '../../lib/navigation/navigation';
import { TeamRow } from '../../components/competition/TeamRow';

export function Favorites() {
  const { back, favorites, roster } = useDashboard();
  const visible = favorites.filter(number => !roster.get(number)?.robotBuildId);
  return <Page title="Favorite Teams" back={back} compact>
    {visible.map(number => <TeamRow key={number} number={number} />)}
    {!visible.length && <Message empty="No favorite teams" />}
  </Page>;
}
