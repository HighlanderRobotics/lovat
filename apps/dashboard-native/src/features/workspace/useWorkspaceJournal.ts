import * as accounts from '../../lib/api/accounts';
import { useLayoutEffect, useRef, useState } from 'react';
import { useLoad } from '../../lib/data/load';
import type { WorkspaceCommand, WorkspaceJournal } from './workspace-journal';

export function useWorkspaceJournal<S extends { account: string; team: number }, V, R>(
  scope: S | undefined, current: boolean, admin: boolean, keyFor: (scope: S) => string,
  journal: WorkspaceJournal<S, V, R>, send: (command: WorkspaceCommand<V>) => Promise<R>,
) {
  const key = scope && keyFor(scope);
  const allowed = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    allowed.current = current && admin ? key : undefined;
    return () => { allowed.current = undefined; };
  }, [current, admin, key]);
  const pending = useLoad(current && admin ? key ?? null : null, () => journal.read(scope!));
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const canWrite = () => !!key && allowed.current === key;

  async function action<T>(run: (value: S) => Promise<T>) {
    if (!scope || !canWrite() || active.current) throw new Error('This item is unavailable for editing.');
    active.current = true;
    setBusy(true);
    try { return await run(scope); }
    finally {
      active.current = false;
      setBusy(false);
      pending.reload();
    }
  }

  return {
    pending, busy, admin, isActive: canWrite,
    locked: busy || (admin && (pending.loading || !!pending.error || !!pending.data)),
    save: (draft?: { revision: string; value: V }) => action(value => journal.save(value, draft, canWrite, async command => {
      const actor = await accounts.getProfile();
      if (!canWrite() || actor?.id !== value.account || actor.role !== 'SCOUTING_LEAD' || actor.team?.team.number !== value.team) {
        throw new Error('Your account or access changed. No edit was sent.');
      }
      return send(command);
    })),
    discard: () => action(value => journal.discard(value)),
  };
}
