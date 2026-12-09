// Une ligne du tableau, selon la vue :
// - all    : ☐ · Date · Tier · Player 1 · Player 2 · Event · état (pseudo du gagnant sur fond vert, du perdant sur fond rouge)
// - player : ☐ · Date · Tier · Result (badge W / L) · Opponent & Event · Team (mini-icônes, lead en premier) · état
// - trash  : ☐ · Date · Tier · Player 1 · Player 2 · Event
// Fin de ligne (all, trash) : au survol, ▶ (replay dans le lecteur) et ↗ (replay dans le navigateur) ;
// menu ⋯ toujours visible (all : Edit event, Copy link, Delete). Onglet Teams (player) : clic sur la ligne.
// Match en cours : pastille « live » (Showdown). La case coche la ligne ; un nom de joueur ouvre sa page.

import { useContext, type MouseEvent } from "react";
import { NameContext } from "./names";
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
import { ExternalIcon, PlayIcon } from "./icons";
import RowMenu from "./RowMenu";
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
  events?: string[]; // suggestions de « Edit event » (menu ⋯, vue all)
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
  events,
}: Props) {
  // Nom principal du compte (regroupement) ; le pseudo réel du match au survol
  const nameOf = useContext(NameContext);
  const playedAs = (name: string) =>
    nameOf(name) !== name ? `${nameOf(name)} (played as ${name})` : undefined;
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
    <td className="num date-cell">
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
    <td className="tier-cell">
      <span className="tier">{m.format || "?"}</span>
    </td>
  );
  const eventCell = (
    <td className="event-cell" title={m.event ?? undefined}>
      {m.event ?? ""}
    </td>
  );
  // Teams : la ligne ouvre le replay ; ailleurs, seulement le bouton ▶
  const rowOpens = view === "player";
  const statusCell = (
    <td className="status-cell" onClick={stop}>
      {rowOpens ? (
        <StatusCell m={m} />
      ) : (
        <div className="row-actions">
          {m.status === "saved" && m.replayUrl ? (
            <>
              <button
                type="button"
                className="row-icon on-hover play"
                title="Watch replay"
                aria-label="Watch replay"
                onClick={() => onOpen(m)}>
                <PlayIcon />
              </button>
              <a
                className="row-icon on-hover"
                href={m.replayUrl}
                target="_blank"
                rel="noopener"
                title="Open in browser"
                aria-label="Open in browser">
                <ExternalIcon />
              </a>
            </>
          ) : (
            <StatusCell m={m} />
          )}
          {view === "all" && <RowMenu m={m} events={events ?? []} />}
        </div>
      )}
    </td>
  );
  const cls = (extra?: string) =>
    [rowOpens && canOpen(m) && "clickable", selected && "selected", extra]
      .filter(Boolean)
      .join(" ") || undefined;
  const playerButton = (name: string, extra?: string) => (
    <button
      type="button"
      className={"plink" + (extra ? " " + extra : "")}
      title={playedAs(name)}
      onClick={(e) => {
        stop(e);
        onSelectPlayer(toID(name));
      }}>
      {nameOf(name)}
    </button>
  );

  if (view === "trash") {
    return (
      <tr className={cls()}>
        {checkCell}
        {dateCell}
        {tierCell}
        <td className="player-cell" title={m.p1 ? playedAs(m.p1) : undefined}>
          {m.p1 ? nameOf(m.p1) : "?"}
        </td>
        <td className="player-cell" title={m.p2 ? playedAs(m.p2) : undefined}>
          {m.p2 ? nameOf(m.p2) : "?"}
        </td>
        {eventCell}
        {statusCell}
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
        <td
          className="opp-event"
          title={`vs ${opp ? (playedAs(opp) ?? opp) : "?"}${m.event ? ` · ${m.event}` : ""}`}>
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
    <tr className={cls()}>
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
