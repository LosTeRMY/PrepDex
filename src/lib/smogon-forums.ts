// Recherche des topics de tournois sur le forum Smogon, pour l'OU de chaque génération et les tiers SV :
// - sources : sous-forums (et filtres d'étiquette) où se jouent les tournois, communes ou propres à une génération ;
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

const forum = (
  name: string,
  path: string,
  more: Partial<ForumSource> = {},
) => ({
  name,
  path,
  multiGen: true,
  ...more,
});
const language = (name: string, id: number) =>
  forum(`${name} forum`, `/forums/forums/${id}/`, { titles: TOURNAMENT_TITLE });

// Sources communes à toutes les générations (tournois par équipes, toutes générations).
// Repérage de décembre 2026, vérifié avec Replay Bank (topics des replays OU depuis 2022).
const COMMON: ForumSource[] = [
  forum("RoA Tournaments", "/forums/forums/roatours/"),
  forum("Smogon Premier League", "/forums/forums/smogon-premier-league.130/"),
  forum("Smogon Classic", "/forums/forums/smogon-classic.334/"),
  forum(
    "Unofficial Team Tournaments",
    "/forums/forums/unofficial-team-tournaments.468/",
  ),
  forum("World Cup of Pokémon", "/forums/forums/world-cup-of-pokemon.234/"),
  // Tournois par équipes des communautés : PS! Tournaments (ADPL, PTPL…) et forums par langue
  forum("PS! Tournaments", "/forums/forums/ps-tournaments.698/"),
  language("Chinese", 973), // CPL
  language("French", 939), // FCPL
  language("German", 959), // NPL
  language("Spanish", 943), // ESPL
  language("Italian", 971), // Teamballo
  language("Portuguese", 961), // PTPL
  language("Hindi", 1039), // HPL
];

// Circuits officiels des générations récentes (ORAS à SV), tous tiers.
const OFFICIAL: ForumSource[] = [
  forum("Smogon Masters", "/forums/forums/smogon-masters.864/"),
  forum("Smogon Tour", "/forums/forums/smogon-tour.49/"),
  forum(
    "Official Ladder Tournament",
    "/forums/forums/official-ladder-tournament.465/",
  ),
  forum(
    "Smogon Champions League",
    "/forums/forums/smogon-champions-league.453/",
  ),
  forum(
    "Official Smogon Tournament",
    "/forums/forums/official-smogon-tournament.463/",
  ),
];

// Sources des générations récentes (ORAS à SV) en OU : circuits officiels, circuits OU et OverUsed
// (OUPL, toutes générations).
const RECENT: ForumSource[] = [
  ...OFFICIAL,
  forum("Smogon Metagames Circuits (OU)", "/forums/forums/474/", {
    query: "?prefix_id=408",
  }),
  forum("OverUsed", "/forums/forums/overused.726/", {
    query: "?prefix_id=182",
  }),
  forum("Gen 9 OU Archive", "/forums/forums/gen-9-ou-archive.841/"),
];

// Sources propres à une ancienne génération : étiquette « Tournaments » (560) de son forum,
// ses archives, son étiquette dans Old Gen Circuits.
const oldGen = (
  label: string,
  forumPath: string,
  circuitPrefix: number,
  archives: number[],
): ForumSource[] => [
  {
    name: `Old Gen Circuits (${label})`,
    path: "/forums/forums/475/",
    query: `?prefix_id=${circuitPrefix}`,
    multiGen: false,
  },
  {
    name: `${label} forum`,
    path: forumPath,
    query: "?prefix_id=560",
    multiGen: false,
  },
  ...archives.map((id, i) => ({
    name: `${label} Archive${i ? ` ${i + 1}` : ""}`,
    path: `/forums/forums/${id}/`,
    multiGen: false,
  })),
];

// Sources d'un tier SV autre que l'OU (repérage de décembre 2026, contrôlé avec Replay Bank) : son étiquette
// dans les circuits Smogon Metagames (toutes générations), l'étiquette Tournament (182) de son forum,
// son archive, et les circuits officiels.
const SV = /\b(SV|Gen ?9|Gen ?IX)\b/i;
const svTier = (
  name: string,
  circuitPrefix: number,
  forumPath: string,
  archive: ForumSource,
): TierInfo => ({
  tier: `gen9${name.toLowerCase()}`,
  label: `SV ${name}`,
  gen: SV,
  sources: [
    forum(`Smogon Metagames Circuits (${name})`, "/forums/forums/474/", {
      query: `?prefix_id=${circuitPrefix}`,
    }),
    forum(`${name} forum`, forumPath, { query: "?prefix_id=182" }),
    archive,
    ...OFFICIAL,
  ],
});

export interface TierInfo {
  tier: string; // format des replays, ex. "gen4ou"
  label: string; // nom affiché, ex. "DPP OU"
  gen: RegExp; // la génération dans un titre (« DPP », « Gen 4 »…)
  sources: ForumSource[]; // sources propres ; les communes sont ajoutées par sourcesOf
  recent?: boolean; // génération récente : sources RECENT en plus
  formats?: string[]; // autres formats comptés comme ce tier (Replay Bank les range aussi en SV OU)
}

export const TIERS: TierInfo[] = [
  {
    tier: "gen9ou",
    label: "SV OU",
    gen: SV,
    sources: [],
    recent: true,
    formats: ["gen9predlcou", "gen9dlc1ou"], // SV OU avant / pendant le 1er DLC
  },
  svTier(
    "Ubers",
    409,
    "/forums/forums/ubers.727/",
    forum("Gen 9 Ubers Archive", "/forums/forums/gen-9-ubers-archive.1053/", {
      query: "?prefix_id=182",
    }),
  ),
  svTier(
    "UU",
    410,
    "/forums/forums/underused.752/",
    forum("Gen 9 UU Archive", "/forums/forums/gen-9-uu-archive.812/", {
      query: "?prefix_id=182",
    }),
  ),
  // RU et PU : tournois archivés dans un forum à part, sans étiquette
  svTier(
    "RU",
    411,
    "/forums/forums/rarelyused.771/",
    forum("RU Tournaments Archive", "/forums/forums/tournaments-archive.940/"),
  ),
  svTier(
    "NU",
    412,
    "/forums/forums/neverused.787/",
    forum("NU Archive", "/forums/forums/nu-archive.849/", {
      query: "?prefix_id=182",
    }),
  ),
  svTier(
    "PU",
    413,
    "/forums/forums/pu.814/",
    forum("PU Tournament Archive", "/forums/forums/tournament-archive.913/"),
  ),
  svTier(
    "LC",
    414,
    "/forums/forums/little-cup.728/",
    forum("SV LC Archive", "/forums/forums/sv-lc-archive.942/", {
      query: "?prefix_id=182",
    }),
  ),
  {
    tier: "gen8ou",
    label: "SS OU",
    gen: /\b(SS|SwSh|Gen ?8|Gen ?VIII)\b/i,
    sources: oldGen("SS", "/forums/forums/ss.739/", 623, [993]),
    recent: true,
  },
  {
    tier: "gen7ou",
    label: "SM OU",
    gen: /\b(SM|USUM|USM|Gen ?7|Gen ?VII)\b/i,
    sources: oldGen("SM", "/forums/forums/sm/", 489, [960]),
    recent: true,
  },
  {
    tier: "gen6ou",
    label: "ORAS OU",
    gen: /\b(ORAS|XY|Gen ?6|Gen ?VI)\b/i,
    sources: oldGen("ORAS", "/forums/forums/oras/", 421, [964, 1025]),
    recent: true,
  },
  {
    tier: "gen5ou",
    label: "BW OU",
    gen: /\b(BW2?|B2W2|Gen ?5|Gen ?V)\b/i,
    sources: oldGen("BW", "/forums/forums/bw/", 432, [947]),
  },
  {
    tier: "gen4ou",
    label: "DPP OU",
    gen: /\b(DPP|DP|Gen ?4|Gen ?IV|Platinum)\b/i,
    sources: oldGen("DPP", "/forums/forums/dpp/", 420, [944]),
  },
  {
    tier: "gen3ou",
    label: "ADV OU",
    gen: /\b(ADV|RSE|Gen ?3|Gen ?III)\b/i,
    sources: oldGen("ADV", "/forums/forums/adv/", 419, [958, 1060]),
  },
  {
    tier: "gen2ou",
    label: "GSC OU",
    gen: /\b(GSC|Gen ?2|Gen ?II)\b/i,
    sources: oldGen("GSC", "/forums/forums/gsc/", 418, [989]),
  },
  {
    tier: "gen1ou",
    label: "RBY OU",
    gen: /\b(RBY|Gen ?1|Gen ?I)\b/i,
    sources: oldGen("RBY", "/forums/forums/gen1/", 417, [976]),
  },
];

export const tierInfo = (tier: string): TierInfo =>
  TIERS.find((t) => t.tier === tier) ?? TIERS[0];

// Formats des replays d'un tier : le sien et ses variantes (tier inconnu : lui seul)
export const formatsOf = (tier: string): Set<string> =>
  new Set([tier, ...(TIERS.find((t) => t.tier === tier)?.formats ?? [])]);

// Toutes les sources d'un tier : les siennes, puis les communes (et les récentes s'il y a lieu).
export const sourcesOf = (tier: string): ForumSource[] => {
  const t = tierInfo(tier);
  return [...t.sources, ...COMMON, ...(t.recent ? RECENT : [])];
};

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
// Tiers nommés dans un titre, sigles des ligues compris (« UUPL XIV », « LCWC V ») ; le topic d'un tournoi
// par équipes, sans tier dans le titre, reste. Clé = format sans la génération (« gen9uu » -> « uu »).
const TIER_NAMES: Record<string, RegExp> = {
  ou: /\bOU\b/i,
  ubers: /\b(Ubers?|UPL)\b/i,
  uu: /\b(UU|UUPL|UUCL|UnderUsed)\b/i,
  ru: /\b(RU|RUPL|RUCL|RUGL|RarelyUsed)\b/i,
  nu: /\b(NU|NUPL|NUCL|NeverUsed)\b/i,
  pu: /\b(PU|PUPL|PUWC)\b/i,
  lc: /\b(LC|Little Cup|LCPL|LCWC|LCBC|LCCL|LCSL)\b/i,
};
// Tiers jamais cherchés
const UNHANDLED =
  /\b(ZU|Doubles|VGC|1v1|2v2|Monotype|Randoms?|Random Battle|Draft League)\b/i;
// « Lower Tiers World Cup » : tournoi de RU, NU, PU et LC
const LOWER_TIERS = /\bLow(?:er)? Tiers?\b/i;
const LOW = ["ru", "nu", "pu", "lc"];
// L'étiquette du topic est-elle gardée par sa source ?
export function keepLabel(src: ForumSource, t: ForumThread): boolean {
  return (
    (!src.titles || src.titles.test(t.title)) &&
    (!src.labels || src.labels.includes(t.label) || /replay/i.test(t.title))
  );
}

// Ce topic peut-il contenir des replays du tier demandé ?
export function isCandidate(
  title: string,
  multiGen: boolean,
  tier: string,
): boolean {
  // « Rosters and Week 1 » : un topic de semaine a des replays, même s'il annonce aussi les équipes
  if (NO_REPLAYS.test(title) && !/replay|\bweek\b|\bround\b/i.test(title))
    return false;
  // « Usage Statistics » seul : pas de replays ; « Replays and Usage » : oui
  if (/\busage\b/i.test(title) && !/replay/i.test(title)) return false;
  // Titre qui ne nomme qu'un autre tier
  const key = tier.replace(/^gen\d/, "");
  const ownTier = TIER_NAMES[key] ?? TIER_NAMES.ou;
  const lower = LOWER_TIERS.test(title);
  const otherTier =
    UNHANDLED.test(title) ||
    (lower && !LOW.includes(key)) ||
    Object.values(TIER_NAMES).some((r) => r !== ownTier && r.test(title));
  const named = ownTier.test(title) || (lower && LOW.includes(key));
  if (otherTier && !named) return false;
  // Forum de toutes générations : un titre qui ne nomme qu'une autre génération est écarté
  if (multiGen) {
    const own = tierInfo(tier).gen;
    const other = TIERS.some((t) => t.gen !== own && t.gen.test(title));
    if (other && !own.test(title)) return false;
  }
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
  String.raw`(?:^|\s+|\s*[-–—:|,]\s*)(?:(?:round|week|day)\s*${NUM}|round robin|teams(?=\W*(?:replays|and|&|$))|(?:grand |losers |winners )?finals?|semi-?finals?|semis?|quarter-?finals?|quarters?|(?:phases? )?finales?|demi-?finales?|quarts? de finale|semi-?fina(?:is|les)|(?:oitavas|quartas|octavos|cuartos)(?= de final)|(?:(?:\S+|${NUM}[ªa]?)\s+)?rodada|(?:(?:primera|segunda|tercera|cuarta|quinta)\s+)?ronda|top \d+|playoffs?|losers|winners|tie-?break(?:er)?s?|replays?|usage|stage|groups?|group stage|qualif(?:iers?|ying)|bracket|swiss|pools?|pairings?|won by|r\d+|w\d+)\b.*$`,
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
  others: T[]; // topics écartés au profit du topic « Replays » (lus s'il paraît incomplet, ou pendant le tournoi)
}

const GAP = 120 * 24 * 3600 * 1000; // au-delà, même nom = autre édition (ex. Last Chance d'une autre année)

// Nom -> clé de comparaison (casse, espaces et ponctuation ignorés)
const nameKey = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9#]+/g, "");

// « Español Premier League V - GRAN » à côté de « Español Premier League V » : même tournoi, quelle que
// soit la langue de l'étape. Un topic dont le nom est celui d'un autre tournoi de la même période, suivi
// de « - », « | » ou « : », le rejoint (sauf nom de moins de 3 lettres : « np: SV UU … »). Du nom le plus long au plus court (« A - B - C » -> « A - B » -> « A »).
function joinSteps<T extends ForumThread>(
  byName: Map<string, { name: string; list: T[] }>,
): void {
  const groups = [...byName].sort(
    (a, b) => b[1].name.length - a[1].name.length,
  );
  for (const [k, { name, list }] of groups) {
    for (const m of [...name.matchAll(/(?:\s+[-–—|]|\s*:)\s+/g)].reverse()) {
      const short = nameKey(name.slice(0, m.index));
      const target = short !== k && short.length > 2 && byName.get(short);
      if (!target) continue;
      const near = (t: T) =>
        target.list.some((x) => Math.abs(x.startedAt - t.startedAt) < GAP);
      const moved = list.filter(near);
      if (!moved.length) continue;
      target.list.push(...moved);
      const rest = list.filter((t) => !moved.includes(t));
      if (rest.length) byName.set(k, { name, list: rest });
      else byName.delete(k);
      break;
    }
  }
}

// Regroupe les topics par tournoi. Dans un forum de toutes générations, si le tournoi a un topic
// « Replays », on ne garde que lui (il reprend les parties de toutes les semaines) ; les autres
// topics sont mis de côté dans « others », pour le cas où le topic Replays serait incomplet.
// Topic des replays d'un tournoi (« SPL XVII - Replays ») ; pas un round qui les exige
// (« Round 4 (Replays Required) », « [REPLAYS MANDATORY] »)
const isReplayTopic = (title: string) =>
  /replay/i.test(title) && !/replays? (required|mandatory)/i.test(title);

export function groupThreads<T extends ForumThread & { multiGen: boolean }>(
  threads: T[],
): TournamentGroup<T>[] {
  const byName = new Map<string, { name: string; list: T[] }>();
  for (const t of threads) {
    const name = tournamentName(t.title);
    const k = nameKey(name);
    if (!k) continue;
    const g = byName.get(k);
    if (g) g.list.push(t);
    else byName.set(k, { name, list: [t] });
  }
  joinSteps(byName);
  const groups: TournamentGroup<T>[] = [];
  for (const [k, { name: base, list }] of byName) {
    list.sort((a, b) => a.startedAt - b.startedAt);
    // Découpage en éditions : un écart de plus de GAP entre deux topics démarre une nouvelle édition
    let cur: T[] = [];
    const flush = () => {
      if (!cur.length) return;
      // Nom du tournoi, pas celui d'une étape ajoutée par joinSteps ; une étape en lettres non latines,
      // ignorée par nameKey, est coupée (« Arabs Premier League - النهائي »)
      const name = (
        cur.map((t) => tournamentName(t.title)).find((n) => nameKey(n) === k) ??
        base
      ).replace(/(?:\s+[-–—|]|\s*:)\s+[^a-z0-9#]+$/i, "");
      const year = new Date(cur[cur.length - 1].startedAt).getFullYear();
      const replayThreads = cur.filter(
        (t) => t.multiGen && isReplayTopic(t.title),
      );
      groups.push({
        key: `${k}-${cur[0].id}`,
        name: hasEdition(name) ? name : `${name} ${year}`,
        year,
        threads: replayThreads.length ? replayThreads : cur,
        others: replayThreads.length
          ? cur.filter((t) => !replayThreads.includes(t))
          : [],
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
