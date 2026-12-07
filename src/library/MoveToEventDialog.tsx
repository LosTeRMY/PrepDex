// Fenêtre « Move to event » (actions groupées) : range les matchs choisis dans un événement,
// existant (suggestions) ou nouveau ; champ vide = leur retire leur événement.
// Sert aussi à renommer un événement : on sélectionne tous ses matchs, puis on tape le nouveau nom.

import { useState } from "react";
import { setMatchesEvent } from "./actions";
import { matchCount } from "./data";
import { CloseIcon, MoveIcon } from "./icons";
import SuggestInput from "./SuggestInput";

export default function MoveToEventDialog({
  roomids,
  current,
  events,
  onClose,
  onDone,
}: {
  roomids: string[];
  current: string; // événement filtré, proposé comme point de départ (renommage)
  events: string[]; // suggestions (tous les événements de la bibliothèque)
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState(current);
  const [busy, setBusy] = useState(false);
  const empty = !text.trim();

  async function onMove() {
    setBusy(true);
    try {
      await setMatchesEvent(roomids, text);
      onDone();
    } catch (e) {
      alert(`Failed: ${(e as Error).message}`);
      setBusy(false);
    }
  }

  return (
    <div className="overlay">
      <div className="dialog narrow" role="dialog" aria-modal="true">
        <header className="dialog-head">
          <span className="dialog-icon">
            <MoveIcon />
          </span>
          <h2>Move {matchCount(roomids.length)} to an event</h2>
          <button
            type="button"
            className="side-icon"
            title="Close"
            onClick={onClose}
            disabled={busy}>
            <CloseIcon />
          </button>
        </header>
        <div className="dialog-body">
          <label className="field">
            <span className="field-label">Event</span>
            <SuggestInput
              suggestions={events}
              placeholder="e.g. DPP WCUP 2026"
              value={text}
              onChange={setText}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !busy) onMove();
              }}
              disabled={busy}
              autoFocus
            />
            <span className="meta">
              Pick an existing event or type a new name. Leave empty to remove
              them from their event.
            </span>
          </label>
        </div>
        <footer className="dialog-actions">
          <button type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            onClick={onMove}
            disabled={busy}>
            {busy ? "Moving…" : empty ? "Remove event" : "Move"}
          </button>
        </footer>
      </div>
    </div>
  );
}
