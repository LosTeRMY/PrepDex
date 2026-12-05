// Mini-icônes des Pokémon (celles du teambuilder Showdown), depuis notre banque locale :
// une planche (public/sprites/pokemonicons-sheet.png) et l'index espèce -> case (icon-index.json).
// Les deux sont générés par `npm run sprites` (scripts/fetch-sprites.mjs).

import iconIndex from "./icon-index.json";
import { toID } from "./protocol";

export const ICON_SHEET = "/sprites/pokemonicons-sheet.png";
export const ICON_W = 40;
export const ICON_H = 30;
const PER_ROW = 12;

const index = iconIndex as Record<string, number>;

// Numéro de case d'une espèce ("Landorus-Therian", "Urshifu-*"…) ; forme inconnue : espèce de base ; sinon 0.
export function iconNum(species: string): number {
  return index[toID(species)] ?? index[toID(species.split("-")[0])] ?? 0;
}

// Position de l'icône dans la planche, en pixels.
export function iconPosition(species: string): { x: number; y: number } {
  const n = iconNum(species);
  return { x: (n % PER_ROW) * ICON_W, y: Math.floor(n / PER_ROW) * ICON_H };
}
