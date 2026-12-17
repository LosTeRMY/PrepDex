// Mémoire de la détection des alts, dans chrome.storage.local (la base IndexedDB n'est pas touchée) :
// - smogonPairings : pairings de chaque thread lu, sous une forme courte ;
// - refusedAlts : couples compte / joueur refusés (« Not the same player », ou × sur un compte lié) ;
// - autoGroups : joueurs qui ont des liens automatiques, pour le service worker et le popup (cloche).

import type { Pairing } from "../lib/pairings";
import type { PlayerGroup } from "../lib/types";
import { refusalKey } from "./alts";

export const PAIRINGS_KEY = "smogonPairings";
export const REFUSED_KEY = "refusedAlts";

// [pseudo, pseudo, replays, 1 si déduit de l'auteur du message]
export type PairingRow = [string, string, string[], 1?];
export type PairingMemory = Record<string, PairingRow[]>; // numéro du thread -> pairings

export function packPairings(pairings: Pairing[]): PairingRow[] {
  const rows = new Map<string, PairingRow>();
  for (const p of pairings) {
    const key = `${p.a}\n${p.b}\n${!!p.fromAuthor}`;
    const row = rows.get(key);
    if (row) row[2].push(p.replayId);
    else
      rows.set(
        key,
        p.fromAuthor ? [p.a, p.b, [p.replayId], 1] : [p.a, p.b, [p.replayId]],
      );
  }
  return [...rows.values()];
}

export const unpackPairings = (memory: PairingMemory): Pairing[] =>
  Object.entries(memory).flatMap(([thread, rows]) =>
    rows.flatMap(([a, b, ids, fromAuthor]) =>
      ids.map((replayId) => ({
        replayId,
        a,
        b,
        thread,
        ...(fromAuthor && { fromAuthor: true }),
      })),
    ),
  );

// Numéro d'un thread depuis son adresse (« …/threads/<nom>.3792004/ »)
export const threadIdOf = (url: string) =>
  /(?:^|[./])(\d+)\/?$/.exec(url)?.[1] ?? "";

// Enregistre les pairings de threads qui viennent d'être lus (remplacent ceux de la lecture précédente).
export async function savePairings(
  read: Map<string, Pairing[]>,
): Promise<void> {
  if (!read.size) return;
  const got = await chrome.storage.local.get(PAIRINGS_KEY);
  const memory = (got[PAIRINGS_KEY] as PairingMemory | undefined) ?? {};
  for (const [url, pairings] of read) {
    const id = threadIdOf(url);
    if (id && pairings.length) memory[id] = packPairings(pairings);
  }
  await chrome.storage.local.set({ [PAIRINGS_KEY]: memory });
}

export async function refuseAlt(
  account: string,
  players: string[],
): Promise<void> {
  const got = await chrome.storage.local.get(REFUSED_KEY);
  const refused = new Set((got[REFUSED_KEY] as string[] | undefined) ?? []);
  for (const p of players) refused.add(refusalKey(account, p));
  await chrome.storage.local.set({ [REFUSED_KEY]: [...refused] });
}

// Publie les joueurs à liens automatiques, seulement s'ils ont changé.
export async function publishAutoGroups(groups: PlayerGroup[]): Promise<void> {
  const { autoGroups } = await chrome.storage.local.get("autoGroups");
  const next = groups.filter((g) => g.auto);
  if (JSON.stringify(autoGroups ?? []) !== JSON.stringify(next))
    await chrome.storage.local.set({ autoGroups: next });
}
