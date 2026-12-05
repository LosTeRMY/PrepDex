// Mini-icône d'un Pokémon : une case de la planche locale (lib/icons.ts).
// Espèce vide ou inconnue : case 0, le « ? » de MissingNo (membre non révélé).

import { ICON_H, ICON_SHEET, ICON_W, iconPosition } from "../lib/icons";

export default function PokeIcon({
  species,
  title = species,
}: {
  species: string;
  title?: string;
}) {
  const { x, y } = iconPosition(species);
  return (
    <span
      className="poke-icon"
      title={title}
      style={{
        width: ICON_W,
        height: ICON_H,
        background: `url(${ICON_SHEET}) no-repeat -${x}px -${y}px`,
      }}
    />
  );
}
