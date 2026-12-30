const pending = new Map<string, Promise<void>>();

export const queueReportRequest = (
  uuid: string,
  action: () => Promise<void>,
) => {
  const previous = pending.get(uuid) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(action);
  pending.set(uuid, next);

  void next
    .finally(() => {
      if (pending.get(uuid) === next) {
        pending.delete(uuid);
      }
    })
    .catch(() => undefined);

  return next;
};
