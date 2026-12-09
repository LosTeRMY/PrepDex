// Hooks React pour lire chrome.storage.local (popup et bibliothèque).

import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

export { saveSettings, type Settings, type Status } from "./settings";

// Hook React : lit une clé de chrome.storage.local et se met à jour dès qu'elle change.
// Renvoie aussi loaded : false tant que la première lecture n'est pas arrivée (on affiche alors fallback).
export function useStorageState<T>(key: string, fallback: T): [T, boolean] {
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(key).then((r) => {
      setValue((r[key] as T) ?? fallback);
      setLoaded(true);
    });
    const onChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === "local" && key in changes)
        setValue((changes[key].newValue as T) ?? fallback);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange); // nettoyage quand le composant disparaît
  }, [key]);

  return [value, loaded];
}

// Ex. const status = useStorage<Status>('status', {});
export function useStorage<T>(key: string, fallback: T): T {
  return useStorageState(key, fallback)[0];
}

// Réglages avec les valeurs par défaut appliquées. loaded : réglages lus (avant, ce sont les valeurs
// par défaut : les interrupteurs ne sont affichés qu'après, pour ne pas basculer sous les yeux).
export function useSettings(): Settings & { loaded: boolean } {
  const [stored, loaded] = useStorageState<Partial<Settings>>("settings", {});
  return { ...DEFAULT_SETTINGS, ...stored, loaded };
}
