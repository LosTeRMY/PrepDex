// Tournois en cours (écran What's new) : tournois des tiers suivis (popup) dont un topic a eu de l'activité
// sur Smogon ces 14 derniers jours. Lus seulement au clic sur « Update » (même recherche que
// From tournaments, sur l'année en cours) ; le résultat est gardé dans chrome.storage.local jusqu'à la
// vérification suivante.

import { TIERS } from "../lib/smogon-forums";
import { scanTournaments, type ListMemo } from "./tournaments";

export const ONGOING_KEY = "ongoing";
// Dernière mise à jour automatique tentée (réussie ou non) : au plus une par 24 h
export const ONGOING_AUTO_KEY = "ongoingAutoAt";
export const AUTO_EVERY = 24 * 60 * 60 * 1000;
const ACTIVE = 14 * 24 * 3600 * 1000; // activité récente : moins de 14 jours

export interface OngoingTournament {
  key: string;
  name: string; // nom du tournoi = nom d'événement à l'ajout
  tier: string;
  lastPostAt: number; // dernier message de ses topics
  round: string; // « Week 4 », d'après le titre du topic le plus récent ("" si introuvable)
  url?: string; // topic le plus récent (absent des vérifications faites avant son ajout)
  ids: string[]; // replays du tier
}
export interface OngoingCheck {
  checkedAt: number;
  tiers: string[]; // tiers vérifiés
  items: OngoingTournament[]; // du plus récemment actif au moins récent
}

// Tiers suivis que la recherche sait lire (OU de chaque génération)
export const checkableTiers = (tiers: string[]) =>
  tiers.filter((t) => TIERS.some((x) => x.tier === t));

// Étape du tournoi d'après un titre de topic : « SPL XVI - Week 4 » -> « Week 4 »
const ROUND =
  /\b((?:round|week|day)\s*\d+|(?:grand |losers |winners )?finals?|semi-?finals?|semis|quarter-?finals?|quarters|playoffs?|top \d+)\b/i;
export const roundOf = (title: string) => title.match(ROUND)?.[1] ?? "";

export async function checkOngoing(
  tiers: string[],
  onProgress: (text: string) => void,
): Promise<OngoingCheck> {
  const now = Date.now();
  // Un tournoi commencé fin d'année peut encore tourner en janvier : l'année de début peut être la précédente
  const from = new Date(now - 90 * 24 * 3600 * 1000).getFullYear();
  const to = new Date(now).getFullYear();
  const items: OngoingTournament[] = [];
  const lists: ListMemo = new Map(); // chaque source lue une seule fois pour tous les tiers
  for (const tier of checkableTiers(tiers)) {
    const r = await scanTournaments(
      { tier, from, to },
      (text) => onProgress(`${tier} · ${text}`),
      lists,
    );
    for (const g of r.groups) {
      const threads = g.threads.map((t) => t.thread);
      if (!threads.length) continue;
      const last = threads.reduce((a, b) =>
        b.lastPostAt > a.lastPostAt ? b : a,
      );
      if (now - last.lastPostAt > ACTIVE) continue;
      const latest = threads.reduce((a, b) =>
        b.startedAt > a.startedAt ? b : a,
      );
      items.push({
        key: `${tier}|${g.key}`,
        name: g.name,
        tier,
        lastPostAt: last.lastPostAt,
        round: roundOf(latest.title),
        url: latest.url,
        ids: g.ids,
      });
    }
  }
  items.sort((a, b) => b.lastPostAt - a.lastPostAt);
  const check = { checkedAt: now, tiers: checkableTiers(tiers), items };
  await chrome.storage.local.set({ [ONGOING_KEY]: check });
  return check;
}
