// Recherche des tournois d'un tier (OU de chaque génération) sur le forum Smogon.
// 1. lit les listes de sujets des sources (lib/smogon-forums.ts), des plus récents jusqu'à l'année demandée ;
// 2. garde les titres qui peuvent contenir des replays, et les regroupe par tournoi ;
// 3. ouvre les topics retenus pour y relever les liens de replay (3 à la fois, pour rester discret) ;
// 4. garde tout en mémoire (chrome.storage.local) : un topic n'est rouvert que si son nombre de réponses ou la date de son dernier message a changé.
// La vérification « Checking your browser » de Smogon arrête la recherche ; la mémoire permet de reprendre.
// Années passées seulement (la plage s'arrête avant l'année en cours) : tout vient de la mémoire, sans
// aucune requête à Smogon (les topics d'une année finie ne reçoivent plus de replays).

import {
  fetchSmogon,
  fetchThreadReplays,
  formatOfReplayId,
  SMOGON_BASE,
  SmogonCheckError,
} from "../lib/smogon";
import {
  groupThreads,
  isCandidate,
  keepLabel,
  parseForumPage,
  type ForumSource,
  formatsOf,
  sourcesOf,
  type ForumThread,
} from "../lib/smogon-forums";

import type { Pairing } from "../lib/pairings";
import { savePairings } from "./pairingStore";

const KEY = "smogonThreads";
const PARALLEL = 3; // topics ouverts en même temps
const MAX_PAGES = 40; // garde-fou par source
const INCOMPLETE = 0.4; // topic « Replays » : moins de 0,4 replay par réponse des topics de semaine = incomplet
// Tournois importants toujours lus en entier (tous leurs topics, même si le topic « Replays » paraît complet) ;
// LCWC : topic « Replays » qui paraît complet mais en oublie (LCWC IV : 30 replays LC, vu avec Replay Bank)
const READ_ALL = /^(Official Smogon Tournament|OST|LCWC)\b/i;
const MAX_REPLIES = 1500; // au-delà (≈ 75 pages), ce n'est pas un topic de tournoi : on ne l'ouvre pas

export interface CachedThread extends ForumThread {
  source: string;
  multiGen: boolean;
  replayIds?: string[]; // tous formats ; absent tant que le topic n'a pas été ouvert
  readReplies?: number; // nombre de réponses lors de la dernière lecture
  readLastPost?: number; // date du dernier message lors de la dernière lecture (« 1.2K » réponses ne bouge pas à chaque message)
}
type Cache = Record<string, CachedThread>;

const loadCache = async (): Promise<Cache> =>
  ((await chrome.storage.local.get(KEY))[KEY] as Cache | undefined) ?? {};
const saveCache = (cache: Cache) => chrome.storage.local.set({ [KEY]: cache });

// Listes déjà lues, par source : tous les topics démarrés depuis « from » et actifs jusqu'à « at »
// sont en mémoire. La recherche suivante ne relit la liste que jusqu'à « at » (moins une marge) :
// un topic qui a bougé depuis remonte en tête de liste (tri par dernier message).
type Coverage = Record<string, { from: number; at: number }>;
const COVERAGE = "smogonListed";
const MARGIN = 2 * 24 * 3600 * 1000;
const DAY = 24 * 3600 * 1000;
const loadCoverage = async (): Promise<Coverage> =>
  ((await chrome.storage.local.get(COVERAGE))[COVERAGE] as
    Coverage | undefined) ?? {};

// Base livrée avec l'extension (public/smogon-seed.json, fabriquée par `npm run seed`) : topics déjà
// lus, versée dans la mémoire quand elle est plus récente que la dernière versée.
type SeedRow = [
  number, // id
  string, // adresse du topic sans « https://www.smogon.com/forums/threads/ »
  string, // titre
  string, // étiquette
  number, // démarré (s)
  number, // dernier message (s)
  number, // réponses
  number, // épinglé (0/1)
  string, // source
  number, // multiGen (0/1)
  string[] | null, // replays
  number | null, // réponses lors de la lecture
  number | null, // dernier message lors de la lecture (s)
];
interface Seed {
  asOf: number;
  from: number;
  threads: SeedRow[];
}
const SEEDED = "smogonSeedAt";

async function mergeSeed(cache: Cache, coverage: Coverage): Promise<void> {
  let seed: Seed;
  try {
    const r = await fetch(chrome.runtime.getURL("smogon-seed.json"));
    if (!r.ok) return;
    seed = await r.json();
  } catch {
    return; // pas de base : tout est lu depuis Smogon
  }
  const done = (await chrome.storage.local.get(SEEDED))[SEEDED] as
    number | undefined;
  if (done && done >= seed.asOf) return;
  const sources = new Set<string>();
  for (const r of seed.threads) {
    const t: CachedThread = {
      id: r[0],
      url: `${SMOGON_BASE}/forums/threads/${r[1]}`,
      title: r[2],
      label: r[3],
      startedAt: r[4] * 1000,
      lastPostAt: r[5] * 1000,
      replies: r[6],
      sticky: !!r[7],
      source: r[8],
      multiGen: !!r[9],
      ...(r[10] && {
        replayIds: r[10],
        readReplies: r[11] ?? undefined,
        readLastPost: r[12] ? r[12] * 1000 : undefined,
      }),
    };
    sources.add(t.source);
    const cur = cache[t.id];
    // Mémoire locale plus fraîche (topic relu depuis) : on la garde
    if (
      cur &&
      cur.lastPostAt >= t.lastPostAt &&
      (cur.replayIds || !t.replayIds)
    )
      continue;
    // Topic listé depuis la base mais jamais lu : on garde son activité récente et on prend seulement
    // les replays de la base (la date de lecture, plus ancienne, le fera relire)
    cache[t.id] =
      cur && cur.lastPostAt > t.lastPostAt
        ? {
            ...cur,
            replayIds: t.replayIds,
            readReplies: t.readReplies,
            readLastPost: t.readLastPost,
          }
        : t;
  }
  for (const name of sources)
    if (!coverage[name] || coverage[name].at < seed.asOf)
      coverage[name] = { from: seed.from, at: seed.asOf };
  await chrome.storage.local.set({
    [KEY]: cache,
    [COVERAGE]: coverage,
    [SEEDED]: seed.asOf,
  });
}

// Topics de semaine à lire en plus du topic « Replays » : ceux du moment (message depuis moins de 14 jours),
// sans attendre que l'organisateur y recopie les replays, et ceux déjà lus (gratuits, gardés en mémoire).
export const ACTIVE = 14 * DAY;
export const weekThreads = <
  T extends { lastPostAt: number; replayIds?: string[] },
>(
  others: T[],
  now: number,
): T[] => others.filter((t) => t.replayIds || now - t.lastPostAt < ACTIVE);

export interface FoundThread {
  thread: CachedThread;
  ids: string[]; // replays du tier
}
export interface FoundGroup {
  key: string;
  name: string;
  year: number;
  threads: FoundThread[];
  ids: string[]; // replays du tier, sans doublons
}
export interface SourceStats {
  name: string;
  pages: number;
  threads: number; // topics listés depuis l'année demandée
  error?: string; // source illisible (adresse changée…) : les autres continuent
}
export interface ScanResult {
  groups: FoundGroup[];
  sources: SourceStats[];
  opened: number; // topics ouverts pendant cette recherche (les autres venaient de la mémoire)
  failed: number; // topics qui n'ont pas pu être lus (réessayés à la prochaine recherche)
}

// Lit les pages de liste d'une source, des plus récentes jusqu'à la date limite.
async function listSource(
  src: ForumSource,
  cutoff: number,
  onPage: (page: number) => void,
): Promise<{ threads: ForumThread[]; pages: number; complete: boolean }> {
  const query = src.query ?? "";
  onPage(1);
  const first = await fetchSmogon(SMOGON_BASE + src.path + query);
  const base = first.url.replace(/[?#].*$/, "").replace(/page-\d+\/?$/, "");
  let page = parseForumPage(first.html);
  const threads = [...page.threads];
  const last = Math.min(page.lastPage, MAX_PAGES);
  let n = 1;
  // Liste triée par dernier message : on s'arrête quand toute une page est plus ancienne que la limite
  const old = (p: typeof page) =>
    p.threads.filter((t) => !t.sticky).every((t) => t.lastPostAt < cutoff);
  while (n < last && !old(page)) {
    n++;
    onPage(n);
    page = parseForumPage((await fetchSmogon(`${base}page-${n}${query}`)).html);
    threads.push(...page.threads);
  }
  // Aucun topic lu (page de vérification, mise en page changée) : la liste n'est pas notée comme complète
  return {
    threads,
    pages: n,
    complete: threads.length > 0 && (n >= page.lastPage || old(page)),
  };
}

// Listes de sujets déjà lues pendant une même vérification de plusieurs tiers (What's new) : une source
// commune (SPL, WCoP…) n'est lue qu'une fois. Gardé en mémoire seulement le temps de la vérification.
export type ListMemo = Map<
  string,
  { threads: ForumThread[]; pages: number; complete: boolean; at: number }
>;

// Tournois commencés de l'année « from » à l'année « to » comprises.
export async function scanTournaments(
  opts: { tier: string; from: number; to: number },
  onProgress: (text: string) => void,
  lists?: ListMemo,
): Promise<ScanResult> {
  const cutoff = new Date(opts.from, 0, 1).getTime();
  const online = opts.to >= new Date().getFullYear();
  const cache = await loadCache();
  const coverage = await loadCoverage();
  await mergeSeed(cache, coverage);
  const sources: SourceStats[] = [];

  // 1. Listes de sujets (années passées : celles de la mémoire)
  const listed = new Map<number, CachedThread>();
  if (!online)
    for (const src of sourcesOf(opts.tier))
      for (const t of Object.values(cache))
        if (
          t.source === src.name &&
          t.startedAt >= cutoff &&
          !listed.has(t.id) &&
          keepLabel(src, t)
        )
          listed.set(t.id, t);
  for (const src of online ? sourcesOf(opts.tier) : []) {
    let threads: ForumThread[];
    let pages: number;
    let complete: boolean;
    // Liste déjà lue depuis la date demandée : seulement ce qui a bougé depuis
    const cov = coverage[src.name];
    // Un jour de tolérance : « cutoff » est minuit à l'heure locale, la base livrée part de minuit UTC
    const known = !!cov && cov.from <= cutoff + DAY;
    const until = known ? Math.max(cutoff, cov.at - MARGIN) : cutoff;
    let startedAt = Date.now();
    // Déjà lue pour un autre tier de la même vérification : elle remonte au moins jusqu'à « until »
    // (sa lecture a avancé la couverture à ce moment-là)
    const memo = lists?.get(src.name);
    try {
      if (memo) ({ threads, pages, complete, at: startedAt } = memo);
      else {
        ({ threads, pages, complete } = await listSource(src, until, (p) =>
          onProgress(`Reading the list of ${src.name}… page ${p}`),
        ));
        lists?.set(src.name, { threads, pages, complete, at: startedAt });
      }
    } catch (e) {
      if (e instanceof SmogonCheckError) throw e;
      sources.push({
        name: src.name,
        pages: 0,
        threads: 0,
        error: (e as Error).message,
      });
      continue;
    }
    let count = 0;
    // Topics de cette source déjà en mémoire et sans activité depuis la dernière lecture de la liste
    if (known)
      for (const t of Object.values(cache))
        if (
          t.source === src.name &&
          t.startedAt >= cutoff &&
          !listed.has(t.id) &&
          !threads.some((x) => x.id === t.id) &&
          keepLabel(src, t)
        ) {
          listed.set(t.id, t);
          count++;
        }
    for (const t of threads) {
      if (t.startedAt < cutoff || listed.has(t.id) || !keepLabel(src, t))
        continue;
      const prev = cache[t.id];
      const entry: CachedThread = {
        ...prev,
        ...t,
        source: src.name,
        multiGen: src.multiGen,
      };
      cache[t.id] = entry;
      listed.set(t.id, entry);
      count++;
    }
    sources.push({ name: src.name, pages, threads: count });
    if (complete)
      coverage[src.name] = {
        from: known ? cov.from : cutoff,
        at: startedAt,
      };
  }
  // Une seule écriture : la couverture ne doit jamais décrire des topics absents de la mémoire
  await chrome.storage.local.set({ [KEY]: cache, [COVERAGE]: coverage });

  // 2. Tri par le titre et regroupement par tournoi
  const groups = groupThreads(
    [...listed.values()].filter((t) =>
      isCandidate(t.title, t.multiGen, opts.tier),
    ),
  ).filter((g) => g.year >= opts.from && g.year <= opts.to);

  // 3. Ouverture des topics retenus (seulement les nouveaux ou ceux qui ont de nouveaux messages)
  // Topics lus avant que la date soit retenue : la date actuelle sert de référence (pas de relecture de tout)
  for (const t of groups.flatMap((g) => [...g.threads, ...g.others]))
    if (
      t.replayIds &&
      t.readLastPost === undefined &&
      t.readReplies === t.replies
    )
      t.readLastPost = t.lastPostAt;
  const stale = (t: CachedThread) =>
    online &&
    t.replies <= MAX_REPLIES &&
    (!t.replayIds ||
      t.readReplies !== t.replies ||
      t.readLastPost !== t.lastPostAt);
  let done = 0;
  let failed = 0;
  let unsaved = 0;
  const pairings = new Map<string, Pairing[]>(); // lus, pas encore enregistrés
  const save = async () => {
    const read = new Map(pairings);
    pairings.clear();
    await savePairings(read);
    await saveCache(cache);
  };
  const read = async (todo: CachedThread[], what: string) => {
    let n = 0;
    const queue = [...todo];
    const worker = async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        onProgress(`${what}… ${++n}/${todo.length}`);
        try {
          const r = await fetchThreadReplays(t.url);
          t.replayIds = r.replayIds;
          pairings.set(t.url, r.pairings);
          t.readReplies = t.replies;
          t.readLastPost = t.lastPostAt;
          done++;
        } catch (e) {
          if (e instanceof SmogonCheckError) {
            queue.length = 0; // les autres lecteurs s'arrêtent aussi
            throw e;
          }
          failed++;
        }
        if (++unsaved >= 10) {
          unsaved = 0;
          await save();
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: PARALLEL }, worker));
    } finally {
      await save(); // en cas d'arrêt, ce qui a été lu est gardé
    }
  };
  await read(groups.flatMap((g) => g.threads).filter(stale), "Reading threads");

  // 3b. Topic « Replays » incomplet (peu de replays, tous formats, au regard des réponses des
  // topics de semaine) : on lit aussi les topics de semaine de ce tournoi. Rare (≈ 8 tournois en SV).
  const incomplete = groups.filter((g) => {
    if (!g.others.length) return false;
    if (READ_ALL.test(g.name)) return true;
    const posted = new Set(g.threads.flatMap((t) => t.replayIds ?? [])).size;
    const replies = g.others.reduce((n, t) => n + t.replies, 0);
    return posted < INCOMPLETE * replies;
  });
  for (const g of incomplete) g.threads.push(...g.others);
  await read(
    incomplete.flatMap((g) => g.others).filter(stale),
    "Completing incomplete replay threads",
  );

  // 3c. Tournoi en cours : aussi ses topics de semaine récents
  const current = groups
    .filter((g) => !incomplete.includes(g))
    .flatMap((g) => {
      const weeks = weekThreads(g.others, Date.now());
      g.threads.push(...weeks);
      return weeks;
    });
  await read(current.filter(stale), "Reading current weeks");

  // 4. Replays du tier, par tournoi ; les tournois sans replay du tier disparaissent
  const formats = formatsOf(opts.tier.toLowerCase());
  const found: FoundGroup[] = [];
  for (const g of groups) {
    const threads = g.threads
      .map((thread) => ({
        thread,
        ids: (thread.replayIds ?? []).filter((id) =>
          formats.has(formatOfReplayId(id)),
        ),
      }))
      .filter((t) => t.ids.length);
    if (!threads.length) continue;
    found.push({
      key: g.key,
      name: g.name,
      year: g.year,
      threads,
      ids: [...new Set(threads.flatMap((t) => t.ids))],
    });
  }
  return { groups: found, sources, opened: done, failed };
}
