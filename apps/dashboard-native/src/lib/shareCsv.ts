import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { randomUUID } from 'expo-crypto';

async function shareText(name: string, contents: string, format: 'csv' | 'json') {
  if (!await isAvailableAsync()) throw new Error('File sharing is unavailable.');
  const sanitized = name.replace(/[^a-z0-9._ -]/gi, '-').trim().slice(0, 100);
  const file = new File(Paths.cache, (sanitized || 'Lovat') + '-' + randomUUID().slice(0, 8) + '.' + format);
  try {
    file.create();
    file.write(contents);
    await shareAsync(file.uri, format === 'csv'
      ? { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' }
      : { mimeType: 'application/json', UTI: 'public.json' });
  } finally {
    if (file.exists) try { file.delete(); } catch { /* Temporary cache can be reclaimed by the system. */ }
  }
}

export const shareCsv = (name: string, contents: string) => shareText(name, contents, 'csv');
export const shareJson = (name: string, contents: string) => shareText(name, contents, 'json');
