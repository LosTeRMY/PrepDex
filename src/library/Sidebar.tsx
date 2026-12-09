// Barre latérale : marque et thème ; What's new ; All matches et Trash ; joueurs (recherche, tri) ; Settings en pied.
// memo : redessinée seulement si ses props changent (pas à chaque changement de page).

import { memo } from "react";
import type { Player } from "../lib/types";
import { filterPlayers, type PlayerSort } from "./data";
import {
  InboxIcon,
  LibraryIcon,
  SearchIcon,
  SettingsIcon,
  SortIcon,
  TrashIcon,
} from "./icons";
import PlayerRow from "./PlayerRow";
import { useStorage } from "../shared/storage";
import { FAVORITES_KEY, hasAny } from "../shared/players";
import ThemeButton from "./ThemeButton";

// Tri des joueurs : un clic passe au suivant
const SORTS: { value: PlayerSort; label: string }[] = [
  { value: "recent", label: "Latest match" },
  { value: "count", label: "Most matches" },
];

interface Props {
  players: Player[];
  search: string;
  sort: PlayerSort;
  selected: string | null; // joueur sélectionné
  inTrash: boolean;
  home: boolean; // écran What's new affiché
  settings: boolean; // page Settings affichée
  allCount: number;
  trashCount: number;
  onSearch: (q: string) => void;
  onSort: (s: PlayerSort) => void;
  onSelect: (id: string | null) => void; // null = All matches
  onTrash: () => void;
  onHome: () => void;
  onSettings: () => void;
}

function Sidebar(props: Props) {
  const { players, search, sort, selected, inTrash, allCount, trashCount } =
    props;
  const favorites = useStorage<string[]>(FAVORITES_KEY, []); // ★ à la place de l'initiale
  // Favoris en tête, chaque groupe dans l'ordre du tri choisi (sort stable)
  const list = filterPlayers(players, search, sort).sort(
    (a, b) =>
      Number(hasAny(favorites, b.accounts)) -
      Number(hasAny(favorites, a.accounts)),
  );
  const i = SORTS.findIndex((s) => s.value === sort);
  const next = SORTS[(i + 1) % SORTS.length];

  return (
    <aside className="sidebar">
      <div className="side-brand">
        <span className="brand">
          <img src="/icons/logo.svg" alt="" />
          PrepDex
        </span>
        <ThemeButton className="side-icon" />
      </div>

      <nav className="side-nav">
        <button
          type="button"
          className={"nav-item" + (props.home ? " active" : "")}
          onClick={props.onHome}>
          <InboxIcon />
          <span className="name">What's new</span>
        </button>
        <span className="side-label">Library</span>
        <button
          type="button"
          className={
            "nav-item" +
            (!props.home && !props.settings && selected === null && !inTrash
              ? " active"
              : "")
          }
          onClick={() => props.onSelect(null)}>
          <LibraryIcon />
          <span className="name">All matches</span>
          <span className="count">{allCount}</span>
        </button>
        <button
          type="button"
          className={"nav-item" + (inTrash ? " active" : "")}
          onClick={props.onTrash}>
          <TrashIcon />
          <span className="name">Trash</span>
          <span className="count">{trashCount}</span>
        </button>
      </nav>

      <section className="side-players">
        <div className="side-players-head">
          <span className="side-label">Players</span>
          <button
            type="button"
            className="sort-btn"
            title={`Sort by: ${next.label}`}
            onClick={() => props.onSort(next.value)}>
            <SortIcon />
            {SORTS[i]?.label}
          </button>
        </div>
        <div className="search-box">
          <SearchIcon />
          <input
            type="search"
            placeholder="Filter players…"
            autoComplete="off"
            value={search}
            onChange={(e) => props.onSearch(e.target.value)}
          />
        </div>
        <ul className="player-list">
          {list.map((p) => (
            <li key={p.id}>
              <PlayerRow
                player={p}
                active={p.id === selected}
                favorite={hasAny(favorites, p.accounts)}
                onSelect={props.onSelect}
              />
            </li>
          ))}
          {!list.length && players.length > 0 && (
            <li className="hint pad">No players found.</li>
          )}
        </ul>
      </section>

      {/* Réglages : notifications, joueurs suivis, export / import */}
      <div className="side-foot">
        <button
          type="button"
          className={"nav-item" + (props.settings ? " active" : "")}
          onClick={props.onSettings}>
          <SettingsIcon />
          <span className="name">Settings</span>
        </button>
      </div>
    </aside>
  );
}

export default memo(Sidebar);
