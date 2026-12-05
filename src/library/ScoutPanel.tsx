// Écran Scouting d'un joueur (partie droite) : ses équipes, l'usage de ses Pokémon, ses leads (gen 1-4),
// et la fiche d'un Pokémon au clic. Les filtres tier / événement (partagés avec la liste des matchs) choisissent quoi analyser.
// Interface provisoire : sera refaite avec la maquette.
// Teams, Usage et Leads : 15 lignes par page ; l'icône de copie copie en image la page affichée, telle quelle.

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Match, Player } from "../lib/types";
import { ensureTeams, needsTeams } from "./actions";
import CopyImageButton from "./CopyImageButton";
import { opponentOf, paginate } from "./data";
import { LoaderIcon } from "./icons";
import Pager from "./Pager";
import PlayerAvatar from "./PlayerAvatar";
import PokeIcon from "./PokeIcon";
import { scoutPlayer, type Count, type Usage } from "./scout";
import TierEventFilters, { type TierEventProps } from "./TierEventFilters";

interface Props extends TierEventProps {
  player: Player;
  avatar: string | null; // avatar Showdown du joueur (lib/avatar.ts), null = inconnu
  list: Match[]; // matchs du joueur, filtrés par tier / événement
  onBack: () => void;
  onReplay: (m: Match) => void; // ouvre le replay d'un match dans l'app
  hidden?: boolean; // masqué pendant un replay (reste monté pour garder ses pages)
}

const record = (u: { w: number; l: number }) => `${u.w} W – ${u.l} L`;

const SCOUT_PAGE = 15; // lignes par page (et donc par image copiée)

const fmtDay = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
});

export default function ScoutPanel(props: Props) {
  const { player, list, onBack } = props;
  const [progress, setProgress] = useState<string | null>(null);
  const [failed, setFailed] = useState(0);
  const [open, setOpen] = useState<string | null>(null); // fiche Pokémon ouverte
  const tried = useRef(new Set<string>()); // matchs déjà relus (ou tentés) depuis l'ouverture
  const queue = useRef<Promise<unknown>>(Promise.resolve()); // une relecture à la fois

  // Équipes manquantes des matchs affichés : relues à l'ouverture et quand un filtre en fait entrer
  // de nouveaux. Chaque match n'est tenté qu'une fois (un replay illisible n'est pas relancé en boucle).
  useEffect(() => {
    const todo = list.filter(
      (m) => needsTeams(m) && !tried.current.has(m.roomid),
    );
    if (!todo.length) return;
    for (const m of todo) tried.current.add(m.roomid);
    queue.current = queue.current.then(async () => {
      const { failed } = await ensureTeams(todo, (done, total) =>
        setProgress(
          done < total ? `Reading replays ${done + 1}/${total}…` : null,
        ),
      );
      setFailed((f) => f + failed);
      setProgress(null);
    });
  }, [list]);

  const s = useMemo(
    () => scoutPlayer(list, player.accounts),
    [list, player.accounts],
  );
  const detail = open ? s.details[open] : null;

  // Page de chaque tableau, remise à 1 quand les filtres changent la liste analysée.
  const [teamPage, setTeamPage] = useState(1);
  const [usagePage, setUsagePage] = useState(1);
  const [leadPage, setLeadPage] = useState(1);
  useEffect(() => {
    setTeamPage(1);
    setUsagePage(1);
    setLeadPage(1);
  }, [list]);
  const teams = paginate(s.teams, teamPage, SCOUT_PAGE);
  const byRoom = useMemo(() => new Map(list.map((m) => [m.roomid, m])), [list]);
  const teamsRef = useRef<HTMLDivElement>(null);
  const usageRef = useRef<HTMLTableElement>(null);
  const leadsRef = useRef<HTMLTableElement>(null);

  // Tableau d'usage paginé, avec son icône de copie au-dessus (exclue de l'image).
  const usageTable = (
    all: Usage[],
    label: string,
    page: number,
    onPage: (n: number) => void,
    ref: RefObject<HTMLTableElement | null>,
  ) => {
    const pg = paginate(all, page, SCOUT_PAGE);
    return (
      <div>
        <div className="table-tools">
          <CopyImageButton target={ref} />
        </div>
        {table(pg.rows, label, ref)}
        <Pager page={pg.page} pages={pg.pages} onPage={onPage} />
      </div>
    );
  };

  const table = (
    rows: Usage[],
    label: string,
    ref: RefObject<HTMLTableElement | null>,
  ) => (
    <table ref={ref}>
      <thead>
        <tr>
          <th>{label}</th>
          <th>Matches</th>
          <th>%</th>
          <th>Record</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((u) => (
          <tr
            key={u.species}
            className="clickable"
            onClick={() => setOpen(u.species)}>
            <td>
              <span className="mon">
                <PokeIcon species={u.species} />
                {u.species}
              </span>
            </td>
            <td className="num">{u.count}</td>
            <td className="num">{u.pct}%</td>
            <td className="num">{record(u)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const countList = (title: string, rows: Count[]) =>
    rows.length > 0 && (
      <div>
        <h3>{title}</h3>
        <ul className="counts">
          {rows.map((c) => (
            <li key={c.name}>
              <span>{c.name}</span>
              <span className="num">
                {c.pct}% ({c.count})
              </span>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <section className="detail" hidden={props.hidden}>
      <div className="detail-head">
        <div>
          <h1 className="player-title">
            <PlayerAvatar avatar={props.avatar} />
            Scouting · {player.name}
          </h1>
          <p className="meta">
            {progress && (
              <span className="loading">
                <LoaderIcon /> {progress} ·{" "}
              </span>
            )}
            {s.analysed} matches analysed · {record(s)}
            {!progress &&
              failed > 0 &&
              ` · ${failed} replay(s) could not be read`}
          </p>
        </div>
        <div className="filters">
          <TierEventFilters {...props} />
          <button type="button" onClick={onBack}>
            Back
          </button>
        </div>
      </div>

      <div className="scout">
        {/* Équipes : une ligne par match, du plus récent au plus ancien */}
        <div>
          <div className="scout-block" ref={teamsRef}>
            <h2 className="block-head">
              Teams
              {s.teams.length > 0 && <CopyImageButton target={teamsRef} />}
            </h2>
            {teams.rows.map((t) => {
              const icons = (
                <>
                  {t.species.map((sp) => (
                    <PokeIcon species={sp} key={sp} />
                  ))}
                  {/* Membres non révélés (gen 1-4) : « ? » jusqu'à la taille de l'équipe */}
                  {Array.from({ length: t.missing }, (_, i) => (
                    <PokeIcon species="" title="Not revealed" key={`?${i}`} />
                  ))}
                </>
              );
              // Clic : ouvre le replay du match où l'équipe a été jouée, dans l'app.
              const m = byRoom.get(t.roomid);
              if (!m?.replayUrl)
                return (
                  <div className="team-row" key={t.roomid}>
                    {icons}
                  </div>
                );
              const day = m.startedAt ? ` · ${fmtDay.format(m.startedAt)}` : "";
              return (
                <div
                  className="team-row clickable"
                  key={t.roomid}
                  onClick={() => props.onReplay(m)}
                  title={`vs ${opponentOf(m, player.accounts)}${day}`}>
                  {icons}
                </div>
              );
            })}
            {!s.teams.length && !progress && (
              <p className="meta">No team yet.</p>
            )}
          </div>
          <Pager page={teams.page} pages={teams.pages} onPage={setTeamPage} />
        </div>

        <div className="scout-side">
          {/* Usage des Pokémon, puis leads (matchs gen 1-4 seulement) : tableaux seuls, sans carte */}
          {usageTable(s.usage, "Pokémon", usagePage, setUsagePage, usageRef)}
          {s.leads.length > 0 &&
            usageTable(s.leads, "Lead", leadPage, setLeadPage, leadsRef)}
        </div>
      </div>

      {/* Fiche d'un Pokémon */}
      {detail && (
        <div className="overlay" onClick={() => setOpen(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2 className="mon">
              <PokeIcon species={detail.species} />
              {detail.species}
            </h2>
            <p className="meta">
              {detail.count} matches ({detail.pct}%) · {record(detail)}
              {detail.leads > 0 && ` · led ${detail.leads} time(s)`}
            </p>
            <div className="detail-grid">
              {countList("Items", detail.items)}
              {countList("Moves", detail.moves)}
              {countList("Abilities", detail.abilities)}
              {countList("Tera types", detail.teras)}
            </div>
            <div className="dialog-actions">
              <button type="button" onClick={() => setOpen(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
