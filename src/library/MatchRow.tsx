// Une ligne du tableau (composant Figma « Ligne match »), selon la vue :
// - all    : Date · Tier · Player 1 · Player 2 · Replay (gagnant en vert, perdant en rouge)
// - player : Date · Tier · Opponent · Event · Replay (ligne en dégradé vert si victoire, rouge si défaite)
// - trash  : Date · Tier · Player 1 · Player 2 · Restore

import { useRef, useState } from "react";
import { toID } from "../lib/protocol";
import type { Match } from "../lib/types";
import { isLoser, isWinner, opponentOf, resultFor } from "./data";
import { setMatchEvent } from "./actions";
import { PencilIcon, TrashIcon } from "./icons";
import StatusCell from "./StatusCell";

export type View = "all" | "player" | "trash";

// « Dec 6, 2026 » puis l'heure, plus discrète
const fmtDay = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const fmtTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

interface Props {
  m: Match;
  view: View;
  accounts: string[] | null; // comptes du joueur sélectionné (vue player)
  onSelectPlayer: (id: string) => void;
  onDelete: (roomid: string) => void;
  onRestore: (roomid: string) => void;
}

export default function MatchRow({
  m,
  view,
  accounts,
  onSelectPlayer,
  onDelete,
  onRestore,
}: Props) {
  const [editing, setEditing] = useState(false); // champ « événement » ouvert
  const cancel = useRef(false);
  const dateCell = (
    <td className="num">
      {m.startedAt ? (
        <>
          {fmtDay.format(m.startedAt)}{" "}
          <span className="time">{fmtTime.format(m.startedAt)}</span>
        </>
      ) : (
        "—"
      )}
    </td>
  );
  const tierCell = (
    <td>
      <span className="tier">{m.format || "?"}</span>
    </td>
  );

  // Cellule Replay + crayon (événement) et corbeille, visibles au survol de la ligne (cf. .del dans ui.css).
  // Crayon : champ avec suggestions ; Entrée ou clic ailleurs enregistre, Échap annule, vide = retire.
  const replayCell = editing ? (
    <td>
      <input
        className="event-input"
        list="events-list"
        placeholder="Event"
        defaultValue={m.event ?? ""}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            cancel.current = true;
            e.currentTarget.blur();
          }
        }}
        onBlur={async (e) => {
          const value = e.currentTarget.value;
          setEditing(false);
          if (cancel.current) cancel.current = false;
          else if (value.trim() !== (m.event ?? ""))
            await setMatchEvent(m.roomid, value);
        }}
      />
    </td>
  ) : (
    <td>
      <div className="replay-cell">
        <StatusCell m={m} />
        <button
          className="del"
          type="button"
          title={m.event ? `Event: ${m.event}` : "Set event"}
          onClick={() => setEditing(true)}>
          <PencilIcon />
        </button>
        <button
          className="del"
          type="button"
          title="Delete"
          onClick={() => onDelete(m.roomid)}>
          <TrashIcon />
        </button>
      </div>
    </td>
  );

  if (view === "trash") {
    return (
      <tr>
        {dateCell}
        {tierCell}
        <td>{m.p1 || "?"}</td>
        <td>{m.p2 || "?"}</td>
        <td>
          <button
            className="linkbtn"
            type="button"
            onClick={() => onRestore(m.roomid)}>
            Restore
          </button>
        </td>
      </tr>
    );
  }

  if (view === "player" && accounts) {
    const opp = opponentOf(m, accounts);
    const r = resultFor(m, accounts);
    const rowCls =
      r.cls === "win" ? "row-win" : r.cls === "loss" ? "row-loss" : undefined;
    return (
      <tr className={rowCls}>
        {dateCell}
        {tierCell}
        <td>
          <button className="plink" onClick={() => onSelectPlayer(toID(opp))}>
            {opp || "?"}
          </button>
        </td>
        <td className="event-cell" title={m.event ?? undefined}>
          {m.event ?? ""}
        </td>
        {replayCell}
      </tr>
    );
  }

  // Vue all : un bouton par joueur, case colorée selon gagnant / perdant.
  const playerCell = (name: string | null | undefined) => (
    <td
      className={
        isWinner(m, name) ? "winner" : isLoser(m, name) ? "loser" : undefined
      }>
      {name ? (
        <button
          className={"plink" + (isWinner(m, name) ? " won" : "")}
          onClick={() => onSelectPlayer(toID(name))}>
          {name}
        </button>
      ) : (
        "?"
      )}
    </td>
  );

  return (
    <tr>
      {dateCell}
      {tierCell}
      {playerCell(m.p1)}
      {playerCell(m.p2)}
      {replayCell}
    </tr>
  );
}
