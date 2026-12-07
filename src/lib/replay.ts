// Récupération d'un replay, partagée par le service worker (fin de match) et la bibliothèque (ajout manuel).

import { extractAvatars } from "./avatar";
import { REPLAY_BASE, parseReplay } from "./protocol";
import { extractTeams } from "./team";
import type { Match } from "./types";

// Le replay n'existe pas (réponse 404 : jamais sauvegardé, expiré ou supprimé), par opposition à une
// erreur réseau ou un délai dépassé, après lesquels il peut encore être retenté.
export class ReplayGoneError extends Error {}

const TIMEOUT_MS = 15_000; // un serveur muet ne doit pas bloquer la file d'attente

// Télécharge et lit le replay <id> ("smogtours-gen4ou-123", "gen9ou-456"…).
// Renvoie les champs à enregistrer dans la fiche (status "saved"), équipes et avatars compris :
// le log n'est pas gardé, on en extrait tout de suite ce qui servira au scouting.
// Lève une erreur si le replay n'existe pas (encore), en cas de délai dépassé ou d'erreur réseau.
export async function fetchReplay(id: string): Promise<Partial<Match>> {
  const res = await fetch(`${REPLAY_BASE}/${id}.json`, {
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) throw new ReplayGoneError("replay not found (404)");
  if (!res.ok) throw new Error(`replay not found (${res.status})`);
  const data = await res.json();
  const r = parseReplay(data);
  const log = String(data?.log ?? "");
  return {
    ...r,
    teams: extractTeams(log),
    avatars: extractAvatars(log),
    startedAt: r.startedAt ?? undefined,
    format: r.format ?? undefined,
    replayUrl: `${REPLAY_BASE}/${id}`,
    status: "saved",
  };
}
