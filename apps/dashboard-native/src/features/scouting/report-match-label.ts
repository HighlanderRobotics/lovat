/** Converts a report's canonical match key (optionally with station suffix)
 * into the compact title label without confusing the suffix with a match. */
export function reportMatchLabel(key: string): string | undefined {
  const match = /(?:^|_)(qm\d+|pm\d+|[a-z]{1,3}\d+m\d+|em\d+|ef\d+)(?:_\d+)?$/i.exec(key)?.[1];
  if (!match) return;
  const qualifier = /^qm(\d+)$/i.exec(match);
  return qualifier ? 'Q' + qualifier[1] : match.toUpperCase();
}
