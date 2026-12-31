import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useUrlPrefix } from "../lovatAPI/lovatAPI";
import {
  useScouterStore,
  useTeamStore,
  useTournamentStore,
} from "../storage/userStores";
import type { Catalog } from "./model";
import { loadCatalog, scope } from "./storage";

/** Scope the visible switcher to the active scout, team, server and event.
 * Late catalog requests cannot show another account's forms.
 */
export function useFormCatalog(enabled: boolean) {
  const owner = useTeamStore((state) => state.number);
  const code = useTeamStore((state) => state.code);
  const scout = useScouterStore((state) => state.value?.uuid);
  const event = useTournamentStore((state) => state.value?.key);
  const origin = useUrlPrefix((state) => state.urlPrefix);
  const identity = JSON.stringify([owner, code, scout, event, origin]);
  const [result, setResult] = useState<{
    identity: string;
    catalog?: Catalog;
  }>();

  const request = useRef(0);
  const refresh = useCallback(() => {
    const active = scope();
    const sequence = ++request.current;
    if (enabled && active && event) {
      void loadCatalog(active, event)
        .then(({ catalog }) => {
          if (sequence === request.current) setResult({ identity, catalog });
        })
        .catch(() => {
          if (sequence === request.current) setResult({ identity });
        });
    }
  }, [identity, enabled, event]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      return () => {
        request.current++;
      };
    }, [refresh]),
  );
  return {
    forms: result?.identity === identity ? (result.catalog?.forms ?? []) : [],
    loading: enabled && result?.identity !== identity,
    refresh,
  };
}
