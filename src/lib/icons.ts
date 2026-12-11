// Mini-icônes des Pokémon (celles du teambuilder Showdown), depuis notre banque locale :
// une planche (public/sprites/pokemonicons-sheet.png) et l'index espèce -> case (icon-index.json).
// Les deux sont générés par `npm run sprites` (scripts/fetch-sprites.mjs).

import iconIndex from "./icon-index.json";
import itemIndex from "./item-index.json";
import { toID } from "./protocol";

export const ICON_SHEET = "/sprites/pokemonicons-sheet.png";
export const ICON_W = 40;
export const ICON_H = 30;
const PER_ROW = 12;

const index = iconIndex as Record<string, number>;

// Noms propres à l'app, affichés avec l'icône d'une vraie forme (Rotom-Appliance : regroupement gen 4, library/scout.ts).
const SAME_ICON: Record<string, string> = { rotomappliance: "rotomwash" };

// Numéro de case d'une espèce ("Landorus-Therian", "Urshifu-*"…) ; forme inconnue : espèce de base ; sinon 0.
export function iconNum(species: string): number {
  const id = toID(species);
  return index[SAME_ICON[id] ?? id] ?? index[toID(species.split("-")[0])] ?? 0;
}

// Position de l'icône dans la planche, en pixels.
export function iconPosition(species: string): { x: number; y: number } {
  const n = iconNum(species);
  return { x: (n % PER_ROW) * ICON_W, y: Math.floor(n / PER_ROW) * ICON_H };
}

// Icônes d'objets (celles de Showdown), depuis notre banque locale : planche public/sprites/itemicons-sheet.png
// et index objet -> case (item-index.json), générés par `npm run sprites` (scripts/fetch-item-icons.mjs).

export const ITEM_SHEET = "/sprites/itemicons-sheet.png";
export const ITEM_SIZE = 24;
const ITEMS_PER_ROW = 16;
const items = itemIndex as Record<string, number>;

// Position de l'icône d'un objet dans la planche, en pixels ; objet inconnu : null.
export function itemPosition(item: string): { x: number; y: number } | null {
  const n = items[toID(item)];
  if (n === undefined) return null;
  return {
    x: (n % ITEMS_PER_ROW) * ITEM_SIZE,
    y: Math.floor(n / ITEMS_PER_ROW) * ITEM_SIZE,
  };
}
