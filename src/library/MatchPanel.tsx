// Partie droite : titre (joueur / All matches / Trash), filtres, tableau, pagination.

import { useRef } from "react";
import type { Match, Player } from "../lib/types";
import CopyLinksButton from "./CopyLinksButton";
import {
  matchCount,
  PAGE_SIZE,
  paginate,
  recordOf,
  type MatchSort,
} from "./data";
import MatchRow, { type View } from "./MatchRow";
import { PlusIcon } from "./icons";
import Pager from "./Pager";
import PlayerAvatar from "./PlayerAvatar";
import PlayerAccounts from "./PlayerAccounts";
import TierEventFilters from "./TierEventFilters";

const HEADS: Record<View, string[]> = {
  all: ["Date", "Tier", "Player 1", "Player 2", "Replay"],
  player: ["Date", "Tier", "Opponent", "Event", "Replay"],
  trash: ["Date", "Tier", "Player 1", "Player 2", ""],
};

interface Props {
  view: View;
  player: Player | null; // joueur sélectionné (vue player)
  avatar: string | null; // son avatar Showdown (lib/avatar.ts), null = inconnu
  players: Player[]; // tous les joueurs (suggestions de « Link to player »)
  list: Match[]; // matchs filtrés et triés, toutes pages confondues
  tiers: string[];
  tier: string;
  sort: MatchSort;
  events: string[]; // événements de la vue (menu « All events »)
  event: string; // événement choisi, "" = aucun
  onEvent: (e: string) => void;
  onScout: () => void; // ouvre l'écran Scouting (vue joueur)
  onAdd: () => void; // ouvre la fenêtre « Add replays »
  page: number;
  onTier: (t: string) => void;
  onSort: (s: MatchSort) => void;
  onPage: (n: number) => void;
  onSelectPlayer: (id: string) => void;
  onDelete: (roomid: string) => void;
  onRestore: (roomid: string) => void;
}

export default function MatchPanel(props: Props) {
  const { view, player, list } = props;
  const tableRef = useRef<HTMLDivElement>(null); // pour remonter en haut du tableau au changement de page
  const pg = paginate(list, props.page);

  let title = "All matches";
  let record = matchCount(list.length);
  if (view === "trash") {
    title = "Trash";
    record = `${matchCount(list.length)} · emptied when the library closes`;
  } else if (view === "player" && player) {
    const r = recordOf(player);
    title = player.name;
    record = `${matchCount(player.count)} · ${r.w} W – ${r.l} L${r.total ? ` (${r.pct}%)` : ""}`;
  }

  function goTo(n: number) {
    props.onPage(n);
    if (tableRef.current) tableRef.current.scrollTop = 0;
  }

  // « Showing 1–15 of 7022 »
  const first = list.length ? (pg.page - 1) * PAGE_SIZE + 1 : 0;
  const last = Math.min(pg.page * PAGE_SIZE, list.length);

  return (
    <section className="detail">
      {/* En-tête : titre et bilan, actions principales */}
      <header className="page-head">
        <div className="page-title">
          {view === "player" && player && (
            <PlayerAvatar avatar={props.avatar} />
          )}
          <div>
            <div className="title-line">
              <h1>{title}</h1>
              <span className="meta">{record}</span>
            </div>
            {view === "player" && player && (
              <PlayerAccounts
                player={player}
                players={props.players}
                onSelectPlayer={props.onSelectPlayer}
              />
            )}
          </div>
        </div>
        <div className="page-actions">
          {view === "player" && (
            <button type="button" onClick={props.onScout}>
              Scouting
            </button>
          )}
          {view !== "trash" && (
            <button type="button" className="primary" onClick={props.onAdd}>
              <PlusIcon />
              Add replays
            </button>
          )}
        </div>
      </header>

      {/* Barre de filtres : tier, événement, tri ; à droite, position dans la liste et copie des liens */}
      <div className="toolbar">
        <div className="toolbar-group">
          <TierEventFilters {...props} />
          <label className="filter">
            <span>Sort</span>
            <select
              value={props.sort}
              onChange={(e) => props.onSort(e.target.value as MatchSort)}>
              <option value="date">Newest first</option>
              <option value="opp">Opponent</option>
              <option value="tier">Tier</option>
            </select>
          </label>
        </div>
        <div className="toolbar-group">
          {list.length > 0 && (
            <span className="meta num">
              Showing {first}–{last} of {list.length}
            </span>
          )}
          {view !== "trash" && (
            <>
              <CopyLinksButton list={pg.rows} scope="page" />
              <CopyLinksButton list={list} scope="all" />
            </>
          )}
        </div>
      </div>

      {/* Tableau des matchs, pagination, message vide */}
      <div className="table-wrap" ref={tableRef}>
        <table>
          <thead>
            <tr>
              {HEADS[view].map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((m) => (
              <MatchRow
                key={m.roomid}
                m={m}
                view={view}
                accounts={player?.accounts ?? null}
                onSelectPlayer={props.onSelectPlayer}
                onDelete={props.onDelete}
                onRestore={props.onRestore}
              />
            ))}
          </tbody>
        </table>
        <Pager page={pg.page} pages={pg.pages} onPage={goTo} />
        {!list.length && (
          <p className="empty">
            {view === "trash"
              ? "Trash is empty."
              : "No matches yet. They will appear here as soon as a match in one of your tiers starts."}
          </p>
        )}
      </div>
    </section>
  );
}
