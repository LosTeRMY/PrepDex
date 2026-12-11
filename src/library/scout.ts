// Calculs du scouting d'un joueur, sans rien toucher au DOM : équipes, usage, leads, fiche Pokémon.
// Tout est vu du côté du joueur (ses comptes : accounts), à partir des équipes extraites (match.teams).

import { toID } from "../lib/protocol";
import type { SideTeam } from "../lib/team";
import type { Match } from "../lib/types";
import { pct, resultFor } from "./data";

export interface Count {
  name: string;
  count: number;
  pct: number; // en % du nombre de matchs où le Pokémon est présent (ou de matchs analysés pour les leads)
}

export interface Usage {
  species: string;
  count: number; // matchs où il apparaît
  pct: number; // % des matchs analysés
  w: number;
  l: number;
}

export interface PokemonDetail extends Usage {
  leads: number; // fois en lead (matchs gen 1-4)
  leadGames: number; // matchs gen 1-4 où il est présent (base du taux de lead)
  leadW: number; // bilan des matchs où il était en lead
  leadL: number;
  items: Count[];
  moves: Count[];
  abilities: Count[];
  teras: Count[];
  pairs: Count[]; // paires d'attaques révélées dans le même match (« Crunch + Pursuit »)
  teammates: Count[]; // Pokémon de la même équipe
}

export interface Scout {
  analysed: number; // matchs dont l'équipe du joueur est connue
  pending: number; // matchs sans équipe extraite (replay illisible)
  leadMatches: number; // matchs gen 1-4 analysés (base des % de leads)
  w: number;
  l: number;
  // Une ligne par match, du plus récent au plus ancien ; missing = membres non révélés (gen 1-4),
  // d'après la taille annoncée de l'équipe.
  teams: {
    roomid: string;
    species: string[];
    leads: string[];
    missing: number;
  }[];
  usage: Usage[]; // du plus joué au moins joué
  leads: Usage[]; // leads des matchs gen 1-4 seulement (vide sinon)
  details: Record<string, PokemonDetail>; // fiche de chaque Pokémon
}

// Génération d'un format : "gen4ou" -> 4 ; inconnue -> null.
export const genOf = (format?: string | null) =>
  Number(/^gen(\d+)/.exec(format ?? "")?.[1]) || null;

// Gen 4 : les formes de Rotom (Wash, Heat, Frost, Mow, Fan) comptent comme un seul Pokémon,
// « Rotom-Appliance », comme le fait la communauté DPP. Fait à la lecture : les matchs stockés
// gardent la vraie forme. Icône : celle de Rotom-Wash (lib/icons.ts).
const APPLIANCE = /^Rotom-(Wash|Heat|Frost|Mow|Fan)$/;
const appliance = (species: string) =>
  APPLIANCE.test(species) ? "Rotom-Appliance" : species;

// Équipe du joueur dans ce match (null si le joueur n'y est pas ou si l'équipe n'est pas extraite).
export function sideOf(m: Match, accounts: string[]): SideTeam | null {
  if (!m.teams) return null;
  const side = accounts.includes(toID(m.p1))
    ? m.teams.p1
    : accounts.includes(toID(m.p2))
      ? m.teams.p2
      : null;
  if (
    !side ||
    genOf(m.format) !== 4 ||
    !side.pokemon.some((p) => APPLIANCE.test(p.species))
  )
    return side;
  return {
    ...side,
    leads: side.leads.map(appliance),
    pokemon: side.pokemon.map((p) => ({ ...p, species: appliance(p.species) })),
  };
}

// Équipe du joueur en espèces, ses leads, et nombre de membres non révélés (gen 1-4) d’après la taille annoncée.
export function teamOf(
  m: Match,
  accounts: string[],
): { species: string[]; leads: string[]; missing: number } | null {
  const side = sideOf(m, accounts);
  if (!side) return null;
  return {
    species: side.pokemon.map((p) => p.species),
    leads: side.leads,
    missing: Math.max(0, (side.size ?? 0) - side.pokemon.length),
  };
}

// Onglet Teams : recherche dans les Pokémon du joueur, le nom de l’adversaire et l’événement (casse ignorée),
// et filtre par résultat ("" = tous).
export function searchTeams(
  list: Match[],
  accounts: string[],
  query: string,
  result: "" | "win" | "loss",
  nameOf: (name: string) => string = (name) => name, // nom principal (regroupement) : trouvé aussi
): Match[] {
  const q = query.trim().toLowerCase();
  if (!q && !result) return list;
  return list.filter((m) => {
    if (result && resultFor(m, accounts).cls !== result) return false;
    if (!q) return true;
    const opp = accounts.includes(toID(m.p1)) ? m.p2 : m.p1;
    const hay = [
      opp,
      opp && nameOf(opp),
      m.event,
      ...(teamOf(m, accounts)?.species ?? []),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

// Compteur de noms -> liste triée (le plus fréquent d'abord, puis par nom).
function counts(map: Map<string, number>, total: number): Count[] {
  return [...map]
    .map(([name, count]) => ({ name, count, pct: pct(count, total) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const bump = (map: Map<string, number>, key: string | undefined) => {
  if (key) map.set(key, (map.get(key) ?? 0) + 1);
};

export function scoutPlayer(list: Match[], accounts: string[]): Scout {
  const sorted = [...list].sort(
    (a, b) => (b.startedAt || 0) - (a.startedAt || 0),
  );
  const scout: Scout = {
    analysed: 0,
    pending: 0,
    leadMatches: 0,
    w: 0,
    l: 0,
    teams: [],
    usage: [],
    leads: [],
    details: {},
  };

  type Acc = Usage & {
    leads: number;
    leadGames: number;
    leadW: number;
    leadL: number;
    pairs: Map<string, number>;
    teammates: Map<string, number>;
    items: Map<string, number>;
    moves: Map<string, number>;
    abilities: Map<string, number>;
    teras: Map<string, number>;
  };
  const mons = new Map<string, Acc>();
  const leads = new Map<string, Usage>();
  let leadMatches = 0; // matchs gen 1-4 analysés

  for (const m of sorted) {
    const side = sideOf(m, accounts);
    if (!side) {
      if (m.status === "saved") scout.pending++;
      continue;
    }
    scout.analysed++;
    const r = resultFor(m, accounts).cls;
    if (r === "win") scout.w++;
    if (r === "loss") scout.l++;
    const team = teamOf(m, accounts)!;
    scout.teams.push({ roomid: m.roomid, ...team });

    for (const p of side.pokemon) {
      let a = mons.get(p.species);
      if (!a) {
        a = {
          species: p.species,
          count: 0,
          pct: 0,
          w: 0,
          l: 0,
          leads: 0,
          leadGames: 0,
          leadW: 0,
          leadL: 0,
          pairs: new Map(),
          teammates: new Map(),
          items: new Map(),
          moves: new Map(),
          abilities: new Map(),
          teras: new Map(),
        };
        mons.set(p.species, a);
      }
      a.count++;
      if (r === "win") a.w++;
      if (r === "loss") a.l++;
      bump(a.items, p.item);
      bump(a.abilities, p.ability);
      bump(a.teras, p.tera);
      for (const move of p.moves) bump(a.moves, move);
      // Paires : toutes les combinaisons de deux attaques révélées dans ce match, dans l'ordre alphabétique
      const moves = [...new Set(p.moves)].sort((x, y) => x.localeCompare(y));
      for (let i = 0; i < moves.length; i++)
        for (let j = i + 1; j < moves.length; j++)
          bump(a.pairs, `${moves[i]} + ${moves[j]}`);
      for (const q of side.pokemon)
        if (q.species !== p.species) bump(a.teammates, q.species);
    }

    // Leads : seulement en gen 1-4, où le lead n'est pas choisi après l'aperçu des équipes.
    const gen = genOf(m.format);
    if (gen && gen <= 4) {
      leadMatches++;
      for (const p of side.pokemon) mons.get(p.species)!.leadGames++;
      for (const species of side.leads) {
        const l = leads.get(species) ?? {
          species,
          count: 0,
          pct: 0,
          w: 0,
          l: 0,
        };
        l.count++;
        if (r === "win") l.w++;
        if (r === "loss") l.l++;
        leads.set(species, l);
        const a = mons.get(species);
        if (a) {
          a.leads++;
          if (r === "win") a.leadW++;
          if (r === "loss") a.leadL++;
        }
      }
    }
  }

  const byCount = (a: Usage, b: Usage) =>
    b.count - a.count || a.species.localeCompare(b.species);
  for (const a of mons.values()) {
    a.pct = pct(a.count, scout.analysed);
    scout.details[a.species] = {
      species: a.species,
      count: a.count,
      pct: a.pct,
      w: a.w,
      l: a.l,
      leads: a.leads,
      leadGames: a.leadGames,
      leadW: a.leadW,
      leadL: a.leadL,
      pairs: counts(a.pairs, a.count),
      teammates: counts(a.teammates, a.count),
      items: counts(a.items, a.count),
      moves: counts(a.moves, a.count),
      abilities: counts(a.abilities, a.count),
      teras: counts(a.teras, a.count),
    };
  }
  scout.usage = [...mons.values()]
    .map(({ species, count, pct, w, l }) => ({ species, count, pct, w, l }))
    .sort(byCount);
  scout.leadMatches = leadMatches;
  scout.leads = [...leads.values()]
    .map((l) => ({ ...l, pct: pct(l.count, leadMatches) }))
    .sort(byCount);
  return scout;
}
