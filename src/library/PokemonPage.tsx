// Page d'un Pokémon d'un joueur (clic sur un Pokémon dans Overview, Pokémon usage, Leads ou Frequent teammates) :
// usage, bilan, taux de lead (gen 1-4) sous le nom ; cartes attaques, paires d'attaques, objets, talents, coéquipiers, Téra.
// Calculée sur les matchs filtrés (tier / événement, communs à la page joueur). Une section sans donnée est masquée.
// Chaque carte montre les premières lignes (tout tient dans la fenêtre) ; « View all N » la déplie sur place.

import { useEffect, useState, type ReactNode } from "react";
import { moveType } from "../lib/moves";
import { pct } from "./data";
import { ArrowLeftIcon, ArrowRightIcon } from "./icons";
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

const winPct = (w: number, l: number) => pct(w, w + l);

// Lignes affichées par carte avant « View all »
const LIMITS = {
  moves: 10,
  pairs: 4,
  items: 5,
  abilities: 3,
  teammates: 5,
  teras: 3,
};
type Section = keyof typeof LIMITS;

export default function PokemonPage(props: Props) {
  const { species, detail: d } = props;

  // Cartes dépliées (« View all »), refermées quand on change de Pokémon
  const [open, setOpen] = useState<Section[]>([]);
  useEffect(() => setOpen([]), [species]);
  const shown = <T,>(key: Section, rows: T[]) =>
    open.includes(key) ? rows : rows.slice(0, LIMITS[key]);

  // Carte : titre, précision, « View all N » / « Show less » à droite, puis le tableau
  const section = (
    key: Section,
    title: string,
    note: ReactNode,
    total: number,
    table: ReactNode,
  ) => (
    <section className="ov-block card">
      <div className="block-title">
        <h2>{title}</h2>
        {note}
        {total > LIMITS[key] && (
          <button
            type="button"
            className="linkbtn view-all"
            onClick={() =>
              setOpen((o) =>
                o.includes(key) ? o.filter((k) => k !== key) : [...o, key],
              )
            }>
            {open.includes(key) ? (
              "Show less"
            ) : (
              <>
                View all {total}
                <ArrowRightIcon />
              </>
            )}
          </button>
        )}
      </div>
      {table}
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
                  ? `Used in ${d.count} of ${props.analysed} matches (${d.pct}%) · ${d.w} W – ${d.l} L (${winPct(d.w, d.l)}%)` +
                    (d.leadGames > 0
                      ? ` · Lead ${pct(d.leads, d.leadGames)}% (${d.leads} of ${d.leadGames}, ${d.leadW}–${d.leadL})`
                      : "")
                  : "Not used in these matches."}
              </p>
            </div>
          </div>
          <div className="page-actions">{props.filters}</div>
        </div>
      </header>

      {d && (
        <div className="overview">
          <div className="overview-top">
            {/* À gauche : attaques et paires d'attaques */}
            <div className="mon-col">
              {d.moves.length > 0 &&
                section(
                  "moves",
                  "Moves",
                  <span className="meta">
                    {d.moves.length} revealed across {d.count} matches
                  </span>,
                  d.moves.length,
                  <table className="dense">
                    <thead>
                      <tr>
                        <th>Move</th>
                        <th className="r">Matches</th>
                        <th>Frequency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown("moves", d.moves).map((c) => (
                        <tr key={c.name}>
                          <td>
                            {/* Icône du type (public/types/), place vide si le type est inconnu */}
                            <span className="move-name">
                              {moveType(c.name) ? (
                                <img
                                  className="type-icon"
                                  src={`/types/${moveType(c.name)}.svg`}
                                  alt=""
                                  title={moveType(c.name)!}
                                />
                              ) : (
                                <span className="type-icon" />
                              )}
                              {c.name}
                            </span>
                          </td>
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
                  "pairs",
                  "Move pairs",
                  <span className="meta">Same match</span>,
                  d.pairs.length,
                  <table className="dense">
                    <thead>
                      <tr>
                        <th>Pair</th>
                        <th className="r">Matches</th>
                        <th className="r">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown("pairs", d.pairs).map((c) => (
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

            {/* À droite : objets, talents, coéquipiers, Téra (en bas, Gen 9 seulement) */}
            <div className="mon-col">
              {d.items.length > 0 &&
                section(
                  "items",
                  "Items",
                  gen("Gen 2+"),
                  d.items.length,
                  countTable(shown("items", d.items), undefined, true),
                )}
              {d.abilities.length > 0 &&
                section(
                  "abilities",
                  "Abilities",
                  gen("Gen 3+"),
                  d.abilities.length,
                  countTable(shown("abilities", d.abilities)),
                )}
              {d.teammates.length > 0 &&
                section(
                  "teammates",
                  "Frequent teammates",
                  <span className="meta">Same team</span>,
                  d.teammates.length,
                  countTable(shown("teammates", d.teammates), props.onMon),
                )}
              {d.teras.length > 0 &&
                section(
                  "teras",
                  "Tera types",
                  gen("Gen 9"),
                  d.teras.length,
                  countTable(shown("teras", d.teras)),
                )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
