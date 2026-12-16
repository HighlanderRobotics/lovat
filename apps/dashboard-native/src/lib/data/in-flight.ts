type Pending<T> = {
  controller: AbortController;
  result: Promise<T>;
  readers: number;
};

function cancelled() {
  return Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
}

/** Share live reads without retaining completed results or tying cancellation to one caller. */
export function createInFlight<T>(fetch: (key: string, signal: AbortSignal) => Promise<T>) {
  const pending = new Map<string, Pending<T>>();

  function read(key: string, signal: AbortSignal): Promise<T> {
    if (signal.aborted) return Promise.reject(cancelled());
    let active = pending.get(key);
    if (!active) {
      const controller = new AbortController();
      const entry: Pending<T> = {
        controller,
        readers: 0,
        result: Promise.resolve().then(() => {
          if (controller.signal.aborted) throw cancelled();
          return fetch(key, controller.signal);
        }).finally(() => {
          if (pending.get(key) === entry) pending.delete(key);
        }),
      };
      pending.set(key, entry);
      active = entry;
    }
    const entry = active;
    entry.readers++;
    return new Promise<T>((resolve, reject) => {
      let subscribed = true;
      const detach = () => {
        if (!subscribed) return false;
        subscribed = false;
        signal.removeEventListener('abort', onAbort);
        entry.controller.signal.removeEventListener('abort', onAbort);
        entry.readers--;
        return true;
      };
      const onAbort = () => {
        if (!detach()) return;
        reject(cancelled());
        if (entry.readers === 0 && pending.get(key) === entry) {
          pending.delete(key);
          entry.controller.abort();
        }
      };
      signal.addEventListener('abort', onAbort, { once: true });
      entry.controller.signal.addEventListener('abort', onAbort, { once: true });
      void entry.result.then(value => { if (detach()) resolve(value); }, error => { if (detach()) reject(error); });
    });
  }

  function clear() {
    const old = [...pending.values()];
    pending.clear();
    for (const entry of old) entry.controller.abort();
  }
  return { read, clear };
}
