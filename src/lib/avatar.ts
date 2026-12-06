// Avatars des dresseurs Showdown : lus dans le log du replay (ligne `|player|p1|Pseudo|avatar|elo`),
// affichés depuis la banque locale `public/sprites/trainers/` (générée par `npm run avatars`).
// Seuls les avatars personnalisés (« #nom ») sont chargés depuis Showdown (mis en cache par le navigateur).
// Même résolution que le client Showdown (battle-dex.js, resolveAvatar).

import numbers from "./avatar-numbers.json";
import { toID } from "./protocol";

export interface MatchAvatars {
  p1: string | null;
  p2: string | null;
}

export const DEFAULT_AVATAR = "/sprites/trainers/unknown.png";

// Avatar de chaque côté : le premier non vide (une reconnexion répète la ligne, parfois sans avatar).
export function extractAvatars(log: string): MatchAvatars {
  const out: MatchAvatars = { p1: null, p2: null };
  for (const [, side, avatar] of log.matchAll(
    /^\|player\|(p[12])\|[^|\n]*\|([^|\n]*)/gm,
  )) {
    const key = side as "p1" | "p2";
    if (!out[key] && avatar.trim()) out[key] = avatar.trim();
  }
  return out;
}

// Adresse de l'image d'un avatar.
export function avatarSrc(avatar: string | null | undefined): string {
  let a = (avatar ?? "").trim();
  // Propriétés propres seulement (« constructor » ne doit pas être pris pour un numéro d'avatar)
  if (Object.prototype.hasOwnProperty.call(numbers, a))
    a = (numbers as Record<string, string>)[a];
  if (a.startsWith("#")) {
    const id = toID(a.slice(1));
    return id
      ? `https://play.pokemonshowdown.com/sprites/trainers-custom/${id}.png`
      : DEFAULT_AVATAR;
  }
  // Vide, ou avatar hébergé par un serveur précis (« nom.png ») : avatar par défaut.
  if (!/^[\w-]+$/.test(a)) return DEFAULT_AVATAR;
  return `/sprites/trainers/${a}.png`;
}
