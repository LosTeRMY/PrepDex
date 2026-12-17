// Joueurs favoris (étoile) et suivis (cloche) : listes de comptes (pseudos normalisés) dans chrome.storage.local.
// Par comptes plutôt que par joueur : un regroupement est favori / suivi si l'un de ses comptes l'est.
// Sans React : utilisé aussi par le service worker.

import type { PlayerGroup } from "../lib/types";

export const FAVORITES_KEY = "favorites";
export const FOLLOWED_KEY = "followed"; // matchs notifiés dans tous les tiers

export const hasAny = (list: string[], accounts: string[]) =>
  accounts.some((a) => list.includes(a));

export async function getList(key: string): Promise<string[]> {
  return ((await chrome.storage.local.get(key))[key] as string[]) ?? [];
}

// Ajoute (on) ou retire tous les comptes du joueur de la liste.
export async function setInList(key: string, accounts: string[], on: boolean) {
  const set = new Set(await getList(key));
  for (const a of accounts) on ? set.add(a) : set.delete(a);
  await chrome.storage.local.set({ [key]: [...set] });
}

// Joueurs à liens automatiques, publiés par la bibliothèque (library/pairingStore.ts).
export const autoGroups = async (): Promise<PlayerGroup[]> =>
  ((await chrome.storage.local.get("autoGroups")).autoGroups as
    PlayerGroup[] | undefined) ?? [];

// Page à ouvrir dans la bibliothèque, demandée par le popup (« Manage ») : { page, at }
export const GOTO_KEY = "libraryGoto";
export type LibraryGoto = { page: "settings"; at: number };
