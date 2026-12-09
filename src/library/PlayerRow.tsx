// Une ligne de la liste des joueurs : initiale (★ pour un favori), nom, nombre de matchs.

import type { Player } from "../lib/types";
import { StarIcon } from "./icons";

interface Props {
  player: Player;
  active: boolean;
  favorite: boolean;
  onSelect: (id: string) => void;
}

export default function PlayerRow({
  player,
  active,
  favorite,
  onSelect,
}: Props) {
  return (
    <button
      type="button"
      className={"nav-item" + (active ? " active" : "")}
      onClick={() => onSelect(player.id)}>
      <span className={"initial" + (favorite ? " fav" : "")}>
        {favorite ? <StarIcon /> : ([...player.name][0]?.toUpperCase() ?? "?")}
      </span>
      <span className="name">{player.name}</span>
      <span className="count">{player.count}</span>
    </button>
  );
}
