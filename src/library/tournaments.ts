// Recherche des tournois d'un tier (OU de chaque génération) sur le forum Smogon.
// 1. lit les listes de sujets des sources (lib/smogon-forums.ts), des plus récents jusqu'à l'année demandée ;
// 2. garde les titres qui peuvent contenir des replays, et les regroupe par tournoi ;
// 3. ouvre les topics retenus pour y relever les liens de replay (3 à la fois, pour rester discret) ;
// 4. garde tout en mémoire (chrome.storage.local) : un topic n'est rouvert que si son nombre de réponses ou la date de son dernier message a changé.
// La vérification « Checking your browser » de Smogon arrête la recherche ; la mémoire permet de reprendre.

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

const KEY = "smogonThreads";
const PARALLEL = 3; // topics ouverts en même temps
const MAX_PAGES = 40; // garde-fou par source
const INCOMPLETE = 0.4; // topic « Replays » : moins de 0,4 replay par réponse des topics de semaine = incomplet
// Tournois importants toujours lus en entier (tous leurs topics, même si le topic « Replays » paraît complet)
const READ_ALL = /^(Official Smogon Tournament|OST)\b/i;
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
): Promise<{ threads: ForumThread[]; pages: number }> {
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
  return { threads, pages: n };
}

export async function scanTournaments(
  opts: { tier: string; fromYear: number; year?: number },
  onProgress: (text: string) => void,
): Promise<ScanResult> {
  const cutoff = new Date(opts.year ?? opts.fromYear, 0, 1).getTime();
  const cache = await loadCache();
  const sources: SourceStats[] = [];

  // 1. Listes de sujets
  const listed = new Map<number, CachedThread>();
  for (const src of sourcesOf(opts.tier)) {
    let threads: ForumThread[];
    let pages: number;
    try {
      ({ threads, pages } = await listSource(src, cutoff, (p) =>
        onProgress(`Reading the list of ${src.name}… page ${p}`),
      ));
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
  }
  await saveCache(cache);

  // 2. Tri par le titre et regroupement par tournoi
  const groups = groupThreads(
    [...listed.values()].filter((t) =>
      isCandidate(t.title, t.multiGen, opts.tier),
    ),
  ).filter((g) => !opts.year || g.year === opts.year);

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
    t.replies <= MAX_REPLIES &&
    (!t.replayIds ||
      t.readReplies !== t.replies ||
      t.readLastPost !== t.lastPostAt);
  let done = 0;
  let failed = 0;
  let unsaved = 0;
  const read = async (todo: CachedThread[], what: string) => {
    let n = 0;
    const queue = [...todo];
    const worker = async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        onProgress(`${what}… ${++n}/${todo.length}`);
        try {
          const r = await fetchThreadReplays(t.url);
          t.replayIds = r.replayIds;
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
          await saveCache(cache);
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: PARALLEL }, worker));
    } finally {
      await saveCache(cache); // en cas d'arrêt, ce qui a été lu est gardé
    }
  };
  await read(groups.flatMap((g) => g.threads).filter(stale), "Reading topics");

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
    "Completing incomplete replay topics",
  );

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
