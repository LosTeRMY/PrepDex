// Onglets d'analyse de la page joueur : Overview (résumé), Pokémon usage, Leads (matchs gen 1-4).
// L'onglet Teams (liste des matchs avec les équipes) est le tableau de MatchPanel.
// Clic sur un Pokémon : sa page (PokemonPage, via onMon) ; clic sur un match : son replay.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Match } from "../lib/types";
import CopyImageButton from "./CopyImageButton";
import {
  fmtDay,
  opponentOf,
  PAGE_SIZE,
  paginate,
  pct,
  resultFor,
} from "./data";
import { ArrowRightIcon, LoaderIcon } from "./icons";
import Pager from "./Pager";
import PokeIcon from "./PokeIcon";
import type { Scout, Usage } from "./scout";
import TeamIcons from "./TeamIcons";

export type PlayerTab = "overview" | "teams" | "usage" | "leads";

interface Props {
  tab: Exclude<PlayerTab, "teams">;
  s: Scout;
  list: Match[]; // matchs du joueur, filtrés
  accounts: string[];
  progress: string | null; // relecture des équipes en cours
  failed: number; // replays illisibles
  onTab: (t: PlayerTab) => void;
  onOpen: (m: Match) => void; // replay dans le lecteur
  onMon: (species: string) => void; // page d'un Pokémon
}

const winPct = (u: { w: number; l: number }) =>
  u.w + u.l ? `${pct(u.w, u.w + u.l)}%` : "—";

const TOP = 8; // lignes des blocs Pokémon usage et Leads de l'Overview
const RECENT = 6; // matchs récents de l'Overview

export default function PlayerStats(props: Props) {
  const { tab, s, list, accounts } = props;
  const byRoom = useMemo(() => new Map(list.map((m) => [m.roomid, m])), [list]);

  // Page des tableaux complets, remise à 1 quand les filtres changent la liste
  const [usagePage, setUsagePage] = useState(1);
  const [leadPage, setLeadPage] = useState(1);
  useEffect(() => {
    setUsagePage(1);
    setLeadPage(1);
  }, [list]);
  const tableRef = useRef<HTMLTableElement>(null);

  const mon = (species: string) => (
    <span className="mon">
      <PokeIcon species={species} />
      {species}
    </span>
  );

  // Bilan : victoires en vert, défaites en rouge
  const wlCell = (u: { w: number; l: number }) => (
    <td className="num r">
      <span className="w">{u.w} W</span> – <span className="l">{u.l} L</span>
    </td>
  );
  // Usage : barre de proportion + pourcentage
  const usageCell = (p: number) => (
    <td className="num">
      <span className="usage">
        <span className="usage-bar">
          <span style={{ width: `${p}%` }} />
        </span>
        {p}%
      </span>
    </td>
  );

  // Onglet complet : rang (#) en première colonne, compté sur toute la liste (start = rang du 1er de la page - 1)
  const usageRows = (rows: Usage[], full: boolean, start = 0) =>
    rows.map((u, i) => (
      <tr
        key={u.species}
        className="clickable"
        onClick={() => props.onMon(u.species)}>
        {full && (
          <td className="rank-cell">
            <span className="rank">{start + i + 1}</span>
          </td>
        )}
        <td>{mon(u.species)}</td>
        <td className="num r">{u.count}</td>
        {usageCell(u.pct)}
        {full && (
          <td className="num r">
            {s.details[u.species]?.leads
              ? `${pct(s.details[u.species].leads, s.leadMatches)}%`
              : "—"}
          </td>
        )}
        {wlCell(u)}
        {full && <td className="num r">{winPct(u)}</td>}
      </tr>
    ));

  // Lead : parties, barre du taux de lead, bilan (Overview et onglet Leads)
  const leadRows = (rows: Usage[]) =>
    rows.map((u) => (
      <tr
        key={u.species}
        className="clickable"
        onClick={() => props.onMon(u.species)}>
        <td>{mon(u.species)}</td>
        <td className="num r">{u.count}</td>
        {usageCell(u.pct)}
        {wlCell(u)}
      </tr>
    ));

  // Bloc de l'Overview : une carte avec son titre, « Top N of M » et le lien vers l'onglet complet, puis le tableau
  const block = (
    title: string,
    shown: string,
    total: number,
    to: PlayerTab,
    table: ReactNode,
  ) => (
    <section className="ov-block card">
      <div className="block-title">
        <h2>{title}</h2>
        <span className="meta">{shown}</span>
        {total > 0 && (
          <button
            type="button"
            className="linkbtn view-all"
            onClick={() => props.onTab(to)}>
            View all {total}
            <ArrowRightIcon />
          </button>
        )}
      </div>
      {table}
    </section>
  );

  const recent = s.teams.slice(0, RECENT);
  const hasLeads = s.leads.length > 0;

  let body: ReactNode;
  if (tab === "overview") {
    body = (
      <div className="overview player-overview">
        <div className={"overview-top" + (hasLeads ? "" : " single")}>
          {block(
            "Top usage",
            `Top ${Math.min(TOP, s.usage.length)} of ${s.usage.length}`,
            s.usage.length,
            "usage",
            <table className="dense">
              <thead>
                <tr>
                  <th>Pokémon</th>
                  <th className="r">Matches</th>
                  <th>Usage %</th>
                  <th className="r">W – L</th>
                </tr>
              </thead>
              <tbody>{usageRows(s.usage.slice(0, TOP), false)}</tbody>
            </table>,
          )}
          {hasLeads &&
            block(
              "Leads",
              `Top ${Math.min(TOP, s.leads.length)} of ${s.leads.length}`,
              s.leads.length,
              "leads",
              <table className="dense">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th className="r">Games</th>
                    <th>Lead %</th>
                    <th className="r">W – L</th>
                  </tr>
                </thead>
                <tbody>{leadRows(s.leads.slice(0, TOP))}</tbody>
              </table>,
            )}
        </div>
        {block(
          "Recent matches",
          `Recent ${recent.length} of ${list.length}`,
          list.length,
          "teams",
          <table className="dense">
            <thead>
              <tr>
                <th>Date</th>
                <th>Result</th>
                <th>Opponent &amp; Event</th>
                <th>Team</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((t) => {
                const m = byRoom.get(t.roomid)!;
                const r = resultFor(m, accounts).cls;
                return (
                  <tr
                    key={t.roomid}
                    className={m.replayUrl ? "clickable" : undefined}
                    onClick={() => m.replayUrl && props.onOpen(m)}>
                    <td className="num">
                      {m.startedAt ? fmtDay.format(m.startedAt) : "—"}
                    </td>
                    <td>
                      <span className={"result " + (r ?? "")}>
                        {r === "win" ? "W" : r === "loss" ? "L" : "–"}
                      </span>
                    </td>
                    <td>
                      vs <strong>{opponentOf(m, accounts) || "?"}</strong>
                      {m.event && <span className="meta"> · {m.event}</span>}
                    </td>
                    <td>
                      <TeamIcons
                        species={t.species}
                        leads={t.leads}
                        missing={t.missing}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>,
        )}
        {!s.analysed && !props.progress && (
          <p className="empty">No team yet.</p>
        )}
      </div>
    );
  } else if (tab === "usage") {
    const pg = paginate(s.usage, usagePage);
    body = (
      <div className="table-wrap">
        <table className="dense" ref={tableRef}>
          <thead>
            <tr>
              <th className="rank-cell">#</th>
              <th>Pokémon</th>
              <th className="r">Matches</th>
              <th>Usage %</th>
              <th className="r">Lead %</th>
              <th className="r">W – L</th>
              <th className="r">Win %</th>
            </tr>
          </thead>
          <tbody>{usageRows(pg.rows, true, (pg.page - 1) * PAGE_SIZE)}</tbody>
        </table>
        <Pager page={pg.page} pages={pg.pages} onPage={setUsagePage} />
      </div>
    );
  } else {
    const pg = paginate(s.leads, leadPage);
    body = (
      <div className="table-wrap">
        <table className="dense" ref={tableRef}>
          <thead>
            <tr>
              <th>Lead</th>
              <th className="r">Games</th>
              <th>Lead %</th>
              <th className="r">W – L</th>
            </tr>
          </thead>
          <tbody>{leadRows(pg.rows)}</tbody>
        </table>
        <Pager page={pg.page} pages={pg.pages} onPage={setLeadPage} />
      </div>
    );
  }

  // État de l'analyse : relecture en cours, matchs sans équipe connue
  const status = (
    <span className="meta">
      {props.progress && (
        <span className="loading">
          <LoaderIcon /> {props.progress} ·{" "}
        </span>
      )}
      {s.analysed} of {list.length} matches analysed
      {!props.progress &&
        props.failed > 0 &&
        ` · ${props.failed} replay(s) could not be read`}
    </span>
  );

  return (
    <>
      {/* Overview : pas de barre, l'état seulement s'il manque des équipes */}
      {tab === "overview" ? (
        (props.progress || s.analysed < list.length) && (
          <div className="ov-status">{status}</div>
        )
      ) : (
        <div className="toolbar">
          <div className="toolbar-group">{status}</div>
          <div className="toolbar-group">
            <CopyImageButton target={tableRef} />
          </div>
        </div>
      )}
      {body}
    </>
  );
}
