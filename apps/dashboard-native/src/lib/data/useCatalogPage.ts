import { useEffect, useState } from 'react';

const searchDelay = 150;

export function useCatalogPage() {
  const [query, setQuery] = useState('');
  const [{ filter, offset }, setPage] = useState({ filter: '', offset: 0 });
  const normalized = query.trim();
  const filtering = normalized !== filter;

  useEffect(() => {
    if (!filtering) return;
    const timer = setTimeout(() => setPage({ filter: normalized, offset: 0 }), searchDelay);
    return () => clearTimeout(timer);
  }, [normalized, filtering]);

  function setOffset(next: number) {
    if (!filtering) setPage(page => page.offset === next ? page : { ...page, offset: next });
  }

  return { query, setQuery, filter, offset, setOffset, filtering, key: JSON.stringify([filter, offset]) };
}
