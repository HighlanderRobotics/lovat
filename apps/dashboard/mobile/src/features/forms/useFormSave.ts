import { randomUUID } from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveWorkspaceResource, type Resource } from '../../lib/api';
import { apiOrigin } from '../../lib/api-origin';
import { useDashboard } from '../../lib/navigation/navigation';
import type { Form } from './form-model';
import { FormSaveJournal, formSaveKey, type FormScope } from './form-save-journal';
import { useWorkspaceJournal } from '../workspace/useWorkspaceJournal';

const journal = new FormSaveJournal<Resource<Form>>(AsyncStorage, randomUUID);

export function useFormSave(form: string | null, current: boolean) {
  const { profile, invalidateForms } = useDashboard();
  const team = profile.team?.team.number;
  const scope: FormScope | undefined = team != null ? { origin: apiOrigin, account: profile.id, team, form } : undefined;
  return {
    ...useWorkspaceJournal(scope, current, profile.role === 'SCOUTING_LEAD' && !!scope, formSaveKey, journal,
      async command => {
        const saved = await saveWorkspaceResource('forms', command.value, command.revision, command.key);
        invalidateForms();
        return saved;
      }),
    creating: form === null,
  };
}
