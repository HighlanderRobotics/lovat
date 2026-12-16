import { Message, Page } from '../../components/ui';
import { useDashboard } from '../../lib/navigation';
import { TeamRow } from './TeamRow';

export function Favorites() {
  const { back, favorites } = useDashboard();
  return <Page title="Favorite Teams" back={back} compact>
    {favorites.map(number => <TeamRow key={number} number={number} />)}
    {!favorites.length && <Message empty="No favorite teams" />}
  </Page>;
}
