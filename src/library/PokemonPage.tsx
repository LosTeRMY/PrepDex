// Page d'un Pokémon d'un joueur (clic sur un Pokémon dans Overview, Pokémon usage, Leads ou Frequent teammates) :
// usage, bilan, taux de lead (gen 1-4), attaques, paires d'attaques, objets, talents, Téra, coéquipiers.
// Calculée sur les matchs filtrés (tier / événement, communs à la page joueur). Une section sans donnée est masquée.

import type { ReactNode } from "react";
import { moveType } from "../lib/moves";
import { ArrowLeftIcon } from "./icons";
import ItemIcon from "./ItemIcon";
import PokeIcon from "./PokeIcon";
import type { Count, PokemonDetail } from "./scout";

interface Props {
  species: string;
  detail: PokemonDetail | null; // null : absent des matchs filtrés
  analysed: number; // matchs analysés (base de l'usage)
  back: string; // « SFG · Pokémon usage »
  onBack: () => void;
  tier: string;
  event: string;
  filters: ReactNode; // menus Tier / Event
  onMon: (species: string) => void; // ouvre la page d'un coéquipier
}

const winPct = (w: number, l: number) =>
  w + l ? Math.round((w / (w + l)) * 100) : 0;

export default function PokemonPage(props: Props) {
  const { species, detail: d } = props;

  // En-tête d'une section : titre à gauche, précision à droite, puis le tableau encadré
  const section = (title: string, note: ReactNode, table: ReactNode) => (
    <section className="ov-block">
      <div className="block-title spread">
        <h2>{title}</h2>
        {note}
      </div>
      <div className="card">{table}</div>
    </section>
  );

  // Liste simple : nom à gauche (avec l'icône pour un Pokémon ou un objet), « 10 (42%) » à droite
  const countTable = (
    rows: Count[],
    onClick?: (name: string) => void,
    items = false,
  ) => (
    <table className="dense">
      <tbody>
        {rows.map((c) => (
          <tr
            key={c.name}
            className={onClick ? "clickable" : undefined}
            onClick={onClick && (() => onClick(c.name))}>
            <td>
              {onClick ? (
                <span className="mon">
                  <PokeIcon species={c.name} />
                  {c.name}
                </span>
              ) : items ? (
                <span className="item-name">
                  <ItemIcon item={c.name} />
                  {c.name}
                </span>
              ) : (
                c.name
              )}
            </td>
            <td className="num r">
              {c.count} ({c.pct}%)
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  const gen = (label: string) => <span className="gen-tag">{label}</span>;

  return (
    <>
      <header className="page-head player-head">
        <button type="button" className="back-link" onClick={props.onBack}>
          <ArrowLeftIcon />
          {props.back}
        </button>
        <div className="player-head-row">
          <div className="page-title">
            <span className="mon-badge">
              <PokeIcon species={species} />
            </span>
            <div>
              <div className="title-line">
                <h1>{species}</h1>
                <span className="tier">{props.tier || "All tiers"}</span>
                <span className="meta">{props.event || "All events"}</span>
              </div>
              <p className="meta num">
                {d
                  ? `Used in ${d.count} of ${props.analysed} matches (${d.pct}%) · ${d.w} W – ${d.l} L (${winPct(d.w, d.l)}%)`
                  : "Not used in these matches."}
              </p>
            </div>
          </div>
          <div className="page-actions">{props.filters}</div>
        </div>
      </header>

      {d && (
        <div className="overview">
          {/* Résumé : usage, bilan, taux de lead (gen 1-4) */}
          <section className="stat-strip">
            <div className="stat">
              <span className="stat-label">Usage</span>
              <div className="stat-line">
                <strong>{d.pct}%</strong>
                <span className="meta">
                  {d.count} of {props.analysed} matches
                </span>
              </div>
            </div>
            <div className="stat">
              <span className="stat-label">Record</span>
              <div className="stat-line">
                <strong>{winPct(d.w, d.l)}%</strong>
                <span className="meta">
                  <span className="w">{d.w} W</span> –{" "}
                  <span className="l">{d.l} L</span>
                </span>
              </div>
            </div>
            {d.leadGames > 0 && (
              <div className="stat">
                <span className="stat-label spread">
                  Lead rate {gen("Gen 1–4")}
                </span>
                <div className="stat-line">
                  <strong>{Math.round((d.leads / d.leadGames) * 100)}%</strong>
                  <span className="meta">
                    {d.leads} of {d.leadGames} games ({d.leadW}–{d.leadL})
                  </span>
                </div>
              </div>
            )}
          </section>

          <div className="overview-top">
            {/* À gauche : attaques et paires d'attaques */}
            <div className="mon-col">
              {d.moves.length > 0 &&
                section(
                  "Moves",
                  <span className="meta">
                    {d.moves.length} moves revealed across {d.count} matches
                  </span>,
                  <table className="dense">
                    <thead>
                      <tr>
                        <th>Move</th>
                        <th className="r">Matches</th>
                        <th>Frequency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.moves.map((c) => (
                        <tr key={c.name}>
                          <td>{c.name}</td>
                          <td className="num r">{c.count}</td>
                          <td className="num">
                            <span className="usage">
                              <span className="usage-bar wide">
                                {/* Barre à la couleur du type de l'attaque */}
                                <span
                                  className={
                                    moveType(c.name)
                                      ? `type-${moveType(c.name)}`
                                      : undefined
                                  }
                                  style={{ width: `${c.pct}%` }}
                                />
                              </span>
                              {c.pct}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>,
                )}
              {d.pairs.length > 0 &&
                section(
                  "Move pairs",
                  <span className="meta">
                    Revealed together in the same match
                  </span>,
                  <table className="dense">
                    <thead>
                      <tr>
                        <th>Pair</th>
                        <th className="r">Matches</th>
                        <th className="r">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.pairs.map((c) => (
                        <tr key={c.name}>
                          <td>{c.name}</td>
                          <td className="num r">{c.count}</td>
                          <td className="num r">{c.pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>,
                )}
            </div>

            {/* À droite : objets, talents, Téra, coéquipiers */}
            <div className="mon-col">
              {d.items.length > 0 &&
                section(
                  "Items",
                  gen("Gen 2+"),
                  countTable(d.items, undefined, true),
                )}
              {d.abilities.length > 0 &&
                section("Abilities", gen("Gen 3+"), countTable(d.abilities))}
              {d.teras.length > 0 &&
                section("Tera types", gen("Gen 9"), countTable(d.teras))}
              {d.teammates.length > 0 &&
                section(
                  "Frequent teammates",
                  <span className="meta">Same team</span>,
                  countTable(d.teammates, props.onMon),
                )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
