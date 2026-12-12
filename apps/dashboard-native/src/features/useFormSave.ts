import { useLayoutEffect, useRef, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { request, saveWorkspaceResource, type Profile, type Resource } from '../lib/api';
import { apiOrigin } from '../lib/api-origin';
import { useLoad } from '../lib/load';
import { useDashboard } from '../lib/navigation';
import type { Form } from './form-model';
import { FormSaveJournal, formSaveKey, type FormScope } from './form-save-journal';

const journal = new FormSaveJournal<Resource<Form>>(AsyncStorage, randomUUID);

export function useFormSave(form: string | null, current: boolean) {
  const { profile } = useDashboard();
  const team = profile.team?.team.number;
  const admin = profile.role === 'SCOUTING_LEAD' && team != null;
  const scope: FormScope | undefined = team != null ? { origin: apiOrigin, account: profile.id, team, form } : undefined;
  const key = scope && formSaveKey(scope);
  const allowed = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    allowed.current = current && admin ? key : undefined;
    return () => { allowed.current = undefined; };
  }, [current, admin, key]);
  const pending = useLoad(current && admin ? key ?? null : null, () => journal.read(scope!));
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const canWrite = () => !!key && allowed.current === key;

  async function action<T>(run: (value: FormScope) => Promise<T>) {
    if (!scope || !canWrite() || active.current) throw new Error('This form is unavailable for editing.');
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
    pending, busy, admin, creating: form === null, isActive: canWrite,
    locked: busy || (admin && (pending.loading || !!pending.error || !!pending.data)),
    save: (draft?: { revision: string; value: Form }) => action(value => journal.save(value, draft, canWrite, async command => {
      const actor = await request<Profile | null>('/v1/manager/profile');
      if (!canWrite() || actor?.id !== value.account || actor.role !== 'SCOUTING_LEAD' || actor.team?.team.number !== value.team) {
        throw new Error('Your account or access changed. No edit was sent.');
      }
      return saveWorkspaceResource('forms', command.value, command.revision, command.key);
    })),
    discard: () => action(value => journal.discard(value)),
  };
}
