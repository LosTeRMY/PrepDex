// Lecture d'un topic du forum Smogon : titre, nombre de pages et liens de replay postés dedans.
// Les pages se lisent sans compte (on envoie quand même les cookies du navigateur, au cas où).

import { pairingsOf, parsePosts, type Pairing } from "./pairings";
import { replayIdFromInput } from "./protocol";

export const SMOGON_BASE = "https://www.smogon.com";

// Adresse collée -> adresse de base du topic ("…/forums/threads/<nom>.<numéro>/"), ou null.
// Une page ("page-3") ou un message ("#post-…") précis donne quand même le topic entier.
export function threadUrlFromInput(text: string): string | null {
  const m =
    /^(?:https?:\/\/)?(?:www\.)?smogon\.com\/forums\/threads\/([^/?#\s]+)/i.exec(
      text.trim(),
    );
  return m ? `${SMOGON_BASE}/forums/threads/${m[1]}/` : null;
}

const decode = (s: string) =>
  s
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

export interface ThreadPage {
  title: string;
  lastPage: number;
  replayIds: string[]; // dans l'ordre d'apparition, sans doublons
}

// Analyse le HTML d'une page de topic.
export function parseThreadPage(html: string, threadUrl: string): ThreadPage {
  const h1 =
    /<h1[^>]*class="[^"]*p-title-value[^"]*"[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const title = h1
    ? decode(
        h1[1]
          // Étiquette de la section (« Tournaments »…) : pas dans le titre
          .replace(/<span[^>]*class="label[^"]*"[^>]*>[\s\S]*?<\/span>/gi, " ")
          .replace(/<[^>]*>/g, " "),
      )
        .replace(/\s+/g, " ")
        .trim()
    : "";

  // Dernière page : le plus grand « page-N » des liens vers ce topic (barre de pages).
  const path = new URL(threadUrl).pathname.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
  let lastPage = 1;
  for (const m of html.matchAll(new RegExp(`${path}page-(\\d+)`, "g")))
    lastPage = Math.max(lastPage, Number(m[1]));

  const ids = new Set<string>();
  for (const m of html.matchAll(
    /replay\.pokemonshowdown\.com\/([a-z0-9]+-[a-z0-9-]+)/gi,
  )) {
    const id = replayIdFromInput(m[1]);
    // Un vrai replay finit par son numéro (exemples du type « smogtours-gen4ou-xxxxxx » ignorés)
    if (id && REPLAY_ID.test(id)) ids.add(id);
  }
  return { title, lastPage, replayIds: [...ids] };
}

// ID de replay : [serveur-]format-numéro, plus un suffixe « …pw » pour les replays privés.
const REPLAY_ID = /^(?:[a-z0-9]+-)?([a-z0-9]+)-\d+(?:-[a-z0-9]+pw)?$/;

// Format d'un replay depuis son ID, quel que soit le serveur :
// "smogtours-gen4ou-123" et "gen4ou-123-abcpw" -> "gen4ou" ; "" si l'ID n'a pas cette forme.
export function formatOfReplayId(id: string): string {
  return REPLAY_ID.exec(id)?.[1] ?? "";
}

export interface ThreadReplays {
  title: string;
  pages: number;
  replayIds: string[];
  pairings: Pairing[]; // qui joue contre qui, pour les replays où le thread le dit
}

// Smogon affiche parfois « Checking your browser… » au lieu de la page : la vérification se fait
// dans un vrai onglet (cookie forum_gate valable 7 jours), on ne la contourne pas. Seules les pages
// de threads sont vérifiées (jamais l'accueil du forum ni les listes de sujets) : on garde l'adresse
// bloquée (url), que le bouton « Open Smogon » ouvre pour que la vérification ait lieu.
export class SmogonCheckError extends Error {
  constructor(readonly url: string) {
    super("Smogon wants to check your browser");
  }
}

// Télécharge une page de Smogon ; url = adresse finale (Smogon redirige « /forums/forums/944/ » vers son nom).
export async function fetchSmogon(
  url: string,
): Promise<{ html: string; url: string }> {
  const r = await fetch(url, { credentials: "include" });
  if (!r.ok) throw new Error(`Smogon answered ${r.status}`);
  const html = await r.text();
  if (html.includes("forum_gate=")) throw new SmogonCheckError(url);
  return { html, url: r.url || url };
}

const fetchPage = async (url: string) => (await fetchSmogon(url)).html;

// Lit toutes les pages du topic, une par une, et renvoie ses replays (tous formats, sans doublons).
export async function fetchThreadReplays(
  threadUrl: string,
  onProgress: (page: number, pages: number) => void = () => {},
): Promise<ThreadReplays> {
  onProgress(1, 1);
  // Adresse finale : « /threads/3792004/ » redirige vers « /threads/<nom>.3792004/ », où sont les liens de pages
  const res = await fetchSmogon(threadUrl);
  threadUrl = threadUrlFromInput(res.url) ?? threadUrl;
  const first = parseThreadPage(res.html, threadUrl);
  const ids = new Set(first.replayIds);
  const posts = parsePosts(res.html);
  for (let p = 2; p <= first.lastPage; p++) {
    onProgress(p, first.lastPage);
    const html = await fetchPage(`${threadUrl}page-${p}`);
    parseThreadPage(html, threadUrl).replayIds.forEach((id) => ids.add(id));
    posts.push(...parsePosts(html));
  }
  return {
    title: first.title,
    pages: first.lastPage,
    replayIds: [...ids],
    pairings: pairingsOf(posts),
  };
}
