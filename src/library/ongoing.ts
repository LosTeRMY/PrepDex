// Tournois en cours (écran What's new) : tournois des tiers suivis (popup) dont un topic a eu de l'activité
// sur Smogon ces 14 derniers jours. Lus seulement au clic sur « Update » (même recherche que
// From tournaments, sur l'année en cours) ; le résultat est gardé dans chrome.storage.local jusqu'à la
// vérification suivante.

import { TIERS } from "../lib/smogon-forums";
import { allMatches, libraryChanged, saveMatch } from "../lib/db";
import { roomidOfReplay } from "../lib/protocol";
import type { Match } from "../lib/types";
import { resolveEvent } from "./actions";
import { ACTIVE, scanTournaments, type ListMemo } from "./tournaments";

export const ONGOING_KEY = "ongoing";
// Dernière mise à jour automatique tentée (réussie ou non) : au plus une par 24 h
export const ONGOING_AUTO_KEY = "ongoingAutoAt";
export const AUTO_EVERY = 24 * 60 * 60 * 1000;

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

// Événement des matchs déjà dans la bibliothèque mais sans événement (enregistrés par la surveillance de
// smogtours) : celui du tournoi où leur replay est posté. Jamais un événement existant remplacé ; rien si
// le replay est dans deux tournois. Nom : celui que portent déjà la plupart des matchs de ce tournoi, sinon le sien.
export function missingEvents(
  items: Pick<OngoingTournament, "name" | "ids">[],
  matches: Match[],
): { roomid: string; event: string }[] {
  const byRoom = new Map(matches.map((m) => [m.roomid, m]));
  const names = new Map<string, Set<string>>(); // match sans événement -> tournois possibles
  for (const t of items) {
    const list = [...new Set(t.ids.map(roomidOfReplay))]
      .map((roomid) => byRoom.get(roomid))
      .filter((m) => !!m && !m.deletedAt) as Match[];
    const used = new Map<string, number>();
    for (const { event } of list)
      if (event) used.set(event, (used.get(event) ?? 0) + 1);
    const [top, n] = [...used].sort((a, b) => b[1] - a[1])[0] ?? [];
    const total = [...used.values()].reduce((a, b) => a + b, 0);
    const name = top && n! > total / 2 ? top : t.name;
    for (const m of list)
      if (!m.event)
        names.set(m.roomid, (names.get(m.roomid) ?? new Set()).add(name));
  }
  return [...names]
    .filter(([, set]) => set.size === 1)
    .map(([roomid, [event]]) => ({ roomid, event }));
}

async function fillEvents(items: OngoingTournament[]): Promise<void> {
  const todo = missingEvents(items, await allMatches());
  const spelled = new Map<string, string | null>(); // orthographe déjà utilisée, s'il y en a une
  for (const { roomid, event } of todo) {
    if (!spelled.has(event)) spelled.set(event, await resolveEvent(event));
    await saveMatch(roomid, { event: spelled.get(event) });
  }
  if (todo.length) await libraryChanged();
}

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
  await fillEvents(items);
  return check;
}
