import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, IconButton, Message, Page, Row, Search, styles } from '../components/ui';
import { request, type Event, type Team } from '../lib/api';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import { CheckboxRow } from './Settings';
import { describeSources, includesSource, sameSources, toggleSource, type SourceRule, type SourceRules } from './source-rules';

const settingsPath = '/v1/manager/settings/sources';
const pageSize = 75;
export function loadSourceRules(signal?: AbortSignal) {
  return request<SourceRules>(settingsPath, { signal });
}

type CatalogItem<T> = { value: T; label: string };
type Catalog<T> = { items: CatalogItem<T>[]; count: number };
type SourcePickerProps<T extends number | string> = {
  current: boolean;
  title: string;
  placeholder: string;
  onlyLabel: string;
  own?: CatalogItem<T>;
  getRule: (rules: SourceRules) => SourceRule<T>;
  setRule: (rules: SourceRules, draft: SourceRule<T>) => SourceRules;
  catalog: (query: string, offset: number, signal: AbortSignal) => Promise<Catalog<T>>;
  summarize: (value: T) => string;
};

function SourcePicker<T extends number | string>({
  current, title, placeholder, onlyLabel, own, getRule, setRule, catalog, summarize,
}: SourcePickerProps<T>) {
  const { back, notice, scheduleState, invalidatePredictions } = useDashboard();
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [loaded, setLoaded] = useState<{ filter: string; items: CatalogItem<T>[] }>();
  const [draft, setDraft] = useState<SourceRule<T>>();
  const [saving, setSaving] = useState(false);
  const visible = useRef(current);
  useEffect(() => {
    visible.current = current;
    return () => { visible.current = false; };
  }, [current]);
  useEffect(() => {
    if (query.trim() === filter) return;
    const timer = setTimeout(() => {
      setFilter(query.trim());
      setOffset(0);
    }, 150);
    return () => clearTimeout(timer);
  }, [query, filter]);

  const rules = useLoad(settingsPath, loadSourceRules);
  const page = useLoad(JSON.stringify([filter, offset]), signal => catalog(filter, offset, signal));
  useEffect(() => {
    if (!page.data) return;
    const items = page.data.items;
    setLoaded(previous => {
      const existing = offset && previous?.filter === filter ? previous.items : [];
      const byValue = new Map(existing.map(item => [item.value, item]));
      for (const item of items) byValue.set(item.value, item);
      return { filter, items: [...byValue.values()] };
    });
  }, [filter, offset, page.data]);

  const persisted = rules.data && getRule(rules.data);
  const selected = draft ?? persisted;
  const dirty = !!persisted && !!selected && !sameSources(persisted, selected);
  const all = selected?.mode === 'EXCLUDE' && selected.items.length === 0;
  const filtering = filter !== query.trim();
  const items = new Map<T, CatalogItem<T>>();
  if (!filtering) {
    if (!filter && own) items.set(own.value, own);
    if (loaded?.filter === filter) for (const item of loaded.items) items.set(item.value, item);
    if (!filter && persisted && selected) {
      for (const value of new Set([...persisted.items, ...selected.items])) {
        if (!items.has(value)) items.set(value, { value, label: summarize(value) });
      }
    }
  }

  async function save() {
    if (!dirty || !draft || !persisted || saving) return;
    setSaving(true);
    try {
      const latest = await loadSourceRules();
      if (!sameSources(getRule(latest), persisted)) {
        setDraft(undefined);
        rules.reload();
        invalidatePredictions();
        notice('Sources changed on another device. Your unsaved changes were cleared.', true);
        return;
      }
      try { await request(settingsPath, { method: 'PUT', body: setRule(latest, draft) }); }
      finally { invalidatePredictions(); }
      scheduleState.reload();
      notice('Data sources updated');
      if (visible.current) back();
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }

  return <Page title={title} back={saving ? undefined : back} compact
    titleControl={search && <Search header placeholder={placeholder} value={query} onChange={setQuery} autoFocus />}
    action={<IconButton label={search ? 'Close search' : placeholder} icon={search ? '×' : 'Search'} onPress={() => {
      setSearch(!search);
      if (search) setQuery('');
    }} />}
    footer={<View style={{ flex: 1, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 20, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={styles.flexText}><Button secondary label={onlyLabel} disabled={!selected || !own || saving}
          onPress={() => { if (own) setDraft({ mode: 'INCLUDE', items: [own.value] }); }} /></View>
        <View style={styles.flexText}><Button secondary label={all ? 'Deselect all' : 'Select all'} disabled={!selected || saving}
          onPress={() => setDraft({ mode: all ? 'INCLUDE' : 'EXCLUDE', items: [] })} /></View>
      </View>
      <Button label="Apply changes" disabled={!dirty || saving} onPress={() => void save()} />
    </View>}>
    <View style={{ paddingHorizontal: 10, paddingTop: 3, gap: 5 }}>
      <Message {...rules} retry={rules.reload} />
      {selected && [...items.values()].map(item => <CheckboxRow key={item.value} label={item.label} checked={includesSource(selected, item.value)}
        disabled={saving} toggle={() => setDraft(previous => toggleSource(previous ?? selected, item.value))} />)}
      <Message {...page} loading={filtering || page.loading} retry={page.reload}
        empty={!filtering && !page.loading && !items.size ? 'No matches found' : undefined} />
      {!!page.data && offset + pageSize < page.data.count &&
        <Button secondary label="Load more" disabled={saving || filtering} onPress={() => setOffset(offset + pageSize)} />}
    </View>
  </Page>;
}

function eventLabel(event: Event) {
  const year = /^\d{4}/.exec(event.key)?.[0];
  return year && !event.name.startsWith(year) ? year + ' ' + event.name : event.name;
}

export function TeamSource({ current }: { current: boolean }) {
  const { profile } = useDashboard();
  const number = profile.team?.team.number;
  const label = (value: number) => 'Team ' + value;
  return <SourcePicker current={current} title="Use Data From Teams" placeholder="Search teams" onlyLabel="Just my team"
    own={number ? { value: number, label: label(number) } : undefined} summarize={label}
    getRule={rules => rules.teamSourceRule} setRule={(rules, teamSourceRule) => ({ ...rules, teamSourceRule })}
    catalog={async (filter, offset, signal) => {
      const page = await request<{ teams: Team[]; count: number }>('/v1/manager/teams?' +
        new URLSearchParams({ take: String(pageSize), skip: String(offset), filter }), { signal });
      return { items: page.teams.map(team => ({ value: team.number, label: label(team.number) })), count: page.count };
    }} />;
}

export function TournamentSource({ current }: { current: boolean }) {
  const { event } = useDashboard();
  return <SourcePicker current={current} title="Use Data From Tournaments" placeholder="Search tournaments" onlyLabel="Just this tournament"
    own={event ? { value: event.key, label: eventLabel(event) } : undefined} summarize={key => key.toUpperCase()}
    getRule={rules => rules.tournamentSourceRule} setRule={(rules, tournamentSourceRule) => ({ ...rules, tournamentSourceRule })}
    catalog={async (filter, offset, signal) => {
      const page = await request<{ tournaments: Event[]; count: number }>('/v1/manager/tournaments?' +
        new URLSearchParams({ take: String(pageSize), skip: String(offset), filter }), { signal });
      return { items: page.tournaments.map(row => ({ value: row.key, label: eventLabel(row) })), count: page.count };
    }} />;
}

export function DataSources({ current }: { current: boolean }) {
  const { back, event, go } = useDashboard();
  // This screen stays mounted underneath the picker. Refresh when the user returns.
  const result = useLoad(current ? settingsPath : null, loadSourceRules);
  return <Page title="Data Source" back={back}>
    <Row card title="Tournament At" subtitle={event?.name} onPress={() => go({ name: 'events' })} />
    <Message {...result} retry={result.reload} />
    <Row card title="Use Data From Teams" subtitle={result.data && describeSources(result.data.teamSourceRule, 'team', number => 'Team ' + number)}
      onPress={() => go({ name: 'team-source' })} />
    <Row card title="Use Data From Tournaments" subtitle={result.data && describeSources(result.data.tournamentSourceRule, 'tournament', key => 'Just ' + key.toUpperCase())}
      onPress={() => go({ name: 'tournament-source' })} />
  </Page>;
}
