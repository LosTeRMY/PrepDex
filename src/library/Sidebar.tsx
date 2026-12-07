// Barre latérale : marque et thème ; What's new ; All matches et Trash ; joueurs (recherche, tri) ; Export / Import.
// memo : redessinée seulement si ses props changent (pas à chaque changement de page).

import { memo, type ChangeEvent } from "react";
import type { Match, Player } from "../lib/types";
import { exportLibrary, importLibrary } from "./actions";
import { filterPlayers, type PlayerSort } from "./data";
import {
  InboxIcon,
  LibraryIcon,
  SearchIcon,
  SortIcon,
  TrashIcon,
} from "./icons";
import PlayerRow from "./PlayerRow";
import ThemeButton from "./ThemeButton";

// Tri des joueurs : un clic passe au suivant
const SORTS: { value: PlayerSort; label: string }[] = [
  { value: "count", label: "Most matches" },
  { value: "az", label: "A–Z" },
  { value: "recent", label: "Latest match" },
];

interface Props {
  matches: Match[]; // pour l'import (doublons)
  players: Player[];
  search: string;
  sort: PlayerSort;
  selected: string | null; // joueur sélectionné
  inTrash: boolean;
  home: boolean; // écran What's new affiché
  allCount: number;
  trashCount: number;
  onSearch: (q: string) => void;
  onSort: (s: PlayerSort) => void;
  onSelect: (id: string | null) => void; // null = All matches
  onTrash: () => void;
  onHome: () => void;
}

function Sidebar(props: Props) {
  const { players, search, sort, selected, inTrash, allCount, trashCount } =
    props;
  const list = filterPlayers(players, search, sort);
  const i = SORTS.findIndex((s) => s.value === sort);
  const next = SORTS[(i + 1) % SORTS.length];

  async function onImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const n = await importLibrary(file, props.matches);
      alert(`${n} matches imported.`);
    } catch (err) {
      alert(`Import failed: ${(err as Error).message}`);
    }
    e.target.value = ""; // permet de réimporter le même fichier
  }

  return (
    <aside className="sidebar">
      <div className="side-brand">
        <span className="brand">
          <img src="/icons/icon48.png" alt="" />
          Smogtours Watch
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
            (!props.home && selected === null && !inTrash ? " active" : "")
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
                onSelect={props.onSelect}
              />
            </li>
          ))}
          {!list.length && players.length > 0 && (
            <li className="hint pad">No players found.</li>
          )}
        </ul>
      </section>

      {/* Sauvegarde de la bibliothèque (pas encore de place dans les maquettes) */}
      <div className="side-foot">
        <button type="button" className="linkbtn" onClick={exportLibrary}>
          Export
        </button>
        ·
        <label className="btn">
          Import
          <input
            type="file"
            accept="application/json"
            hidden
            onChange={onImport}
          />
        </label>
      </div>
    </aside>
  );
}

export default memo(Sidebar);
