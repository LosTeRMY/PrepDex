// Fenêtre « Add replays », deux façons d'ajouter :
// - From link : un lien par ligne ;
// - From thread : l'adresse d'un topic Smogon, dont on lit toutes les pages pour y trouver les replays du tier choisi.
// Événement facultatif, progression puis bilan. Interface provisoire : sera refaite avec la maquette.

import { useCallback, useState } from "react";
import {
  fetchThreadReplays,
  formatOfReplayId,
  SmogonCheckError,
  threadUrlFromInput,
  type ThreadReplays,
} from "../lib/smogon";
import {
  addReplays,
  addThreadReplays,
  addTournamentReplays,
  moveToEvent,
  type AddReport,
} from "./actions";
import { formatsOf } from "../lib/smogon-forums";
import { savePairings } from "./pairingStore";
import { CheckIcon, CloseIcon, InfoIcon, PlusIcon } from "./icons";

// Au-delà, un message explique que le téléchargement est volontairement lent
const SLOW_ADD = 500;
// Vitesse mesurée : environ 2 000 replays par minute (1 minute au moins)
const minutesFor = (n: number) => Math.max(1, Math.round(n / 2000));
import TournamentSearch, { type TournamentBatch } from "./TournamentSearch";
import SuggestInput from "./SuggestInput";

type Mode = "link" | "thread" | "tournaments";

export default function AddReplayDialog({
  onClose,
  events,
}: {
  onClose: () => void;
  events: string[]; // suggestions du champ « Save as event »
}) {
  const [mode, setMode] = useState<Mode>("link");
  const [text, setText] = useState("");
  const [threadText, setThreadText] = useState("");
  const [tier, setTier] = useState("gen4ou");
  const [thread, setThread] = useState<ThreadReplays | null>(null);
  const [event, setEvent] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const [bigAdd, setBigAdd] = useState(0); // ajout de 500+ replays en attente de confirmation (nombre), 0 = aucun
  const [report, setReport] = useState<AddReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Adresse bloquée par la vérification de Smogon (à ouvrir dans un onglet), sinon null
  const [needsCheck, setNeedsCheck] = useState<string | null>(null);
  const [moved, setMoved] = useState(0); // replays déplacés dans l'événement demandé, après confirmation
  const [scanBusy, setScanBusy] = useState(false); // recherche de tournois en cours
  const busy = progress !== null || scanBusy;
  const [batches, setBatches] = useState<TournamentBatch[]>([]); // tournois cochés (From tournaments)
  // Un choix modifié après un ajout efface le bilan : le bouton Add revient pour la nouvelle sélection
  const onChoice = useCallback(() => setReport(null), []);
  const batchCount = new Set(batches.flatMap((b) => b.ids)).size;

  const threadUrl = threadUrlFromInput(threadText);
  const wanted = tier.trim().toLowerCase();
  // Formats acceptés : le tier et ses variantes (SV OU : aussi gen9predlcou, gen9dlc1ou), comme From tournaments
  const accepted = wanted ? formatsOf(wanted) : null;
  const threadIds =
    thread?.replayIds.filter(
      (id) => !accepted || accepted.has(formatOfReplayId(id)),
    ) ?? [];

  function switchMode(m: Mode) {
    setMode(m);
    setReport(null);
    setError(null);
    setNeedsCheck(null);
  }

  // En cas d'erreur, la fenêtre redevient utilisable (pas de relance auto : une partie a pu être ajoutée).
  async function run(task: () => Promise<void>) {
    setReport(null);
    setMoved(0);
    setError(null);
    setNeedsCheck(null);
    setProgress("Starting…");
    try {
      await task();
    } catch (e) {
      if (e instanceof SmogonCheckError) setNeedsCheck(e.url);
      else setError(`Failed: ${(e as Error).message}`);
    } finally {
      setProgress(null);
    }
  }

  const onProgress = (done: number, total: number) => {
    setProgress(`Adding ${done}/${total}…`);
  };

  // Lit le topic : titre, pages, replays.
  const onFind = () =>
    run(async () => {
      setThread(null);
      const t = await fetchThreadReplays(threadUrl!, (page, pages) =>
        setProgress(`Reading page ${page}/${pages}…`),
      );
      setThread(t);
      await savePairings(new Map([[threadUrl!, t.pairings]])); // pour reconnaître les alts
    });

  // 500+ replays : confirmation d'abord (téléchargement volontairement lent)
  const addCount =
    mode === "link"
      ? text.split("\n").filter((l) => l.trim()).length
      : mode === "thread"
        ? threadIds.length
        : batchCount;
  const onAdd = () => (addCount >= SLOW_ADD ? setBigAdd(addCount) : startAdd());
  const startAdd = () =>
    run(async () =>
      setReport(
        mode === "link"
          ? await addReplays(text, event, onProgress)
          : mode === "thread"
            ? await addThreadReplays(threadIds, event, onProgress)
            : await addTournamentReplays(batches, onProgress),
      ),
    );

  // Bilan : le nombre d'ajouts en gros, le reste en détails.
  const c = report?.counts;
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
  const changed = c ? c.added + c.updated + moved : 0;
  // Événements actuels des replays déjà rangés ailleurs : « DPP WCUP 2026 », ou « A, B and 3 others »
  const otherList = [...new Set(report?.otherEvents.map((o) => o.event))];
  const otherNames =
    otherList.length > 2
      ? `${otherList.slice(0, 2).join(", ")} and ${otherList.length - 2} other${otherList.length > 3 ? "s" : ""}`
      : otherList.join(", ");
  // Déplacement confirmé : chaque replay rejoint l'événement demandé pour lui (un par tournoi).
  const moveTarget = report?.event ?? "their tournaments";
  const onMove = () =>
    run(async () => {
      const r = report!;
      setProgress("Moving…");
      const byTarget = new Map<string, string[]>();
      for (const o of r.otherEvents)
        byTarget.set(o.to, [...(byTarget.get(o.to) ?? []), o.roomid]);
      for (const [to, roomids] of byTarget) await moveToEvent(roomids, to);
      setReport(r);
      setMoved(r.otherEvents.length);
    });
  const total = c ? Object.values(c).reduce((a, b) => a + b, 0) : 0;
  const headline = !c
    ? ""
    : changed
      ? [
          c.added && `${plural(c.added, "replay")} added`,
          c.updated && `${plural(c.updated, "replay")} given the event`,
          moved && `${plural(moved, "replay")} moved to ${moveTarget}`,
        ]
          .filter(Boolean)
          .join(" · ")
      : total === 0
        ? "No replay link found"
        : c.present === total
          ? `Nothing new: ${total === 1 ? "this replay was" : `all ${total} replays were`} already in your library`
          : "Nothing added";
  const details =
    c &&
    [
      changed > 0 || c.present !== total
        ? c.present && `${c.present} already in library`
        : 0,
      !moved &&
        c.otherEvent &&
        `${c.otherEvent} already in another event (${otherNames})`,
      c.invalid && `${c.invalid} invalid`,
      c.expired && `${c.expired} expired`,
      c.notFound && `${c.notFound} not found`,
    ]
      .filter(Boolean)
      .join(" · ");

  // Replays ignorés car d'un autre format, comptés par format : « 1 gen4uu, 2 gen3ou ».
  const ignored = new Map<string, number>();
  for (const id of thread?.replayIds ?? []) {
    const f = formatOfReplayId(id);
    if (accepted && !accepted.has(f)) ignored.set(f, (ignored.get(f) ?? 0) + 1);
  }
  const others = [...ignored.values()].reduce((a, b) => a + b, 0);
  const ignoredText = [...ignored]
    .map(([f, n]) => `${n} ${f || "unknown format"}`)
    .join(", ");
  const canAdd =
    mode === "link"
      ? !!text.trim()
      : mode === "thread"
        ? !!thread && threadIds.length > 0
        : batchCount > 0;

  return (
    // Un clic à côté ne ferme pas la fenêtre (on y saisit des liens, des noms…) : seulement Close / Done
    <div className="overlay">
      <div
        className={`dialog${mode === "tournaments" ? " wide" : ""}`}
        onClick={(e) => e.stopPropagation()}>
        <header className="dialog-head">
          <span className="dialog-icon">
            <PlusIcon />
          </span>
          <h2>Add replays</h2>
          <button
            type="button"
            className="side-icon"
            title="Close"
            onClick={onClose}
            disabled={busy}>
            <CloseIcon />
          </button>
        </header>
        <div className="dialog-tabs" role="tablist">
          {(
            [
              ["link", "From link"],
              ["thread", "From thread"],
              ["tournaments", "From tournaments"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className={mode === m ? "active" : ""}
              onClick={() => switchMode(m)}
              disabled={busy}>
              {label}
            </button>
          ))}
        </div>
        <div className="dialog-body">
          {mode === "tournaments" && (
            <TournamentSearch
              disabled={progress !== null}
              refresh={report}
              onBusy={setScanBusy}
              onSelection={setBatches}
              onChoice={onChoice}
            />
          )}

          {mode === "thread" && (
            <>
              <div className="thread-row">
                <label className="field thread-url">
                  <span className="field-label">Smogon thread link</span>
                  <input
                    placeholder="https://www.smogon.com/forums/threads/…"
                    value={threadText}
                    onChange={(e) => {
                      setThreadText(e.target.value);
                      setThread(null);
                      setReport(null);
                    }}
                    disabled={busy}
                    autoFocus
                  />
                </label>
                <label className="field thread-tier">
                  <span className="field-label">Tier</span>
                  <input
                    placeholder="All"
                    title="Only replays of this format, e.g. gen4ou. Empty: all formats."
                    value={tier}
                    onChange={(e) => {
                      setTier(e.target.value);
                      setReport(null);
                    }}
                    disabled={busy}
                  />
                </label>
                <button
                  type="button"
                  onClick={onFind}
                  disabled={busy || !threadUrl}>
                  Find replays
                </button>
              </div>
              {threadText.trim() && !threadUrl && (
                <p className="meta">Not a Smogon thread link.</p>
              )}
              {/* Résultat de la lecture du topic : nombre bien visible, puis titre et détails */}
              {thread && (
                <div
                  className={`thread-result${threadIds.length ? "" : " none"}`}>
                  <p className="thread-count">
                    {threadIds.length > 0 && <CheckIcon />}
                    {threadIds.length
                      ? `${threadIds.length} ${wanted ? `${wanted} ` : ""}replay${threadIds.length > 1 ? "s" : ""} found`
                      : `No ${wanted ? `${wanted} ` : ""}replay found`}
                  </p>
                  {thread.title && (
                    <p className="thread-title">{thread.title}</p>
                  )}
                  <p className="meta">
                    {thread.pages} page{thread.pages > 1 ? "s" : ""} read
                    {others > 0 &&
                      ` · ignored (other format${ignored.size > 1 ? "s" : ""}): ${ignoredText}`}
                  </p>
                </div>
              )}
            </>
          )}

          {mode === "link" && (
            <label className="field">
              <span className="field-label">Replay links</span>
              <textarea
                rows={8}
                placeholder="https://replay.pokemonshowdown.com/smogtours-gen4ou-123456"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setReport(null);
                }}
                disabled={busy}
                autoFocus
              />
              <span className="meta">
                Paste one or more Pokémon Showdown replay links, one per line.
              </span>
            </label>
          )}

          {/* Nom d'événement, choisi par l'utilisateur (vide par défaut ; le titre du topic est souvent long).
            From thread : affiché une fois les replays trouvés, juste avant « Add ». */}
          {(mode === "link" || (mode === "thread" && thread)) && (
            <label className="field">
              <span className="field-label">Save as event (optional)</span>
              <SuggestInput
                suggestions={events}
                placeholder="e.g. DPP WCUP 2026"
                value={event}
                onChange={(v) => {
                  setEvent(v);
                  setReport(null);
                }}
                disabled={busy}
              />
              <span className="meta">
                Name these replays will get in your library, e.g. DPP WCUP 2026.
              </span>
            </label>
          )}

          {progress && <p className="meta">{progress}</p>}
          {needsCheck && (
            <p>
              Smogon wants to check your browser.{" "}
              <a
                className="link"
                href={needsCheck}
                target="_blank"
                rel="noopener">
                Open Smogon ↗
              </a>
              , wait for the forum to show, then click Find replays again.
            </p>
          )}
          {error && <p>{error}</p>}
          {/* Bilan de l'ajout, dans le même encadré que le résultat d'un topic */}
          {report && (
            <div className={`thread-result${changed ? "" : " neutral"}`}>
              <p className="thread-count">
                {changed > 0 && <CheckIcon />}
                {headline}
              </p>
              {details && <p className="meta">{details}</p>}
              {/* Replays déjà dans un autre événement : déplacés seulement sur confirmation */}
              {!moved && report.otherEvents.length > 0 && (
                <div>
                  <button type="button" onClick={onMove} disabled={busy}>
                    Move {report.otherEvents.length > 1 ? "them" : "it"} to{" "}
                    {moveTarget}
                  </button>
                </div>
              )}
              {report.issues.length > 0 && (
                <details className="report">
                  <summary className="meta">
                    Show the replays to check ({report.issues.length})
                  </summary>
                  <ul>
                    {report.issues.map((it, i) => (
                      <li key={i} className="meta">
                        {it.line} — {it.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>
        {bigAdd > 0 && (
          <div className="overlay">
            <div className="dialog narrow" role="alertdialog" aria-modal="true">
              <header className="dialog-head">
                <span className="dialog-icon">
                  <InfoIcon />
                </span>
                <h2>Add {bigAdd.toLocaleString("en")} replays?</h2>
              </header>
              <div className="dialog-body">
                <p>
                  To avoid overloading Pokémon Showdown's replay server, replays
                  are being archived a few at a time. This takes about{" "}
                  {minutesFor(bigAdd)} minute{minutesFor(bigAdd) > 1 ? "s" : ""}
                  , depending on your connection. Keep this window open until
                  it's done.
                </p>
              </div>
              <footer className="dialog-actions">
                <button type="button" onClick={() => setBigAdd(0)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setBigAdd(0);
                    startAdd();
                  }}>
                  Add replays
                </button>
              </footer>
            </div>
          </div>
        )}
        <footer className="dialog-actions">
          {report ? (
            // Ajout terminé : un seul bouton, pour fermer
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose} disabled={busy}>
                Close
              </button>
              <button
                type="button"
                className="primary"
                onClick={onAdd}
                disabled={busy || !canAdd}>
                {mode === "thread" && thread
                  ? `Add ${plural(threadIds.length, "replay")}`
                  : mode === "tournaments" && batchCount
                    ? `Add ${plural(batchCount, "replay")} (${plural(batches.length, "tournament")})`
                    : "Add"}
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
