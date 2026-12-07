// La bibliothèque complète : garde l'état de la vue (joueur, filtres, page) et assemble les composants.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  avatarOf,
  buildPlayers,
  eventsOf,
  filterMatches,
  sortMatches,
  tiersOf,
  type MatchSort,
  type PlayerSort,
} from "./data";
import { ensureAvatars } from "./actions";
import { useMatches } from "./useMatches";
import { useLibraryWindowSize } from "./useLibraryWindowSize";
import Sidebar from "./Sidebar";
import AddReplayDialog from "./AddReplayDialog";
import MatchPanel from "./MatchPanel";
import ReplayPanel from "./ReplayPanel";
import type { Match } from "../lib/types";
import type { View } from "./MatchRow";

export default function Library() {
  useLibraryWindowSize();
  const { matches, trash, groups } = useMatches();

  // État de la vue
  // Joueur sélectionné : id d'un joueur ou d'un de ses comptes, null = tous.
  // Retrouvé par ses comptes, il reste sélectionné quand on le regroupe avec d'autres.
  const [selected, setSelected] = useState<string | null>(null);
  const [inTrash, setInTrash] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [playerSort, setPlayerSort] = useState<PlayerSort>("az");
  const [tier, setTier] = useState("");
  const [matchSort, setMatchSort] = useState<MatchSort>("date");
  const [event, setEvent] = useState(""); // événement filtré, "" = tous
  const [replay, setReplay] = useState<Match | null>(null); // replay ouvert dans le lecteur (liste ou page joueur)
  const [adding, setAdding] = useState(false); // fenêtre « Add replays »

  // Données calculées (useMemo : recalculées seulement si leurs entrées changent)
  const players = useMemo(
    () => buildPlayers(matches, groups),
    [matches, groups],
  );
  const tiers = useMemo(() => tiersOf(matches), [matches]);
  const player = selected
    ? (players.find(
        (p) => p.id === selected || p.accounts.includes(selected),
      ) ?? null)
    : null;

  // Joueur disparu ou corbeille vidée : on retombe sur All matches.
  const view: View =
    inTrash && trash.length ? "trash" : player ? "player" : "all";
  const accounts = view === "player" ? player!.accounts : null;
  const tierValue = tiers.includes(tier) ? tier : "";

  // Événements : tous (suggestions de saisie) et ceux de la vue (menu « All events », ex. ceux du joueur).
  const source = view === "trash" ? trash : matches;
  const allEvents = useMemo(() => eventsOf(matches), [matches]);
  const events = useMemo(
    () => eventsOf(filterMatches(source, accounts, "")),
    [source, accounts],
  );
  const eventValue = events.includes(event) ? event : "";

  // Page joueur : nombre de ses matchs par tier (événement choisi compris), pour le menu Tier
  const tierCounts = useMemo(() => {
    if (!accounts) return null;
    const counts: Record<string, number> = {};
    for (const m of filterMatches(source, accounts, "", eventValue))
      if (m.format) counts[m.format] = (counts[m.format] ?? 0) + 1;
    return counts;
  }, [source, accounts, eventValue]);

  // Avatar du joueur affiché ; son dernier match, s'il date d'avant les avatars, est relu une fois.
  const avatarInfo = useMemo(
    () => (accounts ? avatarOf(matches, accounts) : null),
    [matches, accounts],
  );
  const avatarTried = useRef(new Set<string>());
  useEffect(() => {
    const m = avatarInfo?.toRead;
    if (!m || avatarTried.current.has(m.roomid)) return;
    avatarTried.current.add(m.roomid);
    ensureAvatars(m).catch(() => {}); // échec : avatar par défaut, pas de nouvel essai
  }, [avatarInfo]);

  const list = useMemo(
    () =>
      sortMatches(
        filterMatches(source, accounts, tierValue, eventValue),
        matchSort,
        accounts,
      ),
    [source, accounts, tierValue, eventValue, matchSort],
  );

  // Actions (useCallback : mêmes fonctions d'un rendu à l'autre, pour que PlayerList ne se redessine pas)
  const selectPlayer = useCallback((id: string | null) => {
    setSelected(id);
    setInTrash(false);
    setReplay(null);
    setPage(1);
  }, []);
  const openTrash = useCallback(() => {
    setSelected(null);
    setInTrash(true);
    setReplay(null);
    setPage(1);
  }, []);

  return (
    <>
      <main className="cols">
        <Sidebar
          matches={matches}
          players={players}
          search={search}
          sort={playerSort}
          selected={view === "player" ? player!.id : null}
          inTrash={view === "trash"}
          allCount={matches.length}
          trashCount={trash.length}
          onSearch={setSearch}
          onSort={setPlayerSort}
          onSelect={selectPlayer}
          onTrash={openTrash}
        />
        <>
          {replay && (
            <ReplayPanel match={replay} onBack={() => setReplay(null)} />
          )}
          {/* Reste monté sous le lecteur : sélection et page conservées au retour */}
          <MatchPanel
            hidden={!!replay}
            onOpen={setReplay}
            onAllMatches={() => selectPlayer(null)}
            tierCounts={tierCounts}
            onAdd={() => setAdding(true)}
            view={view}
            player={player}
            avatar={avatarInfo?.avatar ?? null}
            players={players}
            list={list}
            tiers={tiers}
            tier={tierValue}
            sort={matchSort}
            events={events}
            event={eventValue}
            onEvent={(e) => {
              setEvent(e);
              setPage(1);
            }}
            page={page}
            onTier={(t) => {
              setTier(t);
              setPage(1);
            }}
            onSort={(s) => {
              setMatchSort(s);
              setPage(1);
            }}
            onPage={setPage}
            onSelectPlayer={selectPlayer}
          />
        </>
      </main>
      {adding && <AddReplayDialog onClose={() => setAdding(false)} />}
      {/* Suggestions des champs « événement » (ajout de replays, Move to event) */}
      <datalist id="events-list">
        {allEvents.map((e) => (
          <option value={e} key={e} />
        ))}
      </datalist>
    </>
  );
}
