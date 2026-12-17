// Partie droite : titre (joueur / All matches / Trash), filtres, tableau, pagination.
// Page joueur : onglets Overview · Replays (clé « teams » : ce tableau, avec les équipes) · Pokémon usage · Leads (PlayerStats).

import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { NameContext } from "./names";
import { renamePlayer, setDeleted } from "./actions";
import { toID } from "../lib/protocol";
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
import {
  BellIcon,
  DashboardIcon,
  FlagIcon,
  LayersIcon,
  PieIcon,
  StarIcon,
  GamepadIcon,
  LoaderIcon,
  PencilIcon,
  SearchIcon,
  MoveIcon,
  PlusIcon,
  RestoreIcon,
  TrashIcon,
} from "./icons";
import type { AltResult } from "./alts";
import MoveToEventDialog from "./MoveToEventDialog";
import Pager from "./Pager";
import PlayerAvatar from "./PlayerAvatar";
import PlayerAccounts from "./PlayerAccounts";
import PlayerStats, { type PlayerTab } from "./PlayerStats";
import PokemonPage from "./PokemonPage";
import { scoutPlayer, searchTeams } from "./scout";
import { useEnsureTeams } from "./useEnsureTeams";
import TierEventFilters from "./TierEventFilters";
import { useStorage } from "../shared/storage";
import {
  FAVORITES_KEY,
  FOLLOWED_KEY,
  hasAny,
  setInList,
} from "../shared/players";

// Après la colonne de la case à cocher
const HEADS: Record<View, string[]> = {
  all: ["Date", "Tier", "Player 1", "Player 2", "Event", ""],
  player: ["Date", "Tier", "Result", "Opponent & Event", "Team", ""],
  trash: ["Date", "Tier", "Player 1", "Player 2", "Event", ""],
};

const TAB_LABELS: Record<PlayerTab, string> = {
  overview: "Overview",
  teams: "Replays",
  usage: "Pokémon usage",
  leads: "Leads",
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
  allEvents: string[]; // tous les événements (suggestions de Move to event)
  event: string; // événement choisi, "" = aucun
  onEvent: (e: string) => void;
  onAdd: () => void; // ouvre la fenêtre « Add replays »
  page: number;
  onTier: (t: string) => void;
  onSort: (s: MatchSort) => void;
  onPage: (n: number) => void;
  onSelectPlayer: (id: string) => void;
  onOpen: (m: Match) => void; // ouvre le replay dans le lecteur
  onOpenRoom: (roomid: string) => void; // idem, depuis la preuve d'un alt
  alts: AltResult; // alts détectés
  tierCounts: Record<string, number> | null; // page joueur : matchs par tier (menu Tier)
  hidden: boolean; // lecteur ouvert par-dessus
}

export default function MatchPanel(props: Props) {
  const { view, player } = props;
  const all = props.list; // liste filtrée par tier / événement (analyses de la page joueur)
  const tableRef = useRef<HTMLDivElement>(null); // pour remonter en haut du tableau au changement de page
  const accounts = view === "player" && player ? player.accounts : null;
  // Cloche (notifications de ses matchs, tous tiers) et étoile (favori) de la page joueur
  const followedList = useStorage<string[]>(FOLLOWED_KEY, []);
  const favoriteList = useStorage<string[]>(FAVORITES_KEY, []);
  const followed = !!accounts && hasAny(followedList, accounts);
  const favorite = !!accounts && hasAny(favoriteList, accounts);

  // Onglet Teams : recherche (Pokémon, adversaire, événement) et filtre Result, en plus de tier / événement
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<"" | "win" | "loss">("");
  const nameOf = useContext(NameContext);
  const list = useMemo(
    () => (accounts ? searchTeams(all, accounts, query, result, nameOf) : all),
    [all, accounts, query, result, nameOf],
  );
  const pg = paginate(list, props.page);
  // Renommage dans le titre : texte en cours (null = pas en cours) et erreur affichée dessous
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameErr, setRenameErr] = useState("");
  const renameCancelled = useRef(false); // Échap : le blur qui suit ne valide pas
  // Nouveau joueur : ouvert sur Overview, recherche et filtre Result remis à zéro
  useEffect(() => {
    setRenaming(null);
    setRenameErr("");
    setTab("overview");
    setQuery("");
    setResult("");
    setMon(null);
  }, [player?.id]);

  // Page joueur : onglet affiché et analyse des équipes
  const [tab, setTab] = useState<PlayerTab>("overview");
  const [mon, setMon] = useState<string | null>(null); // page Pokémon ouverte
  const scout = useMemo(
    () => (accounts ? scoutPlayer(all, accounts) : null),
    [all, accounts],
  );
  const shownTab: PlayerTab =
    tab === "leads" && !scout?.leads.length ? "overview" : tab;
  const stats = scout && shownTab !== "teams" ? shownTab : null;
  // Équipes manquantes : toute la liste pour les analyses, seulement la page affichée pour Teams
  const toRead = useMemo(
    () => (!accounts ? [] : stats ? all : pg.rows),
    [accounts, stats, all, list, pg.page],
  );
  const teams = useEnsureTeams(toRead);

  // Sélection (actions groupées) : cases cochées, ou toute la liste filtrée (« Select all N matching »).
  // Vidée quand on change de vue ou de filtre.
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [moving, setMoving] = useState(false); // fenêtre « Move to event »
  const scope = `${view}|${player?.id ?? ""}|${props.tier}|${props.event}|${query}|${result}`;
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
  // Décocher ne retire que la page affichée : la sélection des autres pages reste
  function togglePage() {
    const cur = allMatching ? list.map((m) => m.roomid) : [...checked];
    const page = new Set(pageIds);
    setChecked(
      new Set(
        pageAll ? cur.filter((id) => !page.has(id)) : [...cur, ...pageIds],
      ),
    );
    setAllMatching(false);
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

  function startRename(p: Player) {
    renameCancelled.current = false;
    setRenameErr("");
    setRenaming(p.name);
  }
  function stopRename() {
    setRenaming(null);
    setRenameErr("");
  }
  // Validation (clic à côté ou Entrée) ; en cas d'erreur, le champ reste ouvert avec le message
  async function commitRename(p: Player) {
    if (renaming === null || renameCancelled.current) return;
    const name = renaming.trim();
    if (!name || name === p.name) return stopRename();
    // Deux joueurs ne peuvent pas porter le même nom (comme sur Showdown : casse et espaces ignorés)
    const taken = props.players.find(
      (o) => o.id !== p.id && toID(o.name) === toID(name),
    );
    if (taken)
      return setRenameErr(`A player named ${taken.name} already exists.`);
    const err = await renamePlayer(p, name);
    if (err) setRenameErr(err);
    else stopRename();
  }

  function goTo(n: number) {
    props.onPage(n);
    if (tableRef.current) tableRef.current.scrollTop = 0;
  }

  // « Showing 1–15 of 7022 »
  const first = list.length ? (pg.page - 1) * PAGE_SIZE + 1 : 0;
  const last = Math.min(pg.page * PAGE_SIZE, list.length);

  return (
    <section className="detail cards" hidden={props.hidden}>
      {mon && scout && player ? (
        <PokemonPage
          species={mon}
          detail={scout.details[mon] ?? null}
          analysed={scout.analysed}
          back={`${player.name} · ${TAB_LABELS[shownTab]}`}
          onBack={() => setMon(null)}
          tier={props.tier}
          event={props.event}
          filters={<TierEventFilters {...props} />}
          onMon={setMon}
        />
      ) : (
        <>
          {/* En-tête : titre et bilan, actions principales */}
          {view === "player" && player ? (
            // Page joueur : identité (avatar, nom, bilan, comptes liés) ; retour à All matches par la barre latérale
            <header className="page-head player-head">
              <div className="player-head-row">
                <div className="page-title">
                  <PlayerAvatar avatar={props.avatar} />
                  <div>
                    <div className="title-line">
                      {renaming !== null ? (
                        <input
                          className="title-input"
                          aria-label="Player name"
                          autoFocus
                          size={Math.max(renaming.length, 4)}
                          value={renaming}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            setRenaming(e.target.value);
                            setRenameErr("");
                          }}
                          onBlur={() => commitRename(player)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            else if (e.key === "Escape") {
                              renameCancelled.current = true;
                              stopRename();
                            }
                          }}
                        />
                      ) : (
                        <>
                          <h1>{title}</h1>
                          <button
                            type="button"
                            className="icon-mini"
                            title="Rename player"
                            onClick={() => startRename(player)}>
                            <PencilIcon />
                          </button>
                        </>
                      )}
                    </div>
                    {renameErr && <p className="rename-error">{renameErr}</p>}
                    <p className="player-record">{record}</p>
                    <PlayerAccounts
                      key={player.id}
                      player={player}
                      players={props.players}
                      alts={props.alts}
                      onOpenRoom={props.onOpenRoom}
                      onSelectPlayer={props.onSelectPlayer}
                    />
                  </div>
                </div>
                {/* Cloche : notifier ses matchs (tous tiers) ; étoile : favori (★ dans la liste des joueurs) */}
                <div className="page-actions">
                  <button
                    type="button"
                    className={"icon-btn" + (followed ? " on" : "")}
                    aria-pressed={followed}
                    title={
                      followed
                        ? `Stop notifications for ${player.name}`
                        : `Notify me when ${player.name} starts a match (any tier)`
                    }
                    onClick={() =>
                      setInList(FOLLOWED_KEY, player.accounts, !followed)
                    }>
                    <BellIcon />
                  </button>
                  <button
                    type="button"
                    className={"icon-btn" + (favorite ? " on" : "")}
                    aria-pressed={favorite}
                    title={
                      favorite ? "Remove from favorites" : "Add to favorites"
                    }
                    onClick={() =>
                      setInList(FAVORITES_KEY, player.accounts, !favorite)
                    }>
                    <StarIcon />
                  </button>
                </div>
              </div>
            </header>
          ) : (
            <header className="page-head">
              <div className="title-line">
                {view === "all" && (
                  <span className="title-icon">
                    <LayersIcon />
                  </span>
                )}
                <h1>{title}</h1>
                <span className={view === "all" ? "count-pill" : "meta"}>
                  {record}
                </span>
              </div>
              {view === "all" && (
                <div className="page-actions">
                  <button
                    type="button"
                    className="primary"
                    onClick={props.onAdd}>
                    <PlusIcon />
                    Add replays
                  </button>
                </div>
              )}
            </header>
          )}

          {/* Onglets de la page joueur (icône + nom), filtres Tier / Event communs à droite */}
          {scout && (
            <div className="tabs-row">
              <nav className="page-tabs" role="tablist">
                {(
                  [
                    ["overview", "Overview", <DashboardIcon />],
                    ["teams", `Replays (${all.length})`, <GamepadIcon />],
                    [
                      "usage",
                      `Pokémon usage (${scout.usage.length})`,
                      <PieIcon />,
                    ],
                    ...(scout.leads.length
                      ? [
                          [
                            "leads",
                            `Leads (${scout.leads.length})`,
                            <FlagIcon />,
                          ],
                        ]
                      : []),
                  ] as [PlayerTab, string, ReactNode][]
                ).map(([t, label, icon]) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shownTab === t}
                    className={shownTab === t ? "active" : undefined}
                    key={t}
                    onClick={() => setTab(t)}>
                    {icon}
                    {label}
                  </button>
                ))}
              </nav>
              <div className="page-actions">
                <TierEventFilters {...props} />
              </div>
            </div>
          )}

          {stats ? (
            <PlayerStats
              tab={stats}
              s={scout!}
              list={all}
              accounts={accounts!}
              progress={teams.progress}
              failed={teams.failed}
              onTab={setTab}
              onOpen={props.onOpen}
              onMon={setMon}
            />
          ) : (
            <>
              {/* Barre de filtres : tier, événement, tri ; à droite, position dans la liste et copie des liens */}
              <div className="toolbar">
                <div className="toolbar-group">
                  {view === "player" ? (
                    <>
                      <div className="search-box toolbar-search">
                        <SearchIcon />
                        <input
                          type="search"
                          placeholder="Filter Pokémon, opponent, event…"
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            props.onPage(1);
                          }}
                        />
                      </div>
                      <label className="filter">
                        <span>Result</span>
                        <select
                          value={result}
                          onChange={(e) => {
                            setResult(e.target.value as "" | "win" | "loss");
                            props.onPage(1);
                          }}>
                          <option value="">All</option>
                          <option value="win">Wins only</option>
                          <option value="loss">Losses only</option>
                        </select>
                      </label>
                    </>
                  ) : (
                    <TierEventFilters {...props} />
                  )}
                  {/* Sort : pas sur All matches (toujours du plus récent au plus ancien) */}
                  {view !== "all" && (
                    <label className="filter">
                      <span>Sort</span>
                      <select
                        value={props.sort}
                        onChange={(e) =>
                          props.onSort(e.target.value as MatchSort)
                        }>
                        <option value="date">Newest first</option>
                        <option value="opp">Opponent</option>
                        <option value="tier">Tier</option>
                      </select>
                    </label>
                  )}
                </div>
                <div className="toolbar-group">
                  {accounts && teams.progress && (
                    <span className="meta loading">
                      <LoaderIcon /> {teams.progress}
                    </span>
                  )}
                  {list.length > 0 && (
                    <span className="meta num">
                      Showing {first}–{last} of {list.length}
                      {accounts && " · Lead first"}
                    </span>
                  )}
                  {view !== "trash" && (
                    <CopyLinksButton page={pg.rows} all={list} />
                  )}
                </div>
              </div>

              {/* Toute la page cochée : proposer d'étendre la sélection à toute la liste filtrée */}
              {pageAll && list.length > pageIds.length && (
                <div className="select-banner">
                  {allMatching ? (
                    <>
                      All {list.length} matches are selected.
                      <button
                        type="button"
                        className="link"
                        onClick={clearSelection}>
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
                <table className={view === "player" ? "dense" : "matches"}>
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
                        <th
                          key={i}
                          className={h === "Tier" ? "tier-cell" : undefined}>
                          {h}
                        </th>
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
                        events={props.allEvents}
                      />
                    ))}
                  </tbody>
                </table>
                <Pager page={pg.page} pages={pg.pages} onPage={goTo} />
                {!list.length && (
                  <p className="empty">
                    {view === "trash"
                      ? "Trash is empty."
                      : all.length || props.tier || props.event // filtre actif : la bibliothèque n'est pas vide
                        ? "No match found."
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
                  <button
                    type="button"
                    className="bulk-clear"
                    onClick={clearSelection}>
                    Clear
                  </button>
                </div>
              )}
              {moving && (
                <MoveToEventDialog
                  roomids={targets}
                  current={props.event}
                  events={props.allEvents}
                  onClose={() => setMoving(false)}
                  onDone={() => {
                    setMoving(false);
                    clearSelection();
                  }}
                />
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
