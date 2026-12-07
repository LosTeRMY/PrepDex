// Type d'une attaque (ex. "Hydro Pump" -> "water"), depuis move-types.json généré par `npm run sprites`.
// Sert à colorer la barre de fréquence des attaques (page Pokémon). null si l'attaque est inconnue.

import moveTypes from "./move-types.json";
import { toID } from "./protocol";

const types = moveTypes as Record<string, string>;

export function moveType(move: string): string | null {
  return types[toID(move)]?.toLowerCase() ?? null;
}
