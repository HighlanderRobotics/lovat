import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { ListSeparator } from '../../components/ListSeparator';
import { Message, Page, Row, Search, styles } from '../../components/ui';
import catalog from '../../features/compliance/third-party-notices.json';
import { useDashboard } from '../../lib/navigation/navigation';

const texts: Readonly<Record<string, string>> = catalog.texts;

export function ThirdPartyLicenses() {
  const { back, go } = useDashboard();
  const [query, setQuery] = useState('');
  const results = useMemo(() => {
    const value = query.trim().toLowerCase();
    return value ? catalog.packages.filter(item => (item.name + ' ' + item.license).toLowerCase().includes(value)) : catalog.packages;
  }, [query]);

  return <Page title="Third-party licenses" back={back} compact scroll={false}
    sticky={<Search placeholder="Search licenses" value={query} onChange={setQuery} />}>
    <FlatList data={results} keyExtractor={item => item.key} style={styles.flexText}
      keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, styles.compact, { gap: 0 }]}
      ItemSeparatorComponent={ListSeparator}
      ListEmptyComponent={<Message empty="No matching licenses" />}
      renderItem={({ item }) => <Row card title={item.name} subtitle={item.version + ' · ' + item.license}
        onPress={() => go({ name: 'third-party-license', id: item.key })} />} />
  </Page>;
}

export function ThirdPartyLicense({ id }: { id: string }) {
  const { back } = useDashboard();
  const item = catalog.packages.find(entry => entry.key === id);
  return <Page title="License notice" back={back} compact>
    {!item ? <Message empty="License notice unavailable" /> : <>
      <Text accessibilityRole="header" style={styles.section}>{item.name}</Text>
      <Text style={styles.caption}>{item.version} · {item.license}</Text>
      {item.notices.map(({ id, source }) => <View key={id + ':' + source} style={styles.card}>
        <Text accessibilityRole="header" style={styles.caption}>{source}</Text>
        <Text selectable style={[styles.text, { marginTop: 8, lineHeight: 22 }]}>{texts[id]}</Text>
      </View>)}
    </>}
  </Page>;
}
