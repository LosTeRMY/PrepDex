// Types partagés : une fiche de match telle qu'enregistrée dans IndexedDB (lib/db.js).

import type { MatchAvatars } from "./avatar";
import type { MatchTeams } from "./team";

export type MatchStatus = "live" | "ended" | "saved" | "missing";

export interface Match {
  roomid: string; // "battle-gen4ou-123456" (clé) ; "replay-<id>" pour un replay hors smogtours ajouté à la main
  ids: string[]; // pseudos normalisés (filtre par joueur)
  format?: string | null; // "gen4ou"
  p1?: string | null;
  p2?: string | null;
  status?: MatchStatus;
  startedAt?: number | null;
  endedAt?: number | null;
  winner?: string | null;
  tie?: boolean;
  forfeit?: boolean;
  replayUrl?: string;
  deletedAt?: number | null; // en corbeille si renseigné
  event?: string | null; // événement (ex. "DPP WCUP 2026"), facultatif
  teams?: MatchTeams | null; // équipes révélées dans le replay (lib/team.ts) ; absent = pas encore extraites
  avatars?: MatchAvatars; // avatars Showdown des joueurs (lib/avatar.ts) ; absent = replay pas encore relu
}

// Regroupement de comptes (table « players ») : un même joueur sous plusieurs pseudos.
// Le nom est une étiquette libre ; seule la liste des comptes relie les matchs.
export interface PlayerGroup {
  id: string; // "g-<uuid>"
  name: string;
  accounts: string[]; // pseudos normalisés ; un compte n'appartient qu'à un regroupement
  // Ajoutés en mémoire par withAutoLinks (library/alts.ts), jamais enregistrés dans la base :
  auto?: string[]; // ceux de accounts qui sont liés automatiquement
  virtual?: boolean; // regroupement qui n'existe que par ses liens automatiques (id = un de ses comptes)
}

// Un joueur, agrégé à partir des matchs (et des regroupements).
export interface Player {
  id: string; // pseudo normalisé, ou id du regroupement
  name: string; // nom du regroupement, sinon dernier pseudo vu
  accounts: string[]; // pseudos normalisés du joueur
  grouped: boolean; // true si id est celui d'un regroupement enregistré
  auto?: string[]; // comptes liés automatiquement (alts détectés)
  count: number;
  w: number;
  l: number;
  last: number; // date du dernier match
}
