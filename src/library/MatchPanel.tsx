// Partie droite : titre (joueur / All matches / Trash), filtres, tableau, pagination.

import { useEffect, useRef, useState } from "react";
import { setDeleted } from "./actions";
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
import { MoveIcon, PlusIcon, RestoreIcon, TrashIcon } from "./icons";
import MoveToEventDialog from "./MoveToEventDialog";
import Pager from "./Pager";
import PlayerAvatar from "./PlayerAvatar";
import PlayerAccounts from "./PlayerAccounts";
import TierEventFilters from "./TierEventFilters";

// Après la colonne de la case à cocher
const HEADS: Record<View, string[]> = {
  all: ["Date", "Tier", "Player 1", "Player 2", "Event", ""],
  player: ["Date", "Tier", "Opponent", "Event", ""],
  trash: ["Date", "Tier", "Player 1", "Player 2", "Event"],
};

// Au-delà, la suppression groupée demande confirmation
const CONFIRM_DELETE = PAGE_SIZE;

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
  onOpen: (m: Match) => void; // ouvre le replay dans le lecteur
  hidden: boolean; // lecteur ouvert par-dessus
}

export default function MatchPanel(props: Props) {
  const { view, player, list } = props;
  const tableRef = useRef<HTMLDivElement>(null); // pour remonter en haut du tableau au changement de page
  const pg = paginate(list, props.page);

  // Sélection (actions groupées) : cases cochées, ou toute la liste filtrée (« Select all N matching »).
  // Vidée quand on change de vue ou de filtre.
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [moving, setMoving] = useState(false); // fenêtre « Move to event »
  const scope = `${view}|${player?.id ?? ""}|${props.tier}|${props.event}`;
  useEffect(() => clearSelection(), [scope]);

  function clearSelection() {
    setChecked(new Set());
    setAllMatching(false);
  }
  function toggle(roomid: string) {
    const next = new Set(allMatching ? list.map((m) => m.roomid) : checked);
    if (next.has(roomid)) next.delete(roomid);
    else next.add(roomid);
    setChecked(next);
    setAllMatching(false);
  }
  const isChecked = (roomid: string) => allMatching || checked.has(roomid);
  const targets = allMatching
    ? list.map((m) => m.roomid)
    : list.filter((m) => checked.has(m.roomid)).map((m) => m.roomid);

  // Case de l'en-tête : coche ou décoche toute la page affichée
  const pageIds = pg.rows.map((m) => m.roomid);
  const pageAll = pageIds.length > 0 && pageIds.every(isChecked);
  const pageSome = pageIds.some(isChecked);
  const headBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (headBox.current) headBox.current.indeterminate = pageSome && !pageAll;
  }, [pageSome, pageAll]);
  function togglePage() {
    if (pageAll) clearSelection();
    else setChecked(new Set([...checked, ...pageIds]));
  }

  async function onDelete() {
    if (
      targets.length > CONFIRM_DELETE &&
      !confirm(
        `Move ${matchCount(targets.length)} to the trash? The trash is emptied when the library closes.`,
      )
    )
      return;
    await setDeleted(targets, Date.now());
    clearSelection();
  }
  async function onRestore() {
    await setDeleted(targets, null);
    clearSelection();
  }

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
    <section className="detail" hidden={props.hidden}>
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

      {/* Toute la page cochée : proposer d'étendre la sélection à toute la liste filtrée */}
      {pageAll && list.length > pageIds.length && (
        <div className="select-banner">
          {allMatching ? (
            <>
              All {list.length} matches are selected.
              <button type="button" className="link" onClick={clearSelection}>
                Clear selection
              </button>
            </>
          ) : (
            <>
              All {pageIds.length} matches on this page are selected.
              <button
                type="button"
                className="link"
                onClick={() => setAllMatching(true)}>
                Select all {list.length} matching
              </button>
            </>
          )}
        </div>
      )}

      {/* Tableau des matchs, pagination, message vide */}
      <div className="table-wrap" ref={tableRef}>
        <table>
          <thead>
            <tr>
              <th className="check">
                <input
                  ref={headBox}
                  type="checkbox"
                  checked={pageAll}
                  onChange={togglePage}
                  disabled={!pageIds.length}
                  aria-label="Select this page"
                />
              </th>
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
                selected={isChecked(m.roomid)}
                onToggle={toggle}
                onOpen={props.onOpen}
                onSelectPlayer={props.onSelectPlayer}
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

      {/* Barre des actions groupées, flottante en bas tant qu'il y a une sélection */}
      {targets.length > 0 && (
        <div className="bulk-bar">
          <span className="bulk-count">{targets.length} selected</span>
          {view === "trash" ? (
            <button type="button" onClick={onRestore}>
              <RestoreIcon />
              Restore
            </button>
          ) : (
            <>
              <button type="button" onClick={() => setMoving(true)}>
                <MoveIcon />
                Move to event
              </button>
              <button type="button" onClick={onDelete}>
                <TrashIcon />
                Delete
              </button>
            </>
          )}
          <button type="button" className="bulk-clear" onClick={clearSelection}>
            Clear
          </button>
        </div>
      )}
      {moving && (
        <MoveToEventDialog
          roomids={targets}
          current={props.event}
          onClose={() => setMoving(false)}
          onDone={() => {
            setMoving(false);
            clearSelection();
          }}
        />
      )}
    </section>
  );
}
