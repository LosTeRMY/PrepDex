// Écran d'accueil « What's new » (ouvert à l'ouverture de la bibliothèque) :
// - Ongoing tournaments : tournois des tiers suivis actifs sur Smogon ces 14 derniers jours (ongoing.ts),
//   mis à jour tout seuls à l'ouverture si la dernière vérification (ou tentative automatique) date de plus
//   de 24 h, sinon au clic sur « Update » ; Add ajoute leurs replays sous le nom du tournoi ;
// - Matches since your last visit : matchs commencés depuis l'ouverture précédente de la bibliothèque.

import { useEffect, useMemo, useRef, useState } from "react";
import { roomidOfReplay } from "../lib/protocol";
import { SMOGON_BASE, SmogonCheckError } from "../lib/smogon";
import type { Match } from "../lib/types";
import { getSettings } from "../shared/settings";
import { useSettings, useStorage } from "../shared/storage";
import { addTournamentReplays } from "./actions";
import { EXPIRED_KEY } from "./expired";
import { eventsOf, fmtDay, paginate, timeAgo } from "./data";
import { ArrowRightIcon, LoaderIcon, PlusIcon } from "./icons";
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

export default function WhatsNew(props: Props) {
  const { matches, since } = props;
  const settings = useSettings();
  const tiers = checkableTiers(settings.tiers);
  const check = useStorage<OngoingCheck | null>(ONGOING_KEY, null);
  const [progress, setProgress] = useState<string | null>(null);
  const [needsCheck, setNeedsCheck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ key: string; text: string } | null>(
    null,
  );
  const [page, setPage] = useState(1);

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
  const pg = paginate(fresh, page);
  const allEvents = useMemo(() => eventsOf(matches), [matches]); // suggestions de « Edit event »

  async function onCheck(tiers = settings.tiers) {
    setError(null);
    setNeedsCheck(false);
    setProgress("Starting…");
    try {
      await checkOngoing(tiers, setProgress);
    } catch (e) {
      if (e instanceof SmogonCheckError) setNeedsCheck(true);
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

  return (
    <section className="detail" hidden={props.hidden}>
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

      <div className="overview">
        {/* Tournois en cours */}
        <section className="ov-block">
          <div className="block-title">
            <h2>Ongoing tournaments</h2>
            {check && <span className="meta">{items.length} active</span>}
            <span className="block-tools">
              {progress ? (
                <span className="meta loading">
                  <LoaderIcon /> {progress}
                </span>
              ) : (
                check && (
                  <span className="meta">
                    Checked {timeAgo(check.checkedAt)}
                  </span>
                )
              )}
              <button
                type="button"
                className="small-btn"
                onClick={() => onCheck()}
                disabled={busy || !tiers.length}>
                Update
              </button>
            </span>
          </div>
          {needsCheck && (
            <p className="notice">
              Smogon wants to check your browser.{" "}
              <a
                className="link"
                href={`${SMOGON_BASE}/forums/`}
                target="_blank"
                rel="noopener">
                Open Smogon ↗
              </a>
              , wait for the forum to show, then click Update again.
            </p>
          )}
          {error && <p className="notice">{error}</p>}
          <div className="card">
            {items.length > 0 ? (
              <table>
                <thead>
                  <tr>
                    <th>Tournament</th>
                    <th>Tier</th>
                    <th>Last activity</th>
                    <th>Replays</th>
                    <th className="r">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((t) => {
                    const n = missing(t);
                    return (
                      <tr key={t.key}>
                        <td className="strong">
                          {/* Nom : lien vers le topic le plus récent du tournoi */}
                          {t.url ? (
                            <a
                              className="thread-link"
                              href={t.url}
                              target="_blank"
                              rel="noopener"
                              title={`Open the latest thread on Smogon`}>
                              {t.name}
                            </a>
                          ) : (
                            t.name
                          )}
                        </td>
                        <td>
                          <span className="tier">{t.tier}</span>
                        </td>
                        <td className="meta">
                          {t.round && `${t.round} · `}
                          {timeAgo(t.lastPostAt)}
                        </td>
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
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="card-empty">
                {!tiers.length
                  ? "None of the tiers you follow (popup) can be checked: only the OU tiers, RBY to SV."
                  : check
                    ? `No tournament active in the last 14 days (${check.tiers.join(", ")}).`
                    : `Click Update to find the tournaments with activity in the last 14 days (${tiers.join(", ")}).`}
              </p>
            )}
          </div>
        </section>

        {/* Matchs depuis la visite précédente */}
        <section className="ov-block">
          <div className="block-title">
            <h2>Matches since your last visit</h2>
            <span className="meta">{fresh.length} new</span>
            <button
              type="button"
              className="linkbtn view-all"
              onClick={props.onAllMatches}>
              View all matches
              <ArrowRightIcon />
            </button>
          </div>
          <div className="card">
            {fresh.length > 0 ? (
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Tier</th>
                    <th>Player 1</th>
                    <th>Player 2</th>
                    <th>Event</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((m) => (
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
              <p className="card-empty">
                {since === null
                  ? "First visit: new matches will show here next time."
                  : "No new match since your last visit."}
              </p>
            )}
          </div>
          <Pager page={pg.page} pages={pg.pages} onPage={setPage} />
        </section>
      </div>
    </section>
  );
}
