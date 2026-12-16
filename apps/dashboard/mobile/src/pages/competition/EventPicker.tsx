import * as competition from '../../lib/api/competition';
import { Button, Message, Page, Row, Search } from '../../components/ui';
import { useLoad } from '../../lib/data/load';
import { useCatalogPage } from '../../lib/data/useCatalogPage';
import { useDashboard } from '../../lib/navigation/navigation';

export function Events() {
  const { back, pickEvent, event } = useDashboard();
  const pageSize = 40;
  const { query, setQuery, filter, offset, setOffset, filtering, key } = useCatalogPage();
  const catalog = useLoad(key, signal => competition.eventCatalog(pageSize, offset, filter, signal));
  const data = filtering ? undefined : catalog.data;
  return <Page title="Data Source" back={back} compact>
    <Search value={query} onChange={setQuery} placeholder="Search tournaments" />
    <Message {...catalog} loading={filtering || catalog.loading} retry={catalog.reload}
      empty={data && !data.tournaments.length ? 'No tournaments found' : undefined} />
    {data?.tournaments.map(row => <Row key={row.key} card title={row.name} subtitle={row.location} detail={row.key === event?.key ? '✓' : undefined} onPress={() => pickEvent(row)} />)}
    {!filtering && offset > 0 && <Button label="Previous" secondary onPress={() => setOffset(offset - pageSize)} />}
    {(data?.count ?? 0) > offset + pageSize && <Button label="Next" secondary onPress={() => setOffset(offset + pageSize)} />}
  </Page>;
}
