export type LoadResult<T> = { key: string; request: number; value?: T; error?: string };

export function loadView<T>(result: LoadResult<T> | undefined, key: string | null, request: number, retainOnRefresh: boolean) {
  const current = result?.key === key ? result : undefined;
  const pending = key !== null && current?.request !== request;
  const retained = retainOnRefresh && current?.value !== undefined;
  return {
    data: !pending || retained ? current?.value : undefined,
    error: pending ? undefined : current?.error,
    loading: pending && !retained,
    refreshing: pending && retained,
  };
}
