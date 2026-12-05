// Recherche des topics de tournois sur le forum Smogon (DPP OU pour l'instant) :
// - sources : les sous-forums (et filtres d'étiquette) où se jouent les tournois DPP ;
// - lecture d'une page de liste de sujets (titre, dates, nombre de réponses) ;
// - tri par le titre (autres générations, autres tiers, topics sans replays) ;
// - regroupement des topics par tournoi (« DPPPL VI - Week 7 » -> « DPPPL VI »).
// Fonctions pures, testées ; le parcours lui-même est dans library/tournaments.ts.

export interface ForumSource {
  name: string;
  path: string; // "/forums/forums/<slug>.<id>/" ; un numéro seul est redirigé par Smogon vers la bonne adresse
  query?: string; // filtre d'étiquette, ex. "?prefix_id=420"
  multiGen: boolean; // forum de toutes générations : titres plus filtrés, topic « Replays » préféré
  labels?: string[]; // étiquettes gardées ("" = sans étiquette) ; un titre avec « replay » est toujours gardé
  titles?: RegExp; // seuls les titres de ce genre sont gardés (forums de discussion générale)
}

// Forums par langue : surtout de la discussion, on ne garde que les titres de tournoi
const TOURNAMENT_TITLE = /replay|week|round|final|playoff|semi|quarter|top \d/i;

// Sources pour DPP OU (étape 2a : emplacements vérifiés ou probables).
export const DPP_SOURCES: ForumSource[] = [
  {
    name: "Old Gen Circuits (DPP)",
    path: "/forums/forums/475/",
    query: "?prefix_id=420",
    multiGen: false,
  },
  // Forum DPP : aussi des discussions, guides… on ne garde que les topics de tournois
  {
    name: "DPP forum",
    path: "/forums/forums/dpp/",
    multiGen: false,
    labels: ["Tournaments", ""],
  },
  { name: "DPP Archive", path: "/forums/forums/944/", multiGen: false },
  { name: "RoA Tournaments", path: "/forums/forums/roatours/", multiGen: true },
  {
    name: "Smogon Premier League",
    path: "/forums/forums/smogon-premier-league.130/",
    multiGen: true,
  },
  {
    name: "Smogon Classic",
    path: "/forums/forums/smogon-classic.334/",
    multiGen: true,
  },
  {
    name: "Unofficial Team Tournaments",
    path: "/forums/forums/unofficial-team-tournaments.468/",
    multiGen: true,
  },
  {
    name: "World Cup of Pokémon",
    path: "/forums/forums/world-cup-of-pokemon.234/",
    multiGen: true,
  },
  // Tournois par équipes des communautés : PS! Tournaments (ADPL…) et forums par langue (CPL, FCPL, NPL)
  {
    name: "PS! Tournaments",
    path: "/forums/forums/ps-tournaments.698/",
    multiGen: true,
  },
  {
    name: "Chinese forum",
    path: "/forums/forums/973/",
    multiGen: true,
    titles: TOURNAMENT_TITLE,
  },
  {
    name: "French forum",
    path: "/forums/forums/939/",
    multiGen: true,
    titles: TOURNAMENT_TITLE,
  },
  {
    name: "German forum",
    path: "/forums/forums/959/",
    multiGen: true,
    titles: TOURNAMENT_TITLE,
  },
];

export interface ForumThread {
  id: number;
  url: string; // adresse complète du topic
  title: string;
  label: string; // étiquette (« DPP », « Tournaments », « Replays »…), "" si aucune
  startedAt: number; // ms
  lastPostAt: number; // ms
  replies: number;
  sticky: boolean;
}

const decode = (s: string) =>
  s
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
const text = (html: string) =>
  decode(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

// « 1,234 », « 1.2K », « 3M » -> nombre
function count(s: string): number {
  const m = /([\d.,]+)\s*([KM]?)/i.exec(s.trim());
  if (!m) return 0;
  const n = Number(m[1].replace(/,/g, ""));
  return Math.round(
    n *
      (m[2].toUpperCase() === "K" ? 1e3 : m[2].toUpperCase() === "M" ? 1e6 : 1),
  );
}

// Dates XenForo : data-timestamp (2.2+) ou data-time (2.0/2.1), en secondes.
// Smogon (XenForo récent) : <time datetime="2026-11-30T13:47:35Z"><dynamic-time timestamp="1796046455">.
// Versions plus anciennes : data-time / data-timestamp. Une date par balise <time>.
const times = (html: string) =>
  [...html.matchAll(/<time\b[^>]*>/g)]
    .map((m) => {
      const unix = /data-time(?:stamp)?="(\d+)"/.exec(m[0]);
      if (unix) return Number(unix[1]) * 1000;
      const iso = /datetime="([^"]+)"/.exec(m[0]);
      return iso ? Date.parse(iso[1]) : NaN;
    })
    .filter((t) => !Number.isNaN(t));

export interface ForumPage {
  threads: ForumThread[];
  lastPage: number;
}

// Analyse une page de liste de sujets (forum XenForo de Smogon).
export function parseForumPage(
  html: string,
  base = "https://www.smogon.com",
): ForumPage {
  const threads: ForumThread[] = [];
  const parts = html.split(/(?=<div[^>]*class="[^"]*\bstructItem--thread\b)/);
  for (const part of parts.slice(1)) {
    const titleBlock =
      /<div[^>]*class="[^"]*structItem-title[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(
        part,
      )?.[1] ?? "";
    const links = [
      ...titleBlock.matchAll(
        // lien du topic, parfois suivi de « unread » / « latest » quand on est connecté
        /<a\s[^>]*href="([^"]*\/threads\/[^"]*?\.(\d+))\/?(?:unread|latest|post-\d+)?\/?"[^>]*>([\s\S]*?)<\/a>/g,
      ),
    ];
    const main =
      links.find((l) => /data-tp-primary="on"/.test(l[0])) ??
      links[links.length - 1];
    if (!main) continue;
    const label = /<span[^>]*class="label[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(
      titleBlock,
    );
    const latest = /structItem-cell--latest[\s\S]*/.exec(part)?.[0] ?? "";
    const startTimes = times(part.slice(0, part.length - latest.length));
    const replies = /<dt>\s*Replies\s*<\/dt>\s*<dd>([^<]*)<\/dd>/i.exec(part);
    const href = decode(main[1]);
    threads.push({
      id: Number(main[2]),
      url: (href.startsWith("http") ? href : base + href).replace(/\/?$/, "/"),
      title: text(main[3]),
      label: label ? text(label[1]) : "",
      startedAt: startTimes[0] ?? 0,
      lastPostAt: times(latest)[0] ?? startTimes[0] ?? 0,
      replies: replies ? count(replies[1]) : 0,
      sticky: /\bstructItem-status--sticky\b|\bis-sticky\b/.test(part),
    });
  }
  let lastPage = 1;
  // Barre de pages du forum (pas les liens « page-N » vers les pages d'un topic)
  for (const m of html.matchAll(/\/forums\/forums\/[^"\s]*?\/page-(\d+)/g))
    lastPage = Math.max(lastPage, Number(m[1]));
  return { threads, lastPage };
}

// ---------- tri par le titre ----------

// Topics sans replays : inscriptions, annonces, discussions…
const NO_REPLAYS =
  /\b(sign-?ups?|registration|hype|hall of fame|schedule|discussion|auction|draft(?:ing)?|managers?|nominations?|voting|predictions?|power rankings?|rules|announcement|banter|staff|team ?lists?|rosters?|player list|trade|bracket reveal|introduction|introducing|commencement|administrative|quiz|guide)\b/i;
// Autres tiers que l'OU (le topic d'un tournoi par équipes, sans tier dans le titre, reste)
const OTHER_TIER =
  /\b(UU|NU|RU|PU|ZU|LC|Little Cup|Ubers|Doubles|VGC|1v1|2v2|Monotype|Randoms?|Random Battle|Lower Tiers?|Draft League)\b/i;
// Autres générations, pour les forums de toutes générations
const OTHER_GEN =
  /\b(RBY|GSC|ADV|RSE|BW2?|B2W2|XY|ORAS|SM|USUM|SS|SwSh|SV|Gen ?[1235-9]|Gen ?I{1,3}|Gen ?V|Gen ?VI{1,3}|Gen ?IX)\b/i;
const DPP = /\b(DPP|DP|Gen ?4|Gen ?IV|Platinum)\b/i;

// L'étiquette du topic est-elle gardée par sa source ?
export function keepLabel(src: ForumSource, t: ForumThread): boolean {
  return (
    (!src.titles || src.titles.test(t.title)) &&
    (!src.labels || src.labels.includes(t.label) || /replay/i.test(t.title))
  );
}

// Ce topic peut-il contenir des replays DPP OU ?
export function isCandidate(title: string, multiGen: boolean): boolean {
  if (NO_REPLAYS.test(title) && !/replay/i.test(title)) return false;
  // « Usage Statistics » seul : pas de replays ; « Replays and Usage » : oui
  if (/\busage\b/i.test(title) && !/replay/i.test(title)) return false;
  if (OTHER_TIER.test(title) && !/\bOU\b/i.test(title)) return false;
  if (multiGen && OTHER_GEN.test(title) && !DPP.test(title)) return false;
  return true;
}

// ---------- regroupement par tournoi ----------

// Noms longs -> abréviations, pour réunir « Smogon Premier League XVII - Finals » et « SPL XVII - Replays ».
const ALIASES: [RegExp, string][] = [
  [/^the\s+/i, ""],
  [/\bSmogon Premier League\b/i, "SPL"],
  [/\bRetro Cup of P[oó]k[eé]mon\b/i, "RCoP"], // aussi la faute « Pókemon »
  // Chiffres chinois d'édition : « Chinese Premier League 一 » = « … I »
  [/\s一(?![\u4e00-\u9fff])/, " I"],
  [/\s二(?![\u4e00-\u9fff])/, " II"],
  [/\s三(?![\u4e00-\u9fff])/, " III"],
  [/\bRuins of Alph Premier League\b|\bRoA Premier League\b/i, "RoAPL"],
  [/\bWorld Cup of Pok[eé]mon\b/i, "World Cup of Pokémon"],
];
// Partie « round » du titre, coupée pour garder le nom du tournoi
const NUM = String.raw`(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen)`;
const ROUND = new RegExp(
  String.raw`(?:^|\s+|\s*[-–—:|,]\s*)(?:(?:round|week|day)\s*${NUM}|round robin|teams(?=\W*(?:replays|and|&|$))|(?:grand |losers |winners )?finals?|semi-?finals?|semis?|quarter-?finals?|quarters?|finales?|demi-?finales?|quarts? de finale|top \d+|playoffs?|losers|winners|tie-?break(?:er)?s?|replays?|usage|stage|groups?|group stage|qualif(?:iers?|ying)|bracket|swiss|pools?|pairings?|won by|r\d+|w\d+)\b.*$`,
  "i",
);

export function tournamentName(title: string): string {
  let t = title;
  for (const [re, by] of ALIASES) t = t.replace(re, by);
  // Parenthèses et crochets en fin de titre : « (Won by …) », « [REPLAYS REQUIRED] »
  t = t.replace(/\s*[[(【][^\])】]*[\])】]/g, " ");
  t = t.replace(ROUND, "");
  return t
    .replace(/[!?.:,;\-–—|\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Le nom indique-t-il déjà l'édition (année, numéro romain, « #8 ») ?
const hasEdition = (name: string) =>
  /\b(19|20)\d\d\b|#\s*\d+|\b[IVXL]+\b|\b\d+\b/.test(name);

export interface TournamentGroup<T extends ForumThread = ForumThread> {
  key: string;
  name: string; // nom affiché, avec l'année si le nom n'a pas d'édition (« DPP OU Last Chance 2026 »)
  year: number;
  threads: T[];
}

const GAP = 120 * 24 * 3600 * 1000; // au-delà, même nom = autre édition (ex. Last Chance d'une autre année)

// Regroupe les topics par tournoi. Dans un forum de toutes générations, si le tournoi a un topic
// « Replays », on ne garde que lui (il reprend les parties de toutes les semaines).
export function groupThreads<T extends ForumThread & { multiGen: boolean }>(
  threads: T[],
): TournamentGroup<T>[] {
  const byName = new Map<string, T[]>();
  for (const t of threads) {
    const name = tournamentName(t.title);
    const k = name.toLowerCase().replace(/[^a-z0-9#]+/g, "");
    if (!k) continue;
    byName.set(k, [...(byName.get(k) ?? []), t]);
  }
  const groups: TournamentGroup<T>[] = [];
  for (const [k, list] of byName) {
    list.sort((a, b) => a.startedAt - b.startedAt);
    // Découpage en éditions : un écart de plus de GAP entre deux topics démarre une nouvelle édition
    let cur: T[] = [];
    const flush = () => {
      if (!cur.length) return;
      const name = tournamentName(cur[0].title);
      const year = new Date(cur[cur.length - 1].startedAt).getFullYear();
      const replayThreads = cur.filter(
        (t) => t.multiGen && /replay/i.test(t.title),
      );
      groups.push({
        key: `${k}-${cur[0].id}`,
        name: hasEdition(name) ? name : `${name} ${year}`,
        year,
        threads: replayThreads.length ? replayThreads : cur,
      });
      cur = [];
    };
    for (const t of list) {
      if (cur.length && t.startedAt - cur[cur.length - 1].startedAt > GAP)
        flush();
      cur.push(t);
    }
    flush();
  }
  return groups.sort(
    (a, b) =>
      Math.max(...b.threads.map((t) => t.startedAt)) -
      Math.max(...a.threads.map((t) => t.startedAt)),
  );
}
