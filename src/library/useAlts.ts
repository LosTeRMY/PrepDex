// Hook : alts détectés (lib/pairings.ts, alts.ts) et regroupements complétés par les liens automatiques.
// Réglage « Link alts automatically » coupé : rien n'est lié tout seul, tout devient suggestion.

import { useEffect, useMemo, useState } from "react";
import type { Pairing } from "../lib/pairings";
import type { Match, PlayerGroup } from "../lib/types";
import { useSettings, useStorageState } from "../shared/storage";
import { detectAlts, withAutoLinks, type AltResult } from "./alts";
import {
  PAIRINGS_KEY,
  publishAutoGroups,
  REFUSED_KEY,
  unpackPairings,
  type PairingMemory,
} from "./pairingStore";

// Pairings livrés avec l'extension (threads de 2022 à décembre 2026, tous tiers), lus une fois par ouverture.
// Absents ou illisibles : seuls les threads lus par l'utilisateur servent.
const shipped: Promise<Pairing[]> = fetch(
  chrome.runtime.getURL("alt-pairings.json"),
)
  .then((r) => (r.ok ? r.json() : {}))
  .then((memory: PairingMemory) => unpackPairings(memory))
  .catch(() => []);

const NO_PAIRINGS: PairingMemory = {};
const NO_REFUSAL: string[] = [];

export function useAlts(
  matches: Match[],
  groups: PlayerGroup[],
): { alts: AltResult; groups: PlayerGroup[] } {
  const [memory, memoryLoaded] = useStorageState(PAIRINGS_KEY, NO_PAIRINGS);
  const [base, setBase] = useState<Pairing[] | null>(null);
  useEffect(() => {
    shipped.then(setBase);
  }, []);
  const [refused, refusedLoaded] = useStorageState(REFUSED_KEY, NO_REFUSAL);
  const { autoLinkAlts, loaded: settingsLoaded } = useSettings();
  // Avant la lecture des pairings, des refus et du réglage, rien n'est lié
  const ready =
    !!base &&
    memoryLoaded && refusedLoaded && settingsLoaded && matches.length > 0;

  // Un thread relu par l'utilisateur complète la version livrée (les doublons ne comptent pas deux fois)
  const pairings = useMemo(
    () => [...(base ?? []), ...unpackPairings(memory)],
    [base, memory],
  );
  const alts = useMemo<AltResult>(() => {
    if (!ready) return { toLink: [], toSuggest: [], conflicts: [] };
    const r = detectAlts(pairings, matches, groups, new Set(refused));
    return autoLinkAlts
      ? r
      : { ...r, toLink: [], toSuggest: [...r.toLink, ...r.toSuggest] };
  }, [ready, pairings, matches, groups, refused, autoLinkAlts]);
  const all = useMemo(
    () => withAutoLinks(groups, alts.toLink, matches),
    [groups, alts, matches],
  );
  useEffect(() => {
    if (ready) void publishAutoGroups(all);
  }, [ready, all]);
  return { alts, groups: all };
}
