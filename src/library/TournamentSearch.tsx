// Onglet « From tournaments » de Add replays : recherche des tournois d'un tier (OU de chaque génération, autres tiers SV)
// sur le forum Smogon, sur une plage d'années, puis liste par tournoi à cocher.
// Les tournois où il manque des replays sont en tête et cochés ; ceux déjà dans la bibliothèque, en bas et décochés. Chaque tournoi est ajouté sous son propre nom d'événement
// (le nom du tournoi, modifiable). L'ajout lui-même (bouton Add, bilan) est fait par AddReplayDialog.

import { useEffect, useMemo, useRef, useState } from "react";
import { allMatches } from "../lib/db";
import { roomidOfReplay } from "../lib/protocol";
import { SmogonCheckError } from "../lib/smogon";
import type { Match } from "../lib/types";
import { TIERS } from "../lib/smogon-forums";
import { useStorage } from "../shared/storage";
import { EXPIRED_KEY } from "./expired";
import { PencilIcon } from "./icons";
import {
  scanTournaments,
  type FoundGroup,
  type ScanResult,
} from "./tournaments";

const FROM_YEAR = 2022;

export interface TournamentBatch {
  ids: string[];
  eventText: string;
}

// Matchs déjà dans la bibliothèque (enregistrés, pas à la corbeille)
async function libraryRoomids(): Promise<Set<string>> {
  const all = (await allMatches()) as Match[];
  return new Set(
    all
      .filter((m) => m.status === "saved" && !m.deletedAt)
      .map((m) => m.roomid),
  );
}

const toggle = <T,>(set: Set<T>, v: T) => {
  const next = new Set(set);
  if (next.has(v)) next.delete(v);
  else next.add(v);
  return next;
};

export default function TournamentSearch({
  disabled,
  refresh,
  onBusy,
  onSelection,
  onChoice,
}: {
  disabled: boolean;
  refresh: unknown; // change après un ajout : on recompte ce qui est déjà dans la bibliothèque
  onBusy: (busy: boolean) => void;
  onSelection: (batches: TournamentBatch[]) => void;
  onChoice: () => void; // choix de l'utilisateur modifié (recherche, cases, noms)
}) {
  const now = new Date().getFullYear();
  const years = Array.from({ length: now - FROM_YEAR + 1 }, (_, i) => now - i);
  const [tier, setTier] = useState("gen4ou");
  const [from, setFrom] = useState(FROM_YEAR);
  const [to, setTo] = useState(now);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Adresse bloquée par la vérification de Smogon (à ouvrir dans un onglet), sinon null
  const [needsCheck, setNeedsCheck] = useState<string | null>(null);
  // Choix de l'utilisateur, par tournoi (clé) et par topic (id)
  const [off, setOff] = useState<Set<string>>(new Set()); // tournois décochés
  const [offThreads, setOffThreads] = useState<Set<number>>(new Set()); // topics décochés
  const [names, setNames] = useState<Map<string, string>>(new Map()); // noms d'événement modifiés
  const [open, setOpen] = useState<Set<string>>(new Set()); // tournois dépliés
  const [library, setLibrary] = useState<Set<string>>(new Set());
  const expiredList = useStorage<string[]>(EXPIRED_KEY, []);
  const expired = useMemo(() => new Set(expiredList), [expiredList]);
  const [editing, setEditing] = useState<string | null>(null); // tournoi dont on renomme l'événement
  const cancelEdit = useRef(false);

  useEffect(() => {
    libraryRoomids().then(setLibrary);
  }, [refresh, result]);

  async function onSearch() {
    setResult(null);
    setError(null);
    setNeedsCheck(null);
    setOff(new Set());
    setOffThreads(new Set());
    setNames(new Map());
    setOpen(new Set());
    setProgress("Starting…");
    onBusy(true);
    try {
      const [r, lib] = await Promise.all([
        scanTournaments({ tier, from, to }, setProgress),
        libraryRoomids(),
      ]);
      // Tri figé à la recherche (la liste ne bouge pas pendant un ajout) : ce qui manque d'abord,
      // puis ce qui est déjà dans la bibliothèque, décoché
      const complete = (g: FoundGroup) =>
        g.ids.every((id) => lib.has(roomidOfReplay(id)) || expired.has(id));
      r.groups.sort((a, b) => Number(complete(a)) - Number(complete(b)));
      setOff(new Set(r.groups.filter(complete).map((g) => g.key)));
      setLibrary(lib);
      setResult(r);
    } catch (e) {
      if (e instanceof SmogonCheckError) setNeedsCheck(e.url);
      else setError(`Failed: ${(e as Error).message}`);
    } finally {
      setProgress(null);
      onBusy(false);
    }
  }

  // Replays d'un tournoi : ceux de ses topics cochés, sans doublons ; sans les replays disparus
  // de Showdown (expired.ts), comptés à part (« · 219 expired »)
  const allIdsOf = (g: FoundGroup, offT: Set<number>) => [
    ...new Set(
      g.threads.filter((t) => !offT.has(t.thread.id)).flatMap((t) => t.ids),
    ),
  ];
  const idsOf = (g: FoundGroup, offT: Set<number>) =>
    allIdsOf(g, offT).filter((id) => !expired.has(id));
  const nameOf = (g: FoundGroup) => names.get(g.key) ?? g.name;

  // Sélection transmise à la fenêtre (bouton Add)
  const batches = useMemo<TournamentBatch[]>(
    () =>
      (result?.groups ?? [])
        .filter((g) => !off.has(g.key))
        .map((g) => ({
          ids: idsOf(g, offThreads),
          eventText: names.get(g.key) ?? g.name,
        }))
        .filter((b) => b.ids.length),
    [result, off, offThreads, names, expired],
  );
  useEffect(() => onSelection(batches), [batches, onSelection]);
  // Seulement les changements faits par l'utilisateur (pas la liste « expired » mise à jour pendant un ajout)
  useEffect(() => onChoice(), [result, off, offThreads, names, onChoice]);

  // Provisoire (étape 3) : résultat et mémoire des topics en fichier JSON, pour comparer avec Replay Bank
  async function onDownload() {
    const { smogonThreads } = await chrome.storage.local.get("smogonThreads");
    const data = {
      tier,
      groups: result!.groups.map((g) => ({
        name: g.name,
        year: g.year,
        threads: g.threads.map(({ thread, ids }) => ({
          id: thread.id,
          title: thread.title,
          source: thread.source,
          ids,
        })),
      })),
      cache: smogonThreads, // tous les topics listés (même écartés), pour savoir pourquoi un topic manque
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data)], { type: "application/json" }),
    );
    a.download = `tournaments-${tier}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const busy = progress !== null || disabled;
  const groups = result?.groups ?? [];
  const online = to >= now; // l'année en cours est incluse : vérification sur Smogon
  const total = new Set(groups.flatMap((g) => g.ids)).size;

  return (
    <>
      <div className="thread-row">
        <label className="field">
          <span className="field-label">Tier</span>
          <select
            value={tier}
            onChange={(e) => {
              setTier(e.target.value);
              setResult(null); // la liste affichée était celle d'un autre tier
            }}
            disabled={busy}>
            {TIERS.map((t) => (
              <option key={t.tier} value={t.tier}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">From</span>
          <select
            value={from}
            onChange={(e) => {
              const y = Number(e.target.value);
              setFrom(y);
              if (to < y) setTo(y);
            }}
            disabled={busy}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">To</span>
          <select
            value={to}
            onChange={(e) => setTo(Number(e.target.value))}
            disabled={busy}>
            {years
              .filter((y) => y >= from)
              .map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
          </select>
        </label>
        <button type="button" onClick={onSearch} disabled={busy}>
          Search
        </button>
      </div>
      {!result && (
        <p className="meta">
          {online
            ? `Includes ${now}: checks the Smogon tournament forums for new threads (a few seconds to a minute).`
            : "Past years only: instant, from the tournaments already known."}
        </p>
      )}

      {progress && <p className="meta">{progress}</p>}
      {needsCheck && (
        <p>
          Smogon wants to check your browser.{" "}
          <a className="link" href={needsCheck} target="_blank" rel="noopener">
            Open Smogon ↗
          </a>
          , wait for the forum to show, then click Search again (what was
          already read is kept).
        </p>
      )}
      {error && <p>{error}</p>}

      {result && (
        <>
          <div className={`thread-result${groups.length ? "" : " none"}`}>
            <p className="thread-count">
              {groups.length
                ? `${groups.length} tournaments · ${total} ${tier} replays`
                : `No ${tier} tournament found`}
            </p>
            {result.failed > 0 && (
              <p className="meta">
                {result.failed} threads could not be read (retried at the next
                search).
              </p>
            )}
            {result.sources.some((s) => s.error) && (
              <p className="meta">
                Not read:{" "}
                {result.sources
                  .filter((s) => s.error)
                  .map((s) => s.name)
                  .join(", ")}
              </p>
            )}
          </div>

          {groups.length > 0 && (
            <>
              <p className="meta">
                Each tournament is saved as its own event (name editable).{" "}
                <button
                  type="button"
                  className="linkbtn"
                  onClick={() => setOff(new Set())}
                  disabled={busy}>
                  Select all
                </button>{" "}
                ·{" "}
                <button
                  type="button"
                  className="linkbtn"
                  onClick={() => setOff(new Set(groups.map((g) => g.key)))}
                  disabled={busy}>
                  Select none
                </button>
              </p>
              <div className="tournament-list">
                {groups.map((g) => {
                  const ids = idsOf(g, offThreads);
                  const gone = allIdsOf(g, offThreads).length - ids.length;
                  const have = ids.filter((id) =>
                    library.has(roomidOfReplay(id)),
                  ).length;
                  const checked = !off.has(g.key);
                  const isOpen = open.has(g.key);
                  return (
                    <div
                      key={g.key}
                      className={`tournament${checked ? "" : " off"}`}>
                      <div className="tournament-row">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setOff(toggle(off, g.key))}
                          disabled={busy}
                          title="Add this tournament"
                        />
                        {/* Nom d'événement : texte, crayon au survol pour le modifier.
                            Entrée ou clic ailleurs valide, Échap annule. */}
                        {editing === g.key ? (
                          <input
                            className="tournament-name"
                            defaultValue={nameOf(g)}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") {
                                cancelEdit.current = true;
                                e.currentTarget.blur();
                              }
                            }}
                            onBlur={(e) => {
                              const value = e.currentTarget.value.trim();
                              setEditing(null);
                              if (cancelEdit.current)
                                cancelEdit.current = false;
                              else if (value)
                                setNames(new Map(names).set(g.key, value));
                            }}
                          />
                        ) : (
                          <span className="tournament-name" title={nameOf(g)}>
                            <span className="tournament-label">
                              {nameOf(g)}
                            </span>
                            <button
                              type="button"
                              className="del"
                              title="Rename the event"
                              onClick={() => setEditing(g.key)}
                              disabled={busy || !checked}>
                              <PencilIcon />
                            </button>
                          </span>
                        )}
                        <span className="meta">{g.year}</span>
                        <span className="meta num">
                          {ids.length} replay{ids.length > 1 ? "s" : ""}
                          {gone > 0 && ` · ${gone} expired`}
                        </span>
                        <span
                          className={
                            "pill " + (have === ids.length ? "ok" : "warn")
                          }>
                          {have === ids.length
                            ? "In library"
                            : `Missing ${ids.length - have}`}
                        </span>
                        <button
                          type="button"
                          className="linkbtn"
                          onClick={() => setOpen(toggle(open, g.key))}
                          title="Show the threads">
                          {isOpen ? "▾" : "▸"} {g.threads.length} thread
                          {g.threads.length > 1 ? "s" : ""}
                        </button>
                      </div>
                      {isOpen && (
                        <ul className="tournament-topics">
                          {g.threads.map(({ thread, ids: tids }) => (
                            <li key={thread.id} className="meta">
                              <label>
                                <input
                                  type="checkbox"
                                  checked={!offThreads.has(thread.id)}
                                  onChange={() =>
                                    setOffThreads(toggle(offThreads, thread.id))
                                  }
                                  disabled={busy || !checked}
                                />{" "}
                                {tids.length} ·{" "}
                              </label>
                              <a
                                className="link"
                                href={thread.url}
                                target="_blank"
                                rel="noopener">
                                {thread.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
              {/* Discret : sert à refaire la base livrée avec l'extension (npm run seed) */}
              <p className="export-link">
                <button type="button" className="linkbtn" onClick={onDownload}>
                  Export (JSON)
                </button>
              </p>
            </>
          )}
        </>
      )}
    </>
  );
}
