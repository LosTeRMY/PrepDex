// Fenêtre « Add replay » : un lien par ligne + événement facultatif, progression puis bilan.
// Interface provisoire : sera refaite avec la maquette.

import { useState } from "react";
import { addReplays, type AddReport } from "./actions";

export default function AddReplayDialog({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [event, setEvent] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const [report, setReport] = useState<AddReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null && !report;

  async function onAdd() {
    setReport(null);
    setError(null);
    setProgress("Starting…");
    // En cas d'erreur, la fenêtre redevient utilisable (pas de relance auto : une partie a pu être ajoutée).
    try {
      const r = await addReplays(text, event, (done, total) =>
        setProgress(`Adding ${Math.min(done + 1, total)}/${total}…`),
      );
      setReport(r);
    } catch (e) {
      setError(`Failed: ${(e as Error).message}`);
    } finally {
      setProgress(null);
    }
  }

  const c = report?.counts;
  const summary =
    c &&
    [
      [c.added, "added"],
      [c.updated, "updated with the event"],
      [c.present, "already in library"],
      [c.otherEvent, "already in another event"],
      [c.invalid, "invalid"],
      [c.notFound, "not found"],
    ]
      .filter(([n]) => n)
      .map(([n, label]) => `${n} ${label}`)
      .join(" · ");

  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>Add replays</h2>
        <input
          list="events-list"
          placeholder="Event (optional), e.g. DPP WCUP 2026"
          value={event}
          onChange={(e) => setEvent(e.target.value)}
          disabled={busy}
        />
        <textarea
          rows={10}
          placeholder="One replay link per line"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          autoFocus
        />
        {progress && <p className="meta">{progress}</p>}
        {error && <p>{error}</p>}
        {report && (
          <div className="report">
            <p>{summary || "No replay link found."}</p>
            {report.issues.length > 0 && (
              <ul>
                {report.issues.map((it, i) => (
                  <li key={i} className="meta">
                    {it.line} — {it.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={onClose} disabled={busy}>
            Close
          </button>
          <button
            type="button"
            className="primary"
            onClick={onAdd}
            disabled={busy || !text.trim()}>
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
