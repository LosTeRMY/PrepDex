// Icône d'un objet : une case de la planche locale (lib/icons.ts). Objet inconnu : rien.

import { ITEM_SHEET, ITEM_SIZE, itemPosition } from "../lib/icons";

export default function ItemIcon({ item }: { item: string }) {
  const pos = itemPosition(item);
  if (!pos) return null;
  return (
    <span
      className="item-icon"
      style={{
        width: ITEM_SIZE,
        height: ITEM_SIZE,
        background: `url(${ITEM_SHEET}) no-repeat -${pos.x}px -${pos.y}px`,
      }}
    />
  );
}
