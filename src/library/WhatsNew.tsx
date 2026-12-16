// Écran d'accueil « What's new » (ouvert à l'ouverture de la bibliothèque), en trois onglets :
// - Overview : aperçu des deux cartes (5 tournois, 6 matchs), « View all N » ouvre l'onglet complet ;
// - Tournaments : tournois des tiers suivis actifs sur Smogon ces 14 derniers jours (ongoing.ts),
//   mis à jour tout seuls à l'ouverture si la dernière vérification (ou tentative automatique) date de plus
//   de 24 h, sinon au clic sur « Update » ; Add ajoute leurs replays sous le nom du tournoi ;
// - Matches : matchs commencés depuis l'ouverture précédente de la bibliothèque.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { roomidOfReplay } from "../lib/protocol";
import { SmogonCheckError } from "../lib/smogon";
import type { Match } from "../lib/types";
import { getSettings } from "../shared/settings";
import { useSettings, useStorage } from "../shared/storage";
import { addTournamentReplays } from "./actions";
import { EXPIRED_KEY } from "./expired";
import { eventsOf, fmtDay, paginate, timeAgo } from "./data";
import {
  ArrowRightIcon,
  DashboardIcon,
  ExternalIcon,
  GamepadIcon,
  LoaderIcon,
  PlusIcon,
  RefreshIcon,
  TrophyIcon,
} from "./icons";
import MatchRow from "./MatchRow";
import {
  checkableTiers,
  AUTO_EVERY,
  checkOngoing,
  ONGOING_AUTO_KEY,
  ONGOING_KEY,
  type OngoingCheck,
  type OngoingTournament,
} from "./ongoing";
import Pager from "./Pager";

interface Props {
  matches: Match[]; // bibliothèque (hors corbeille)
  since: number | null; // ouverture précédente de la bibliothèque (null = première fois)
  hidden: boolean; // lecteur ouvert par-dessus
  onAdd: () => void; // fenêtre « Add replays »
  onAllMatches: () => void;
  onOpen: (m: Match) => void; // replay dans le lecteur
  onSelectPlayer: (id: string) => void;
}

type Tab = "overview" | "tournaments" | "matches";

// Lignes de l'aperçu (onglet Overview)
const TOP_TOURNAMENTS = 5;
const TOP_MATCHES = 6;

export default function WhatsNew(props: Props) {
  const { matches, since } = props;
  const settings = useSettings();
  const tiers = checkableTiers(settings.tiers);
  const check = useStorage<OngoingCheck | null>(ONGOING_KEY, null);
  const [progress, setProgress] = useState<string | null>(null);
  // Adresse bloquée par la vérification de Smogon (à ouvrir dans un onglet), sinon null
  const [needsCheck, setNeedsCheck] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ key: string; text: string } | null>(
    null,
  );
  const [tab, setTab] = useState<Tab>("overview");
  const [page, setPage] = useState(1); // onglet Matches
  const [tPage, setTPage] = useState(1); // onglet Tournaments

  // Replays déjà dans la bibliothèque (enregistrés)
  const library = useMemo(
    () =>
      new Set(matches.filter((m) => m.status === "saved").map((m) => m.roomid)),
    [matches],
  );
  // Replays disparus de Showdown (expired.ts) : jamais comptés comme manquants
  const expiredList = useStorage<string[]>(EXPIRED_KEY, []);
  const missing = (t: OngoingTournament) =>
    t.ids.filter(
      (id) => !library.has(roomidOfReplay(id)) && !expiredList.includes(id),
    ).length;

  // Matchs commencés depuis la visite précédente, du plus récent au plus ancien
  const fresh = useMemo(
    () =>
      since === null
        ? []
        : matches
            .filter((m) => (m.startedAt ?? 0) >= since)
            .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0)),
    [matches, since],
  );
  const allEvents = useMemo(() => eventsOf(matches), [matches]); // suggestions de « Edit event »

  async function onCheck(tiers = settings.tiers) {
    setError(null);
    setNeedsCheck(null);
    setProgress("Starting…");
    try {
      await checkOngoing(tiers, setProgress);
    } catch (e) {
      if (e instanceof SmogonCheckError) setNeedsCheck(e.url);
      else setError(`Failed: ${(e as Error).message}`);
    } finally {
      setProgress(null);
    }
  }

  // Mise à jour automatique à l'arrivée : seulement si rien n'a été vérifié ni tenté depuis 24 h.
  // La tentative est notée avant de commencer : un échec (« Checking your browser ») ne relance pas avant 24 h.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    (async () => {
      const got = await chrome.storage.local.get([
        ONGOING_KEY,
        ONGOING_AUTO_KEY,
      ]);
      const last = Math.max(
        (got[ONGOING_KEY] as OngoingCheck | undefined)?.checkedAt ?? 0,
        (got[ONGOING_AUTO_KEY] as number | undefined) ?? 0,
      );
      const { tiers } = await getSettings();
      if (Date.now() - last < AUTO_EVERY || !checkableTiers(tiers).length)
        return;
      await chrome.storage.local.set({ [ONGOING_AUTO_KEY]: Date.now() });
      await onCheck(tiers);
    })();
  }, []);

  async function onAddTournament(t: OngoingTournament) {
    setAdding({ key: t.key, text: "Adding…" });
    try {
      const r = await addTournamentReplays(
        [{ ids: t.ids, eventText: t.name }],
        (done, total) =>
          setAdding({ key: t.key, text: `Adding ${done}/${total}…` }),
      );
      if (r.counts.notFound)
        alert(`${r.counts.notFound} replay(s) could not be downloaded.`);
    } catch (e) {
      alert(`Failed: ${(e as Error).message}`);
    } finally {
      setAdding(null);
    }
  }

  const busy = !!progress || !!adding;
  const items = check?.items ?? [];

  // « View all N → » : ouvre l'onglet complet
  const viewAll = (n: number, to: Tab) => (
    <button
      type="button"
      className="linkbtn view-all"
      onClick={() => setTab(to)}>
      View all {n}
      <ArrowRightIcon />
    </button>
  );

  // Carte des tournois : titre, nombre, date de vérification et Update, puis le tableau
  const tournamentsCard = (rows: OngoingTournament[], footer: ReactNode) => (
    <section className="ov-block card">
      <div className="block-title">
        <span className="title-ico">
          <TrophyIcon />
        </span>
        <h2>Ongoing tournaments</h2>
        {check && <span className="meta">{items.length} active</span>}
        <span className="block-tools">
          {progress ? (
            <span className="meta loading">
              <LoaderIcon /> {progress}
            </span>
          ) : (
            check && (
              <span className="meta">Checked {timeAgo(check.checkedAt)}</span>
            )
          )}
          <button
            type="button"
            className="small-btn"
            onClick={() => onCheck()}
            disabled={busy || !tiers.length}>
            <RefreshIcon />
            Update
          </button>
        </span>
      </div>
      {needsCheck && (
        <p className="notice">
          Smogon wants to check your browser.{" "}
          <a className="link" href={needsCheck} target="_blank" rel="noopener">
            Open Smogon ↗
          </a>
          , wait for the forum to show, then click Update again.
        </p>
      )}
      {error && <p className="notice">{error}</p>}
      {items.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>Tournament</th>
              <th>Tier</th>
              <th>Last activity</th>
              <th>Replays</th>
              <th className="r">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const n = missing(t);
              return (
                <tr key={t.key}>
                  <td className="strong">
                    {/* Nom : lien vers le topic le plus récent du tournoi */}
                    <span className="t-name">
                      <TrophyIcon />
                      {t.url ? (
                        <a
                          className="thread-link"
                          href={t.url}
                          target="_blank"
                          rel="noopener"
                          title="Open the latest thread on Smogon">
                          {t.name}
                        </a>
                      ) : (
                        t.name
                      )}
                    </span>
                  </td>
                  <td>
                    <span className="tier">{t.tier}</span>
                  </td>
                  <td className="meta">{timeAgo(t.lastPostAt)}</td>
                  <td>
                    {n ? (
                      <span className="pill warn">
                        Missing {n} replay{n > 1 ? "s" : ""}
                      </span>
                    ) : (
                      <span className="pill ok">In library</span>
                    )}
                  </td>
                  <td className="r">
                    <span className="t-actions">
                      {adding?.key === t.key ? (
                        <span className="meta loading">
                          <LoaderIcon /> {adding.text}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="small-btn"
                          onClick={() => onAddTournament(t)}
                          disabled={busy || !n}>
                          <PlusIcon />
                          Add
                        </button>
                      )}
                      {t.url && (
                        <a
                          className="small-btn icon-only"
                          href={t.url}
                          target="_blank"
                          rel="noopener"
                          title="Open the latest thread on Smogon"
                          aria-label="Open the latest thread on Smogon">
                          <ExternalIcon />
                        </a>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="card-empty">
          {!settings.tiers.length
            ? "No tier followed yet: add one in the popup."
            : !tiers.length
              ? "None of the tiers you follow (popup) can be checked: only OU (RBY to SV) and SV Ubers, UU, RU, NU, PU, LC."
              : check
                ? `No tournament active in the last 14 days (${check.tiers.join(", ")}).`
                : `Click Update to find the tournaments with activity in the last 14 days (${tiers.join(", ")}).`}
        </p>
      )}
      {footer}
    </section>
  );

  // Carte des matchs depuis la visite précédente
  const matchesCard = (rows: Match[], link: ReactNode, footer: ReactNode) => (
    <section className="ov-block card">
      <div className="block-title">
        <span className="title-ico">
          <GamepadIcon />
        </span>
        <h2>Matches since your last visit</h2>
        <span className="meta">{fresh.length} new</span>
        {link}
      </div>
      {fresh.length > 0 ? (
        <table className="matches">
          <thead>
            <tr>
              <th>Date</th>
              <th className="tier-cell">Tier</th>
              <th>Player 1</th>
              <th>Player 2</th>
              <th>Event</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <MatchRow
                key={m.roomid}
                m={m}
                view="all"
                accounts={null}
                onOpen={props.onOpen}
                onSelectPlayer={props.onSelectPlayer}
                events={allEvents}
              />
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty-state">
          <GamepadIcon />
          <strong>No new matches</strong>
          <span className="meta">
            {since === null
              ? "First visit: new matches will show here next time."
              : "No match was added since your last visit."}
          </span>
        </div>
      )}
      {footer}
    </section>
  );

  const allMatchesLink = (
    <button
      type="button"
      className="linkbtn view-all"
      onClick={props.onAllMatches}>
      View all matches
      <ArrowRightIcon />
    </button>
  );

  let body: ReactNode;
  if (tab === "tournaments") {
    const pg = paginate(items, tPage);
    body = tournamentsCard(
      pg.rows,
      <Pager page={pg.page} pages={pg.pages} onPage={setTPage} />,
    );
  } else if (tab === "matches") {
    const pg = paginate(fresh, page);
    body = matchesCard(
      pg.rows,
      allMatchesLink,
      <Pager page={pg.page} pages={pg.pages} onPage={setPage} />,
    );
  } else {
    body = (
      <>
        {tournamentsCard(
          items.slice(0, TOP_TOURNAMENTS),
          items.length > TOP_TOURNAMENTS && (
            <div className="card-foot">
              {viewAll(items.length, "tournaments")}
            </div>
          ),
        )}
        {matchesCard(
          fresh.slice(0, TOP_MATCHES),
          fresh.length > TOP_MATCHES
            ? viewAll(fresh.length, "matches")
            : allMatchesLink,
          null,
        )}
      </>
    );
  }

  return (
    <section className="detail cards" hidden={props.hidden}>
      <header className="page-head">
        <div className="title-line">
          <h1>What's new</h1>
          {since !== null && (
            <span className="meta">Since {fmtDay.format(since)}</span>
          )}
        </div>
        <div className="page-actions">
          <button type="button" className="primary" onClick={props.onAdd}>
            <PlusIcon />
            Add replays
          </button>
        </div>
      </header>

      {/* Onglets : aperçu, liste complète des tournois, liste complète des matchs */}
      <div className="tabs-row">
        <nav className="page-tabs" role="tablist">
          {(
            [
              ["overview", "Overview", <DashboardIcon />],
              ["tournaments", `Tournaments (${items.length})`, <TrophyIcon />],
              ["matches", `Matches (${fresh.length})`, <GamepadIcon />],
            ] as [Tab, string, ReactNode][]
          ).map(([t, label, icon]) => (
            <button
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? "active" : undefined}
              key={t}
              onClick={() => setTab(t)}>
              {icon}
              {label}
            </button>
          ))}
        </nav>
      </div>

      <div className="overview">{body}</div>
    </section>
  );
}
