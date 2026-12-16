const decimal = { maximumFractionDigits: 1 } as const;

/** Competition and strategy summaries use one decimal at most; missing is not zero. */
export function formatStatistic(value?: number | null) {
  return value == null ? '—' : value.toLocaleString(undefined, decimal);
}
