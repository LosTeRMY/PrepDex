// Actions de la bibliothèque qui écrivent dans la base : corbeille, ajout de replays,
// événements, regroupement de comptes, export, import.

import {
  allGroups,
  allMatches,
  deleteGroup,
  getMatch,
  importMatches,
  libraryChanged,
  putGroup,
  saveMatch,
} from "../lib/db";
import {
  REPLAY_BASE,
  replayIdFromInput,
  replayIdOf,
  roomidOfReplay,
} from "../lib/protocol";
import { fetchReplay, ReplayGoneError } from "../lib/replay";
import { TEAMS_VERSION } from "../lib/team";
import type { Match, Player, PlayerGroup } from "../lib/types";
import { playerKey, type AltFinding } from "./alts";
import { eventsOf } from "./data";
import { addExpired, expiredReplays } from "./expired";
import { refuseAlt } from "./pairingStore";

// Met des matchs à la corbeille (date) ou les restaure (null).
export async function setDeleted(
  roomids: string[],
  deletedAt: number | null,
): Promise<void> {
  for (const roomid of roomids) await saveMatch(roomid, { deletedAt });
  await libraryChanged();
}

// ---------- ajout de replays (un lien par ligne) et événements ----------
export type AddOutcome =
  | "added" // nouveau match, ou match en corbeille / non récupéré complété
  | "updated" // déjà présent, l'événement lui a été ajouté
  | "present" // déjà présent, rien à changer
  | "otherEvent" // déjà présent avec un autre événement : on n'y touche pas (déplacement proposé)
  | "invalid" // ligne qui n'est pas un lien de replay
  | "expired" // replay disparu de Showdown (404), mémorisé (expired.ts)
  | "notFound"; // autre échec (erreur réseau, délai) : retenté au prochain ajout

export interface AddReport {
  counts: Record<AddOutcome, number>;
  issues: { line: string; reason: string }[]; // lignes à vérifier
  event: string | null; // événement demandé (orthographe retenue) ; null si vide ou s'il y en a plusieurs
  // Replays déjà dans un autre événement (event) que celui demandé (to) : déplacés seulement sur confirmation
  otherEvents: { roomid: string; event: string; to: string }[];
}

type AddResult = {
  outcome: AddOutcome;
  reason?: string;
  other?: { roomid: string; event: string };
};

// Nom d'événement saisi -> orthographe déjà utilisée si elle existe (casse ignorée), null si vide.
export async function resolveEvent(text: string): Promise<string | null> {
  const t = text.trim();
  if (!t) return null;
  const known = eventsOf((await allMatches()) as Match[]);
  return (
    known.find(
      (e) => e.localeCompare(t, "en", { sensitivity: "base" }) === 0,
    ) ?? t
  );
}

// Ajoute un replay (tous serveurs). Déjà enregistré : reçoit l'événement s'il n'en a pas.
// En corbeille il est restauré ; en attente ou non récupéré, complété.
async function addOne(
  id: string,
  event: string | null,
  expired: Set<string>,
): Promise<AddResult> {
  const roomid = roomidOfReplay(id);
  const cur = await getMatch(roomid);
  if (cur?.status === "saved" && !cur.deletedAt) {
    if (!event || cur.event === event) return { outcome: "present" };
    if (cur.event)
      return { outcome: "otherEvent", other: { roomid, event: cur.event } };
    await saveMatch(roomid, { event });
    return { outcome: "updated" };
  }

  if (expired.has(id)) return { outcome: "expired" }; // déjà connu comme disparu : pas de nouvel essai
  const replay = await fetchReplay(id); // échec : « expired » (404) ou « notFound » dans addEntries
  await saveMatch(roomid, {
    ...replay,
    startedAt:
      replay.startedAt ?? cur?.startedAt ?? replay.endedAt ?? undefined,
    deletedAt: null,
    event: cur?.event || event,
  });
  return { outcome: "added" };
}

const emptyReport = (): AddReport => ({
  counts: {
    added: 0,
    updated: 0,
    present: 0,
    otherEvent: 0,
    invalid: 0,
    expired: 0,
    notFound: 0,
  },
  issues: [],
  event: null,
  otherEvents: [],
});

// Ajoute les replays collés (un lien par ligne).
export async function addReplays(
  text: string,
  eventText: string,
  onProgress: (done: number, total: number) => void,
): Promise<AddReport> {
  const report = emptyReport();
  const ids = new Map<string, string>(); // id -> ligne d'origine (doublons retirés)
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    if (!line) continue;
    const id = replayIdFromInput(line);
    if (id) {
      if (!ids.has(id)) ids.set(id, line);
    } else {
      report.counts.invalid++;
      report.issues.push({ line, reason: "invalid link" });
    }
  }

  await addEntries(
    [...ids].map(([id, line]) => ({ id, line, eventText })),
    report,
    onProgress,
  );
  return report;
}

// Ajoute les replays d'un topic Smogon (IDs déjà triés par format), avec l'événement donné.
export async function addThreadReplays(
  replayIds: string[],
  eventText: string,
  onProgress: (done: number, total: number) => void,
): Promise<AddReport> {
  return addTournamentReplays([{ ids: replayIds, eventText }], onProgress);
}

// Ajoute les replays de plusieurs tournois, chacun sous son propre événement.
// Un replay présent dans deux tournois n'est ajouté qu'une fois (au premier).
export async function addTournamentReplays(
  batches: { ids: string[]; eventText: string }[],
  onProgress: (done: number, total: number) => void,
): Promise<AddReport> {
  const report = emptyReport();
  const seen = new Set<string>();
  const entries = batches.flatMap(({ ids, eventText }) =>
    ids
      .filter((id) => !seen.has(id) && seen.add(id))
      .map((id) => ({ id, line: `${REPLAY_BASE}/${id}`, eventText })),
  );
  await addEntries(entries, report, onProgress);
  return report;
}

const PARALLEL = 8; // replays téléchargés en même temps

// Ajoute les replays (avec leur ligne d'origine et leur événement) par lots de PARALLEL, et complète le bilan.
async function addEntries(
  entries: { id: string; line: string; eventText: string }[],
  report: AddReport,
  onProgress: (done: number, total: number) => void,
): Promise<void> {
  // Orthographe retenue de chaque nom d'événement saisi
  const events = new Map<string, string | null>();
  for (const { eventText } of entries) {
    if (events.has(eventText)) continue;
    const resolved = await resolveEvent(eventText);
    // « Cup » puis « cup » dans le même ajout : une seule orthographe (la première)
    const same = [...events.values()].find(
      (e) =>
        e &&
        resolved &&
        e.localeCompare(resolved, "en", { sensitivity: "base" }) === 0,
    );
    events.set(eventText, same ?? resolved);
  }
  const distinct = new Set(events.values());
  report.event = distinct.size === 1 ? [...distinct][0] : null;
  const expired = await expiredReplays();
  const gone: string[] = []; // replays trouvés disparus pendant cet ajout
  const queue = [...entries];
  let done = 0;
  onProgress(0, entries.length);
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { id, line } = next;
      const event = events.get(next.eventText) ?? null;
      let res: AddResult;
      try {
        res = await addOne(id, event, expired);
      } catch (e) {
        if (e instanceof ReplayGoneError) {
          res = { outcome: "expired" };
          gone.push(id);
        } else res = { outcome: "notFound", reason: (e as Error).message };
      }
      report.counts[res.outcome]++;
      if (res.reason) report.issues.push({ line, reason: res.reason });
      if (res.other && event)
        report.otherEvents.push({ ...res.other, to: event });
      onProgress(++done, entries.length);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  await addExpired(gone);
  await libraryChanged();
}

// ---------- équipes (scouting) ----------
// Les nouveaux matchs ont leurs équipes dès l'enregistrement. Pour les autres (enregistrés avant,
// ou extraits par une ancienne version), on retélécharge le replay à la demande, une seule fois.
export const needsTeams = (m: Match) =>
  m.status === "saved" && (m.teams?.version ?? 0) < TEAMS_VERSION;

// ID du replay d'une fiche : depuis son lien, sinon depuis la room smogtours.
const replayIdOfMatch = (m: Match) =>
  m.replayUrl?.split("/").pop() ||
  (m.roomid.startsWith("battle-") ? replayIdOf(m.roomid) : null);

// Complète les équipes des matchs donnés, un par un (pour ménager le serveur des replays).
// Renvoie le nombre de matchs dont le replay n'a pas pu être relu.
export async function ensureTeams(
  list: Match[],
  onProgress: (done: number, total: number) => void = () => {},
): Promise<{ failed: number }> {
  const todo = list.filter(needsTeams);
  let failed = 0;
  for (const [i, m] of todo.entries()) {
    onProgress(i, todo.length);
    const id = replayIdOfMatch(m);
    try {
      if (!id) throw new Error("no replay id");
      const { teams, avatars } = await fetchReplay(id);
      await saveMatch(m.roomid, { teams, avatars }); // seules les équipes (et les avatars, gratuits) changent
    } catch {
      failed++;
    }
  }
  onProgress(todo.length, todo.length);
  if (todo.length) await libraryChanged();
  return { failed };
}

// Relit l'avatar des joueurs d'un match enregistré avant les avatars (un seul replay).
// Échec : le match garde « pas d'avatar connu », l'appelant ne réessaie pas pendant la session.
export async function ensureAvatars(m: Match): Promise<void> {
  const id = replayIdOfMatch(m);
  if (!id) return;
  const { avatars } = await fetchReplay(id);
  await saveMatch(m.roomid, { avatars });
  await libraryChanged();
}

// Déplace des matchs dans un événement (après confirmation, depuis le bilan d'un ajout).
export async function moveToEvent(
  roomids: string[],
  event: string,
): Promise<void> {
  for (const roomid of roomids) await saveMatch(roomid, { event });
  await libraryChanged();
}

// Range des matchs dans un événement (orthographe existante réutilisée) ; "" le leur retire.
export async function setMatchesEvent(
  roomids: string[],
  text: string,
): Promise<void> {
  const event = await resolveEvent(text);
  for (const roomid of roomids) await saveMatch(roomid, { event });
  await libraryChanged();
}

// ---------- regroupements de comptes ----------
// Un joueur seul (non regroupé) devient un regroupement dès qu'on le renomme ou qu'on lui lie un compte.
// Ses comptes liés automatiquement n'y sont pas écrits (ils restent « auto »), sauf s'il n'en a pas d'autre.
const groupFor = (p: Player): PlayerGroup => {
  const own = p.accounts.filter((a) => !p.auto?.includes(a));
  return {
    id: p.grouped ? p.id : `g-${crypto.randomUUID()}`,
    name: p.name,
    accounts: own.length ? own : [...p.accounts],
  };
};

// Renomme le joueur. Renvoie un message d'erreur, ou null si c'est fait. Tous ses comptes sont alors
// enregistrés : les liens automatiques suivent le nom du joueur dans les threads, perdu ici.
export async function renamePlayer(
  p: Player,
  name: string,
): Promise<string | null> {
  const clean = name.trim();
  if (!clean) return "The name cannot be empty.";
  await putGroup({ ...groupFor(p), name: clean, accounts: [...p.accounts] });
  await libraryChanged();
  return null;
}

// Rattache le joueur affiché (source, ex. un compte secondaire) au joueur choisi (target) :
// tous les comptes de source rejoignent target, qui garde son nom ; le regroupement source disparaît.
export async function linkToPlayer(
  source: Player,
  target: Player,
): Promise<void> {
  if (source.id === target.id) return;
  const g = groupFor(target);
  g.accounts = [...new Set([...g.accounts, ...source.accounts])];
  await putGroup(g);
  if (source.grouped) await deleteGroup(source.id);
  await libraryChanged();
}

// Lie un alt suggéré à son joueur, créé sous son nom Smogon s'il n'est pas dans la bibliothèque.
// Renvoie un compte du joueur obtenu, pour ouvrir sa page.
export async function linkAlt(
  f: AltFinding,
  players: Player[],
): Promise<string> {
  const source = players.find((p) => p.accounts.includes(f.account));
  const target = players.find((p) => playerKey(p) === f.player);
  if (source && target) {
    await linkToPlayer(source, target);
    return target.accounts[0];
  }
  await putGroup({
    id: `g-${crypto.randomUUID()}`,
    name: f.playerName,
    accounts: source?.accounts ?? [f.account],
  });
  if (source?.grouped) await deleteGroup(source.id);
  await libraryChanged();
  return f.account;
}

// « Not the same player » : l'alt n'est plus jamais proposé pour ce joueur.
export async function refuseSuggestion(
  f: AltFinding,
  players: Player[],
): Promise<void> {
  const target = players.find((p) => playerKey(p) === f.player);
  await refuseAlt(f.account, [f.player, ...(target?.accounts ?? [])]);
}

// Retire un compte du regroupement, et retient le refus : il ne sera ni relié ni proposé à ce joueur. S'il ne
// reste qu'un compte (ou aucun), le regroupement est supprimé :
// ce compte redevient un joueur normal, sous son propre pseudo (jamais deux joueurs du même nom).
export async function unlinkAccount(p: Player, account: string): Promise<void> {
  const rest = p.accounts.filter((a) => a !== account);
  await refuseAlt(account, [playerKey(p), ...rest]);
  if (!p.grouped || p.auto?.includes(account)) return; // lien automatique : le refus suffit
  const accounts = rest.filter((a) => !p.auto?.includes(a));
  if (accounts.length && rest.length > 1)
    await putGroup({ id: p.id, name: p.name, accounts });
  else await deleteGroup(p.id);
  await libraryChanged();
}

// Télécharge un JSON de toute la bibliothèque (la corbeille n'est pas exportée).
export async function exportLibrary(): Promise<void> {
  const kept = ((await allMatches()) as Match[]).filter((m) => !m.deletedAt);
  const data = {
    app: "prepdex",
    version: 2,
    exportedAt: new Date().toISOString(),
    matches: kept,
    players: await allGroups(), // regroupements de comptes (absent des exports version 1)
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `prepdex-replays-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Importe un JSON exporté : ajoute et met à jour, ne supprime rien.
// Renvoie le nombre de matchs importés.
export async function importLibrary(
  file: File,
  current: Match[],
): Promise<number> {
  const data = JSON.parse(await file.text());
  const list: Match[] = Array.isArray(data) ? data : data.matches;
  if (!Array.isArray(list)) throw new Error("unknown format");
  // On garde les replays déjà enregistrés plutôt qu'une version moins complète.
  const saved = new Set(
    current.filter((m) => m.status === "saved").map((m) => m.roomid),
  );
  const toPut = list.filter(
    (m) => m?.roomid && !(saved.has(m.roomid) && m.status !== "saved"),
  );
  await importMatches(toPut);
  if (Array.isArray(data.players)) await importGroups(data.players);
  await libraryChanged();
  return toPut.length;
}

// Importe des regroupements : un compte déjà rattaché à un autre regroupement local y reste.
async function importGroups(list: PlayerGroup[]): Promise<void> {
  const local = await allGroups();
  for (const g of list) {
    if (!g?.id || !g.name || !Array.isArray(g.accounts)) continue;
    const accounts = g.accounts.filter(
      (a) => !local.some((l) => l.id !== g.id && l.accounts.includes(a)),
    );
    if (accounts.length) await putGroup({ id: g.id, name: g.name, accounts });
  }
}
