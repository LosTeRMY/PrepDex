// Une ligne du tableau, selon la vue :
// - all    : ☐ · Date · Tier · Player 1 · Player 2 · Event · état (pseudo du gagnant sur fond vert, du perdant sur fond rouge)
// - player : ☐ · Date · Tier · Result (badge W / L) · Opponent & Event · Team (mini-icônes, lead en premier) · état
// - trash  : ☐ · Date · Tier · Player 1 · Player 2 · Event
// Un clic sur la ligne ouvre le replay dans le lecteur (match en cours : sur Showdown).
// La case coche la ligne pour les actions groupées ; un nom de joueur ouvre sa page.

import type { MouseEvent } from "react";
import { CLIENT_URL, toID } from "../lib/protocol";
import type { Match } from "../lib/types";
import {
  fmtDay,
  fmtTime,
  isLoser,
  isWinner,
  opponentOf,
  resultFor,
} from "./data";
import { teamOf } from "./scout";
import StatusCell from "./StatusCell";
import TeamIcons from "./TeamIcons";

export type View = "all" | "player" | "trash";

interface Props {
  m: Match;
  view: View;
  accounts: string[] | null; // comptes du joueur sélectionné (vue player)
  selected?: boolean;
  onToggle?: (roomid: string) => void; // absent : pas de case à cocher (écran What's new)
  onOpen: (m: Match) => void; // replay dans le lecteur
  onSelectPlayer: (id: string) => void;
}

// Ce qu'ouvre un clic sur la ligne : le replay enregistré, ou le combat en cours sur Showdown
const canOpen = (m: Match) =>
  (m.status === "saved" && !!m.replayUrl) || m.status === "live";

// Les éléments cliquables de la ligne (case, nom, état) ne l'ouvrent pas
const stop = (e: MouseEvent) => e.stopPropagation();

export default function MatchRow({
  m,
  view,
  accounts,
  selected,
  onToggle,
  onOpen,
  onSelectPlayer,
}: Props) {
  function open() {
    if (m.status === "live") window.open(`${CLIENT_URL}/${m.roomid}`, "_blank");
    else if (canOpen(m)) onOpen(m);
  }

  const checkCell = onToggle && (
    <td className="check" onClick={stop}>
      <input
        type="checkbox"
        checked={!!selected}
        onChange={() => onToggle(m.roomid)}
        aria-label="Select this match"
      />
    </td>
  );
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
  const eventCell = (
    <td className="event-cell" title={m.event ?? undefined}>
      {m.event ?? ""}
    </td>
  );
  const statusCell = (
    <td className="status-cell" onClick={stop}>
      <StatusCell m={m} />
    </td>
  );
  const cls = (extra?: string) =>
    [canOpen(m) && "clickable", selected && "selected", extra]
      .filter(Boolean)
      .join(" ") || undefined;
  const playerButton = (name: string, extra?: string) => (
    <button
      type="button"
      className={"plink" + (extra ? " " + extra : "")}
      onClick={(e) => {
        stop(e);
        onSelectPlayer(toID(name));
      }}>
      {name}
    </button>
  );

  if (view === "trash") {
    return (
      <tr className={cls()} onClick={open}>
        {checkCell}
        {dateCell}
        {tierCell}
        <td>{m.p1 || "?"}</td>
        <td>{m.p2 || "?"}</td>
        {eventCell}
      </tr>
    );
  }

  if (view === "player" && accounts) {
    const opp = opponentOf(m, accounts);
    const r = resultFor(m, accounts);
    const team = teamOf(m, accounts);
    return (
      <tr className={cls()} onClick={open}>
        {checkCell}
        {dateCell}
        {tierCell}
        <td>
          <span className={"result " + r.cls}>
            {r.cls === "win" ? "W" : r.cls === "loss" ? "L" : "–"}
          </span>
        </td>
        <td className="opp-event">
          vs {opp ? playerButton(opp) : "?"}
          {m.event && <span className="meta"> · {m.event}</span>}
        </td>
        <td className="team-cell">
          {team && (
            <TeamIcons
              species={team.species}
              leads={team.leads}
              missing={team.missing}
            />
          )}
        </td>
        {statusCell}
      </tr>
    );
  }

  // Vue all : pseudo sur fond vert (gagnant) ou rouge (perdant), texte simple sans résultat (maquette).
  const playerCell = (name: string | null | undefined) => (
    <td className="player-cell">
      {name
        ? playerButton(
            name,
            isWinner(m, name)
              ? "name-tag won"
              : isLoser(m, name)
                ? "name-tag lost"
                : undefined,
          )
        : "?"}
    </td>
  );

  return (
    <tr className={cls()} onClick={open}>
      {checkCell}
      {dateCell}
      {tierCell}
      {playerCell(m.p1)}
      {playerCell(m.p2)}
      {eventCell}
      {statusCell}
    </tr>
  );
}
