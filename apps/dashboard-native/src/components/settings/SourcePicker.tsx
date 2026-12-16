import * as accounts from '../../lib/api/accounts';
import { useEffect,useRef,useState } from 'react';
import { View } from 'react-native';
import { Button,IconButton,Message,Page,Search,styles } from '../../components/ui';
import { useLoad } from '../../lib/data/load';
import { useCatalogPage } from '../../lib/data/useCatalogPage';
import { useDashboard } from '../../lib/navigation/navigation';
import { CheckboxRow } from '../../components/CheckboxRow';
import { includesSource,sameSources,toggleSource,type SourceRule,type SourceRules } from '../../features/settings/source-rules';

export const sourcePageSize = 75;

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

export function SourcePicker<T extends number | string>({
  current, title, placeholder, onlyLabel, own, getRule, setRule, catalog, summarize,
}: SourcePickerProps<T>) {
  const { back, notice, scheduleState, invalidatePredictions } = useDashboard();
  const [search, setSearch] = useState(false);
  const { query, setQuery, filter, offset, setOffset, filtering, key } = useCatalogPage();
  const [loaded, setLoaded] = useState<{ filter: string; items: CatalogItem<T>[] }>();
  const [draft, setDraft] = useState<SourceRule<T>>();
  const [saving, setSaving] = useState(false);
  const visible = useRef(current);
  useEffect(() => {
    visible.current = current;
    return () => { visible.current = false; };
  }, [current]);
  const rules = useLoad('source-rules', accounts.loadSourceRules);
  const page = useLoad(key, signal => catalog(filter, offset, signal));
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
      const latest = await accounts.loadSourceRules();
      if (!sameSources(getRule(latest), persisted)) {
        setDraft(undefined);
        rules.reload();
        invalidatePredictions();
        notice('Sources changed on another device. Your unsaved changes were cleared.', true);
        return;
      }
      try { await accounts.saveSourceRules(setRule(latest, draft)); }
      finally { invalidatePredictions(); }
      scheduleState.reload();
      notice('Data sources updated');
      if (visible.current) back();
    } catch (error) { notice((error as Error).message, true); }
    finally { setSaving(false); }
  }

  return <Page title={title} back={saving ? undefined : back} compact
    titleControl={search && <Search header placeholder={placeholder} value={query} onChange={setQuery} autoFocus />}
    action={<IconButton label={search ? 'Close search' : placeholder} icon={search ? 'Close' : 'Search'} onPress={() => {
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
      {!!page.data && offset + sourcePageSize < page.data.count &&
        <Button secondary label="Load more" disabled={saving || filtering} onPress={() => setOffset(offset + sourcePageSize)} />}
    </View>
  </Page>;
}
