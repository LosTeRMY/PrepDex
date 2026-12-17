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
import { useAlts } from "./useAlts";
import { useMatches } from "./useMatches";
import { useLibraryWindowSize } from "./useLibraryWindowSize";
import Sidebar from "./Sidebar";
import AddReplayDialog from "./AddReplayDialog";
import MatchPanel from "./MatchPanel";
import ReplayPanel from "./ReplayPanel";
import Settings from "./Settings";
import { useStorage } from "../shared/storage";
import { GOTO_KEY, type LibraryGoto } from "../shared/players";
import WhatsNew from "./WhatsNew";
import { mainNames, NameContext } from "./names";
import type { Match } from "../lib/types";
import type { View } from "./MatchRow";

// Ouverture précédente de la bibliothèque (écran What's new) : lue une seule fois au chargement de la page,
// puis remplacée par maintenant. null = première ouverture.
const previousVisit: Promise<number | null> = chrome.storage.local
  .get("lastVisit")
  .then(async (r) => {
    await chrome.storage.local.set({ lastVisit: Date.now() });
    return (r.lastVisit as number | undefined) ?? null;
  });

export default function Library() {
  useLibraryWindowSize();
  const { matches, trash, groups: savedGroups } = useMatches();
  // Regroupements de l'utilisateur, plus les alts liés automatiquement
  const { alts, groups } = useAlts(matches, savedGroups);

  // État de la vue
  // Joueur sélectionné : id d'un joueur ou d'un de ses comptes, null = tous.
  // Retrouvé par ses comptes, il reste sélectionné quand on le regroupe avec d'autres.
  const [selected, setSelected] = useState<string | null>(null);
  const [inTrash, setInTrash] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [playerSort, setPlayerSort] = useState<PlayerSort>("recent");
  const [tier, setTier] = useState(""); // tier de la page joueur et de la Corbeille
  // Tier d'All matches : filtre aussi la liste des joueurs à gauche ; jamais modifié depuis une page joueur
  const [listTier, setListTier] = useState("");
  const [matchSort, setMatchSort] = useState<MatchSort>("date");
  const [event, setEvent] = useState(""); // événement filtré, "" = tous
  const [replay, setReplay] = useState<Match | null>(null); // replay ouvert dans le lecteur (liste ou page joueur)
  const [adding, setAdding] = useState(false); // fenêtre « Add replays »
  const [home, setHome] = useState(true); // écran What's new, page d'accueil (ouverture de la bibliothèque)
  const [settingsOpen, setSettingsOpen] = useState(false); // page Settings
  const [since, setSince] = useState<number | null | undefined>(undefined); // visite précédente
  useEffect(() => {
    previousVisit.then(setSince);
  }, []);

  // Données calculées (useMemo : recalculées seulement si leurs entrées changent)
  const players = useMemo(
    () => buildPlayers(matches, groups),
    [matches, groups],
  );
  const tiers = useMemo(() => tiersOf(matches), [matches]);
  const listTierValue = tiers.includes(listTier) ? listTier : "";
  // Barre latérale : seulement les joueurs qui ont des matchs dans le tier d'All matches (nombre = matchs de ce tier)
  const sidePlayers = useMemo(
    () =>
      listTierValue
        ? buildPlayers(
            matches.filter((m) => m.format === listTierValue),
            groups,
          )
        : players,
    [matches, groups, players, listTierValue],
  );
  // Nom principal des comptes regroupés, affiché dans les tableaux de matchs
  const nameOf = useMemo(() => mainNames(groups), [groups]);
  const player = selected
    ? (players.find(
        (p) => p.id === selected || p.accounts.includes(selected),
      ) ?? null)
    : null;

  // Joueur disparu ou corbeille vidée : on retombe sur All matches.
  const view: View =
    inTrash && trash.length ? "trash" : player ? "player" : "all";
  const accounts = view === "player" ? player!.accounts : null;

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

  // Page joueur : toujours un seul tier (l'usage de plusieurs générations mélangées ne veut rien dire) :
  // le tier choisi s'il est parmi ceux du joueur, sinon celui où il a le plus de matchs.
  const tierValue = tierCounts
    ? tierCounts[tier]
      ? tier
      : (Object.entries(tierCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "")
    : view === "all"
      ? listTierValue
      : tiers.includes(tier)
        ? tier
        : "";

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
        view === "all" ? "date" : matchSort, // All matches : pas de menu Sort, toujours du plus récent au plus ancien
        accounts,
      ),
    [source, accounts, tierValue, eventValue, matchSort, view],
  );

  // Actions (useCallback : mêmes fonctions d'un rendu à l'autre, pour que PlayerList ne se redessine pas)
  // Joueur ouvert depuis All matches, What's new ou la Corbeille : sa page part du tier d'All matches ;
  // depuis une autre page joueur (adversaire), elle garde le tier en cours
  const fromList = useRef({ view, listTier });
  fromList.current = { view, listTier };
  const selectPlayer = useCallback((id: string | null) => {
    if (id && fromList.current.view !== "player")
      setTier(fromList.current.listTier);
    setHome(false);
    setSettingsOpen(false);
    setSelected(id);
    setInTrash(false);
    setReplay(null);
    setPage(1);
  }, []);
  const openTrash = useCallback(() => {
    setHome(false);
    setSettingsOpen(false);
    setSelected(null);
    setInTrash(true);
    setReplay(null);
    setPage(1);
  }, []);
  const openHome = useCallback(() => {
    setHome(true);
    setSettingsOpen(false);
    setSelected(null);
    setInTrash(false);
    setReplay(null);
  }, []);
  const openSettings = useCallback(() => {
    setHome(false);
    setSettingsOpen(true);
    setSelected(null);
    setInTrash(false);
    setReplay(null);
  }, []);

  // « Manage » dans le popup : ouvre Settings (demande récente seulement, puis effacée)
  const goto = useStorage<LibraryGoto | null>(GOTO_KEY, null);
  useEffect(() => {
    if (goto?.page !== "settings") return;
    if (Date.now() - goto.at < 10_000) openSettings();
    chrome.storage.local.remove(GOTO_KEY);
  }, [goto, openSettings]);

  return (
    <NameContext.Provider value={nameOf}>
      <main className="cols">
        <Sidebar
          players={sidePlayers}
          search={search}
          sort={playerSort}
          home={home}
          settings={settingsOpen}
          selected={
            !home && !settingsOpen && view === "player" ? player!.id : null
          }
          inTrash={!home && !settingsOpen && view === "trash"}
          allCount={matches.length}
          trashCount={trash.length}
          onSearch={setSearch}
          onSort={setPlayerSort}
          onSelect={selectPlayer}
          onTrash={openTrash}
          onHome={openHome}
          onSettings={openSettings}
        />
        <>
          {replay && (
            <ReplayPanel match={replay} onBack={() => setReplay(null)} />
          )}
          {/* Reste monté sous le lecteur : sélection et page conservées au retour */}
          {home ? (
            since !== undefined && (
              <WhatsNew
                hidden={!!replay}
                matches={matches}
                since={since}
                onAdd={() => setAdding(true)}
                onAllMatches={() => selectPlayer(null)}
                onOpen={setReplay}
                onSelectPlayer={selectPlayer}
              />
            )
          ) : settingsOpen ? (
            <Settings
              matches={matches}
              players={players}
              autoLinked={alts.toLink.length}
              onSelectPlayer={selectPlayer}
            />
          ) : (
            <MatchPanel
              hidden={!!replay}
              onOpen={setReplay}
              onOpenRoom={(roomid) =>
                setReplay(matches.find((m) => m.roomid === roomid) ?? null)
              }
              alts={alts}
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
              allEvents={allEvents}
              event={eventValue}
              onEvent={(e) => {
                setEvent(e);
                setPage(1);
              }}
              page={page}
              onTier={(t) => {
                if (view === "all") setListTier(t);
                else setTier(t);
                setPage(1);
              }}
              onSort={(s) => {
                setMatchSort(s);
                setPage(1);
              }}
              onPage={setPage}
              onSelectPlayer={selectPlayer}
            />
          )}
        </>
      </main>
      {adding && (
        <AddReplayDialog events={allEvents} onClose={() => setAdding(false)} />
      )}
    </NameContext.Provider>
  );
}
