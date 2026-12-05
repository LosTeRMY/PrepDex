// Hook : charge tous les matchs et les regroupements de comptes depuis IndexedDB et les recharge quand le service worker
// signale un changement (clé dbRev dans chrome.storage).

import { useCallback, useEffect, useMemo, useState } from "react";
import { allGroups, allMatches } from "../lib/db";
import type { Match, PlayerGroup } from "../lib/types";
import { splitTrash } from "./data";

export function useMatches() {
  const [all, setAll] = useState<Match[]>([]);
  const [groups, setGroups] = useState<PlayerGroup[]>([]);

  const reload = useCallback(async () => {
    const [m, g] = await Promise.all([allMatches(), allGroups()]);
    setAll(m);
    setGroups(g);
  }, []);

  useEffect(() => {
    reload();
    // Plusieurs matchs peuvent changer d'un coup : on regroupe les rechargements (300 ms).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area !== "local" || !changes.dbRev) return;
      clearTimeout(timer);
      timer = setTimeout(reload, 300);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      clearTimeout(timer);
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, [reload]);

  const { matches, trash } = useMemo(() => splitTrash(all), [all]);
  return { matches, trash, groups, reload };
}
