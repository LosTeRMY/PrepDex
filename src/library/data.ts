// Logique de la bibliothèque, sans rien toucher au DOM : filtres, tris, stats, pagination.
// Ces fonctions seront réutilisées telles quelles par les composants React.

import { toID } from "../lib/protocol";
import type { Match, Player, PlayerGroup } from "../lib/types";

// Dates : « Dec 6, 2026 » et l'heure à part (affichée plus discrètement)
export const fmtDay = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
export const fmtTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

// Temps écoulé, en anglais : « just now », « 5 min ago », « 3 h ago », « 1 day ago », « 12 days ago »
export function timeAgo(t: number, now = Date.now()): string {
  const min = Math.floor((now - t) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 day ago" : `${d} days ago`;
}

// « 1 match », « 2 matches »
// Pourcentage entier (0 si total nul) ; taux de victoire = pct(w, w + l).
export const pct = (n: number, total: number) =>
  total ? Math.round((n / total) * 100) : 0;

export const matchCount = (n: number) => `${n} match${n === 1 ? "" : "es"}`;

export const PAGE_SIZE = 15; // matchs par page (All matches, vue joueur, corbeille)

export type PlayerSort = "az" | "count" | "recent";
export type MatchSort = "date" | "opp" | "tier";

// Sépare les matchs visibles de ceux en corbeille.
export function splitTrash(all: Match[]): { matches: Match[]; trash: Match[] } {
  return {
    matches: all.filter((m) => !m.deletedAt),
    trash: all.filter((m) => m.deletedAt),
  };
}

// ---------- joueurs ----------
// Un compte regroupé est compté chez son regroupement ; les autres comptes restent des joueurs seuls.
export function buildPlayers(
  matches: Match[],
  groups: PlayerGroup[],
): Player[] {
  const groupOf = new Map<string, PlayerGroup>();
  for (const g of groups) for (const a of g.accounts) groupOf.set(a, g);
  const map = new Map<string, Player>();
  const sorted = [...matches].sort(
    (a, b) => (a.startedAt || 0) - (b.startedAt || 0),
  );
  for (const m of sorted) {
    for (const name of [m.p1, m.p2]) {
      if (!name) continue;
      const account = toID(name);
      const g = groupOf.get(account);
      const id = g ? g.id : account;
      const p = map.get(id) || {
        id,
        name,
        accounts: g ? g.accounts : [account],
        grouped: !!g && !g.virtual,
        ...(g?.auto && { auto: g.auto }),
        count: 0,
        w: 0,
        l: 0,
        last: 0,
      };
      p.name = g ? g.name : name; // nom du regroupement, sinon dernier pseudo vu
      p.count++;
      p.last = Math.max(p.last, m.startedAt || 0);
      if (m.status === "saved" && m.winner) {
        if (p.accounts.includes(toID(m.winner))) p.w++;
        else p.l++;
      }
      map.set(id, p);
    }
  }
  return [...map.values()];
}

export function filterPlayers(
  players: Player[],
  query: string,
  sort: PlayerSort,
): Player[] {
  const q = toID(query);
  // Recherche sur le nom du joueur seulement (pas sur ses comptes liés).
  const list = players.filter((p) => !q || toID(p.name).includes(q));
  return list.sort((a, b) => {
    if (sort === "count") return b.count - a.count || a.id.localeCompare(b.id);
    if (sort === "recent") return b.last - a.last;
    return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  });
}

// Bilan d'un joueur : victoires, défaites, pourcentage.
export function recordOf(p: Player): {
  w: number;
  l: number;
  total: number;
  pct: number;
} {
  const total = p.w + p.l;
  return {
    w: p.w,
    l: p.l,
    total,
    pct: pct(p.w, total),
  };
}

// ---------- matchs ----------
export function tiersOf(matches: Match[]): string[] {
  return [
    ...new Set(matches.map((m) => m.format).filter((f): f is string => !!f)),
  ].sort();
}

// Événements des matchs, triés (pour le menu de tri et les suggestions).
export function eventsOf(matches: Match[]): string[] {
  return [
    ...new Set(matches.map((m) => m.event).filter((e): e is string => !!e)),
  ].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

// Adversaire du joueur (ses comptes : accounts) dans ce match.
export function opponentOf(m: Match, accounts: string[]): string {
  return accounts.includes(toID(m.p1)) ? m.p2 || "" : m.p1 || "";
}

// accounts : comptes du joueur sélectionné, null = tous les matchs ; tier et event : "" = tous.
export function filterMatches(
  source: Match[],
  accounts: string[] | null,
  tier: string,
  event = "",
): Match[] {
  return source.filter(
    (m) =>
      (!accounts || !!m.ids?.some((id) => accounts.includes(id))) &&
      (!tier || m.format === tier) &&
      (!event || m.event === event),
  );
}

// Avatar d'un joueur : celui de son match le plus récent qui en indique un.
// toRead : son match le plus récent s'il a été enregistré avant les avatars (à relire), sinon null.
export function avatarOf(
  matches: Match[],
  accounts: string[],
): { avatar: string | null; toRead: Match | null } {
  const mine = filterMatches(matches, accounts, "").sort(
    (a, b) => (b.startedAt || 0) - (a.startedAt || 0),
  );
  let avatar: string | null = null;
  for (const m of mine) {
    const a = accounts.includes(toID(m.p1)) ? m.avatars?.p1 : m.avatars?.p2;
    if (a) {
      avatar = a;
      break;
    }
  }
  const latest = mine[0];
  const toRead = latest?.status === "saved" && !latest.avatars ? latest : null;
  return { avatar, toRead };
}

export function sortMatches(
  list: Match[],
  sort: MatchSort,
  accounts: string[] | null,
): Match[] {
  return [...list].sort((a, b) => {
    if (sort === "opp" && accounts) {
      return opponentOf(a, accounts).localeCompare(
        opponentOf(b, accounts),
        "en",
        {
          sensitivity: "base",
        },
      );
    }
    if (sort === "tier") {
      return (
        (a.format || "").localeCompare(b.format || "") ||
        (b.startedAt || 0) - (a.startedAt || 0)
      );
    }
    return (b.startedAt || 0) - (a.startedAt || 0);
  });
}

export function isWinner(m: Match, name: string | null | undefined): boolean {
  return !!name && !!m.winner && toID(m.winner) === toID(name);
}

export function isLoser(m: Match, name: string | null | undefined): boolean {
  return !!name && !!m.winner && !isWinner(m, name);
}

// Résultat du match du point de vue du joueur (ses comptes : accounts).
export function resultFor(
  m: Match,
  accounts: string[],
): { text: string; cls: "" | "tie" | "win" | "loss" } {
  if (m.status !== "saved") return { text: "—", cls: "" };
  if (m.tie) return { text: "Draw", cls: "tie" };
  if (!m.winner) return { text: "?", cls: "" };
  const won = accounts.includes(toID(m.winner));
  return { text: won ? "W" : "L", cls: won ? "win" : "loss" };
}

// ---------- pagination ----------
export function paginate<T>(
  list: T[],
  page: number,
  size = PAGE_SIZE,
): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const p = Math.min(Math.max(page, 1), pages);
  return { rows: list.slice((p - 1) * size, p * size), page: p, pages };
}

// Numéros affichés dans ‹ 1 2 3 … 200 › ; null = « … ».
export function pagerItems(page: number, pages: number): (number | null)[] {
  const shown = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 2) [1, 2, 3].forEach((n) => shown.add(n));
  if (page >= pages - 1)
    [pages - 2, pages - 1, pages].forEach((n) => shown.add(n));
  const nums = [...shown]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);

  const items: (number | null)[] = [];
  let prev = 0;
  for (const n of nums) {
    if (n - prev > 1) items.push(null);
    items.push(n);
    prev = n;
  }
  return items;
}
