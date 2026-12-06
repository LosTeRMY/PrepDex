// Une ligne de la liste des joueurs : initiale, nom, nombre de matchs.

import type { Player } from "../lib/types";

interface Props {
  player: Player;
  active: boolean;
  onSelect: (id: string) => void;
}

export default function PlayerRow({ player, active, onSelect }: Props) {
  return (
    <button
      type="button"
      className={"nav-item" + (active ? " active" : "")}
      onClick={() => onSelect(player.id)}>
      <span className="initial">
        {[...player.name][0]?.toUpperCase() ?? "?"}
      </span>
      <span className="name">{player.name}</span>
      <span className="count">{player.count}</span>
    </button>
  );
}
