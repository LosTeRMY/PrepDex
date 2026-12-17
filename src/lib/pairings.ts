// Pairings d'un thread Smogon : qui joue contre qui (pseudos Smogon) à côté de chaque lien de replay.
// Formes reconnues : le pairing est le texte du lien, ou il précède les liens (même ligne ou lignes du dessus).
// Servent à reconnaître les alts (library/alts.ts).

import { replayIdFromInput, toID } from "./protocol";

export interface Pairing {
  replayId: string;
  a: string; // pseudos Smogon, tels qu'écrits dans le thread
  b: string;
  fromAuthor?: boolean; // déduit de l'auteur du message (preuve plus faible)
  thread?: string; // numéro du thread
}

type Players = Pick<Pairing, "a" | "b">;

export interface Post {
  author: string;
  named: Players[]; // tous les pairings écrits dans le message, avec ou sans lien
  links: { replayId: string; players: Players | null }[];
}

const TIER =
  "(?:SV|SS|SM|USUM|ORAS|XY|BW|DPP|ADV|GSC|RBY|OU|UU|RU|NU|PU|LC|Ubers|Bo\\d|Tiebreak(?:er)?|Game \\d|G\\d)";
const LEADING_TIERS = new RegExp(
  `^(?:[([]?${TIER}[)\\]]?[\\s:•|-]+)+(?=\\S)`,
  "i",
);
// « won in 2 vs X », « ggs vs X »… : une phrase, pas un pairing
const SENTENCE =
  /^(?:i |we )?(?:won|win|lost|lose|beat|ggs?|easy|good|great|played|game)\b/i;
const MAX_NAME = 26; // au-delà, c'est une phrase

const trimName = (s: string) =>
  s
    .replace(/\((?:Draft|Team) ?\d?\)/gi, "")
    .replace(/\s*[-–—:|{(/]*\s*$/, "")
    .trim();

// « DPP OU Bo3: [LL] Emeral 2 vs. 1 [PE] Spl4sh » -> { a: "Emeral", b: "Spl4sh" }, ou null.
export function parsePairing(text: string): Players | null {
  const s = text
    .replace(/\[[^\]]{1,8}\]/g, " ") // tags d'équipe
    .replace(/\s+/g, " ")
    .trim();
  const m = /^(.*?)\s+vs?\.?\s+(.*)$/i.exec(s);
  if (!m) return null;
  const a = trimName(
    m[1]
      .replace(/^.*:\s+(?=\S)/, "")
      .replace(LEADING_TIERS, "")
      .replace(/\s+\(?\d\)?$/, ""), // score
  );
  const b = trimName(
    m[2]
      .replace(/\s+[-–|]\s.*$|\s+https?:.*$/, "")
      .replace(/[\s:(–-]+(?:replays?|(?:also )?won)\b.*$/i, "") // « … Janik Replay », « … Janik won »
      .replace(/[\s:(–-]+(?:G|Game )\d\)?$/i, "") // « … Janik: G1 »
      .replace(/^\(?\d\)?\s+/, "")
      .replace(/\s+\(?\d(?:\s*-\s*\d)?\)?$/, ""),
  );
  if (SENTENCE.test(a) || a.length > MAX_NAME || b.length > MAX_NAME)
    return null;
  return toID(a) && toID(b) ? { a, b } : null;
}

const decode = (s: string) =>
  s
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#8203;/g, "")
    .replace(/&amp;/g, "&");

// Un lien de replay devient « texte \u0001id\u0002 » : il reste repérable une fois les balises retirées.
const LINK =
  /<a [^>]*href="[^"]*(replay\.pokemonshowdown\.com\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;

function toLines(body: string): string[] {
  const text = body
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "\n") // citations : écrites par un autre
    .replace(LINK, (_, url: string, label: string) => {
      const id = replayIdFromInput(decode(url));
      const shown = label.replace(/<[^>]*>/g, "").replace(/https?:\S+/g, "");
      return id && /-\d+(?:-[a-z0-9]+pw)?$/.test(id)
        ? ` ${shown} \u0001${id}\u0002 `
        : ` ${shown} `;
    })
    .replace(/<(?:br|\/div|\/p|\/li|\/tr|\/td|\/h\d|\/button)[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return decode(text)
    .split("\n")
    .map((l) => l.replace(/[\s\u200b]+/g, " ").trim())
    .filter(Boolean);
}

function parseBody(body: string): Omit<Post, "author"> {
  const named: Players[] = [];
  const links: Post["links"] = [];
  let current: Players | null = null; // vaut pour les liens suivants, jusqu'à une autre ligne de texte
  for (const line of toLines(body))
    for (const part of line.split(/(?<=\u0002)/)) {
      const [before, link] = part.split("\u0001");
      const text = before.replace(/^[\s/,|-]+/, "").trim();
      const players = parsePairing(text);
      if (players) named.push((current = players));
      else if (!link && text) current = null;
      if (link) links.push({ replayId: link.slice(0, -1), players: current });
    }
  return { named, links };
}

// Messages d'une page de thread (HTML XenForo).
export function parsePosts(html: string): Post[] {
  return html
    .split(/<article class="message js-post/)
    .slice(1)
    .map((article) => {
      const author =
        /class="username[^>]*>(?:<[^>]*>)*([^<]+)/.exec(article)?.[1] ?? "";
      const body = (article.split('class="bbWrapper">')[1] ?? "").split(
        /<div class="js-selectToQuoteEnd"|<footer/,
      )[0];
      return { author: decode(author).trim(), ...parseBody(body) };
    });
}

// Pairings de tout le thread. Un replay posté sans pairing est attribué à celui de l'auteur
// du message, seulement si l'auteur n'a qu'un adversaire dans ce thread.
export function pairingsOf(posts: Post[]): Pairing[] {
  const out = new Map<string, Pairing>();
  for (const p of posts)
    for (const { replayId, players } of p.links)
      if (players && !out.has(replayId))
        out.set(replayId, { replayId, ...players });

  const named = posts.flatMap((p) => p.named);
  for (const p of posts) {
    const me = toID(p.author);
    if (!me || !p.links.length) continue;
    const mine = new Map<string, Players>();
    for (const n of named) {
      if (toID(n.a) === me) mine.set(toID(n.b), n);
      else if (toID(n.b) === me) mine.set(toID(n.a), n);
    }
    if (mine.size !== 1) continue;
    const [players] = mine.values();
    for (const { replayId } of p.links)
      if (!out.has(replayId))
        out.set(replayId, { replayId, ...players, fromAuthor: true });
  }
  return [...out.values()];
}
