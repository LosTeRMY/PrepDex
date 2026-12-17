// Détection des alts : croise les pairings des threads (pseudos Smogon, lib/pairings.ts) avec les
// pseudos Showdown des replays. Thread « Emeral vs Janik », replay « inc shutdown vs Janik »
// -> inc shutdown = Emeral, prouvé par 1 adversaire.
// Les liens automatiques ne sont jamais écrits dans la base : recalculés à chaque chargement et ajoutés
// en mémoire aux regroupements de l'utilisateur (withAutoLinks), donc toujours réversibles.

import type { Pairing } from "../lib/pairings";
import { roomidOfReplay, toID } from "../lib/protocol";
import type { Match, PlayerGroup } from "../lib/types";

export interface AltProof {
  opponent: string; // pseudo normalisé (ou nom normalisé du regroupement)
  opponentName: string; // à afficher
  roomid: string; // match qui le montre
  fromAuthor: boolean;
}

export interface AltFinding {
  account: string; // l'alt, pseudo normalisé
  player: string; // le joueur, normalisé
  playerName: string; // nom du regroupement, sinon tel qu'écrit dans le thread
  proofs: AltProof[]; // une par adversaire différent (un Bo3 = une seule preuve)
}

export interface AltResult {
  toLink: AltFinding[]; // au moins AUTO_OPPONENTS adversaires
  toSuggest: AltFinding[];
  conflicts: string[]; // comptes qui désignent deux joueurs : rien n'est proposé
}

export const AUTO_OPPONENTS = 2;

// Refus « Not the same player » : clé d'un couple compte / joueur.
export const refusalKey = (account: string, player: string) =>
  `${toID(account)}>${toID(player)}`;

// Le suffixe « -…pw » des replays privés n'est pas toujours dans le lien posté.
const matchKey = (roomid: string) => roomid.replace(/-[a-z0-9]+pw$/, "");

// Les preuves tirées de l'auteur du message comptent autant : aussi justes que les autres à 2 adversaires
// (contrôle de décembre 2026 sur 2 767 threads).
const isProven = (f: AltFinding) => f.proofs.length >= AUTO_OPPONENTS;

// Plusieurs joueurs possibles, ou compte inscrit aussi sous son propre nom (own = nombre d'adversaires) :
// celui qui l'emporte largement (3 adversaires au moins, et 3 fois plus que tout le reste réuni, qui vient
// d'une faute de frappe ou d'une inscription sous l'alt), sinon aucun.
function winner(
  players: Map<string, AltFinding>,
  own: number,
): AltFinding | null {
  const [top, ...rest] = [...players.values()].sort(
    (f, g) => g.proofs.length - f.proofs.length,
  );
  const others = rest.reduce((n, f) => n + f.proofs.length, own);
  return !others || (top.proofs.length >= 3 && top.proofs.length >= 3 * others)
    ? top
    : null;
}

// Une seule lettre ajoutée, retirée ou changée (« emeral » / « emerald »). Noms courts exclus : trop proches
// les uns des autres pour y voir une faute.
export function oneLetterApart(a: string, b: string): boolean {
  if (a === b || Math.min(a.length, b.length) < 5) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (s: string, skip: boolean) => s.slice(skip ? i + 1 : i);
  return rest(a, a.length >= b.length) === rest(b, b.length >= a.length);
}

// Clé d'un joueur dans les résultats : son nom normalisé (celui du regroupement s'il en a un).
export const playerKey = (p: { id: string; name: string }) =>
  toID(p.name) || p.id;

export function detectAlts(
  pairings: Pairing[],
  matches: Match[],
  groups: PlayerGroup[],
  refused: ReadonlySet<string> = new Set(),
): AltResult {
  // Comptes déjà liés : lus comme leur joueur, et jamais proposés à un autre
  const main = new Map<string, string>();
  const names = new Map<string, string>();
  for (const g of groups) {
    const player = playerKey(g);
    names.set(player, g.name);
    for (const a of g.accounts) main.set(a, player);
  }
  const playerOf = (id: string) => main.get(id) ?? id;
  const refusals = new Set(
    [...refused].map((key) => {
      const [account, player] = key.split(">");
      return refusalKey(account, playerOf(player));
    }),
  );

  // Threads où chaque joueur est nommé : un nom vu dans un seul thread, à une lettre d'un autre joueur
  // possible pour le même compte, est une faute de frappe (« Emerald » pour Emeral)
  const threads = new Map<string, Set<string>>();
  for (const p of pairings)
    if (p.thread)
      for (const name of [p.a, p.b]) {
        const player = playerOf(toID(name));
        const ids = threads.get(player);
        if (ids) ids.add(p.thread);
        else threads.set(player, new Set([p.thread]));
      }
  const isTypo = (name: string, player: string) =>
    oneLetterApart(name, player) &&
    threads.get(name)?.size === 1 &&
    (threads.get(player)?.size ?? 0) > 1;

  const refusedFor = new Map<string, string[]>();
  for (const key of refusals) {
    const [account, player] = key.split(">");
    refusedFor.set(account, [...(refusedFor.get(account) ?? []), player]);
  }

  const byKey = new Map(matches.map((m) => [matchKey(m.roomid), m]));
  const played = new Set<string>(); // qui a joué contre qui : deux joueurs différents
  for (const m of matches) {
    const [x, y] = [playerOf(toID(m.p1)), playerOf(toID(m.p2))];
    played.add(`${x}>${y}`).add(`${y}>${x}`);
  }

  interface Tie {
    a: string; // thread
    b: string;
    x: string; // replay
    y: string;
    roomid: string;
    fromAuthor: boolean;
  }
  const ties: Tie[] = [];
  // Pseudos inscrits tels quels dans un pairing, avec leurs adversaires : a priori pas des alts
  const ownName = new Map<string, Set<string>>();
  const seen = new Set<string>();
  for (const p of pairings) {
    const m = byKey.get(matchKey(roomidOfReplay(p.replayId)));
    if (!m) continue; // replay absent de la bibliothèque (le cas le plus courant)
    const [a, b, x, y] = [p.a, p.b, m.p1, m.p2].map(toID);
    if (!x || !y) continue;
    for (const [id, name] of [
      [a, p.a],
      [b, p.b],
    ]) {
      const player = playerOf(id);
      if (!names.has(player)) names.set(player, name);
    }
    if (!p.fromAuthor)
      for (const id of [x, y])
        if (id === a || id === b)
          ownName.set(id, (ownName.get(id) ?? new Set()).add(id === a ? b : a));
    const key = [m.roomid, a, b].join(">");
    if (seen.has(key)) continue; // même replay dans deux threads
    seen.add(key);
    ties.push({
      a: playerOf(a),
      b: playerOf(b),
      x: playerOf(x),
      y: playerOf(y),
      roomid: m.roomid,
      fromAuthor: !!p.fromAuthor,
    });
  }

  const found = new Map<string, Map<string, AltFinding>>(); // compte -> joueur -> preuves
  const add = (account: string, player: string, opponent: string, t: Tie) => {
    if (account === player || main.has(account)) return;
    if (played.has(`${account}>${player}`)) return;
    if (refusals.has(refusalKey(account, player))) return;
    // Joueur refusé : sa faute de frappe l'est aussi
    for (const r of refusedFor.get(account) ?? [])
      if (isTypo(player, r)) return;
    const players = found.get(account) ?? new Map<string, AltFinding>();
    found.set(account, players);
    const f = players.get(player) ?? {
      account,
      player,
      playerName: names.get(player) ?? player,
      proofs: [],
    };
    players.set(player, f);
    const proof = {
      opponent,
      opponentName: names.get(opponent) ?? opponent,
      roomid: t.roomid,
      fromAuthor: t.fromAuthor,
    };
    const known = f.proofs.findIndex((p) => p.opponent === opponent);
    if (known < 0) f.proofs.push(proof);
    else if (f.proofs[known].fromAuthor) f.proofs[known] = proof;
  };

  // Les preuves d'une faute de frappe comptent pour le vrai nom
  const mergeTypos = (players: Map<string, AltFinding>) => {
    const merged = new Map(players);
    for (const [name, f] of players) {
      const real = [...merged.values()].find((g) => isTypo(name, g.player));
      if (!real) continue;
      const more = f.proofs.filter(
        (p) => !real.proofs.some((q) => q.opponent === p.opponent),
      );
      merged.set(real.player, { ...real, proofs: [...real.proofs, ...more] });
      merged.delete(name);
    }
    return merged;
  };

  const best = (account: string) => {
    const players = found.get(account);
    return (
      players && winner(mergeTypos(players), ownName.get(account)?.size ?? 0)
    );
  };

  // Un des deux pseudos correspond au thread : l'autre est l'alt de l'autre joueur.
  // Aucun ne correspond (alt contre alt) : repris plus bas.
  let unknown: Tie[] = [];
  for (const t of ties) {
    const { a, b, x, y } = t;
    if ((a === x && b === y) || (a === y && b === x)) continue;
    if (a === x) add(y, b, a, t);
    else if (a === y) add(x, b, a, t);
    else if (b === x) add(y, a, b, t);
    else if (b === y) add(x, a, b, t);
    else unknown.push(t);
  }

  // Alt contre alt : un alt bien prouvé permet de reconnaître son adversaire, qui peut à son tour
  // en faire reconnaître d'autres. Jamais depuis un alt à une seule preuve : l'erreur se propagerait.
  for (let before = -1; before !== unknown.length;) {
    before = unknown.length;
    const proven = new Map<string, string>();
    for (const account of found.keys()) {
      const f = best(account);
      if (f && isProven(f)) proven.set(account, f.player);
    }
    unknown = unknown.filter((t) => {
      const { a, b, x, y } = t;
      const [px, py] = [proven.get(x), proven.get(y)];
      if (px === a || py === b) {
        add(x, a, b, t);
        add(y, b, a, t);
      } else if (px === b || py === a) {
        add(x, b, a, t);
        add(y, a, b, t);
      } else return true;
      return false;
    });
  }

  const isAlt = (id: string) => {
    const f = best(id);
    return !!f && isProven(f);
  };
  const result: AltResult = { toLink: [], toSuggest: [], conflicts: [] };
  for (const account of found.keys()) {
    const f = best(account);
    if (!f && ownName.has(account)) continue; // un joueur à part entière
    // Deux joueurs possibles, ou un « joueur » qui est lui-même l'alt d'un autre : rien n'est proposé
    if (!f || isAlt(f.player)) result.conflicts.push(account);
    else (isProven(f) ? result.toLink : result.toSuggest).push(f);
  }
  const bySize = (f: AltFinding, g: AltFinding) =>
    g.proofs.length - f.proofs.length || f.account.localeCompare(g.account);
  result.toLink.sort(bySize);
  result.toSuggest.sort(bySize);
  return result;
}

// Regroupements de l'utilisateur complétés en mémoire par les liens automatiques. Un joueur sans
// regroupement en reçoit un, sous son nom Smogon, avec son propre compte s'il est dans la bibliothèque.
export function withAutoLinks(
  groups: PlayerGroup[],
  toLink: AltFinding[],
  matches: Match[],
): PlayerGroup[] {
  if (!toLink.length) return groups;
  const known = new Set(matches.flatMap((m) => [toID(m.p1), toID(m.p2)]));
  const alts = new Map<string, AltFinding[]>();
  for (const f of toLink)
    alts.set(f.player, [...(alts.get(f.player) ?? []), f]);
  const out = groups.map((g) => {
    const found = alts.get(playerKey(g));
    if (!found) return g;
    alts.delete(playerKey(g));
    const auto = found.map((f) => f.account);
    return { ...g, accounts: [...g.accounts, ...auto], auto };
  });
  for (const [player, found] of alts) {
    const auto = found.map((f) => f.account);
    const accounts = known.has(player) ? [player, ...auto] : auto;
    out.push({
      id: accounts[0],
      name: found[0].playerName,
      accounts,
      auto,
      virtual: true,
    });
  }
  return out;
}
