// État d'un match, affiché seulement quand il sort de l'ordinaire : live (point vert) / fetching… / not fetched ↻.
// Un replay enregistré n'affiche rien ici (bouton ▶ de MatchRow, ou la ligne dans l'onglet Teams).

import { useState } from "react";
import { CLIENT_URL } from "../lib/protocol";
import type { Match } from "../lib/types";

export default function StatusCell({ m }: { m: Match }) {
  const [retrying, setRetrying] = useState(false);

  if (m.status === "saved" && m.replayUrl) return null;
  if (m.status === "live") {
    return (
      <a
        className="tag live"
        href={`${CLIENT_URL}/${m.roomid}`}
        target="_blank"
        rel="noopener"
        title="Open on Showdown">
        live
      </a>
    );
  }
  if (m.status === "ended")
    return <span className="tag fetching">fetching…</span>;
  if (m.status === "missing") {
    async function retry() {
      setRetrying(true);
      await chrome.runtime.sendMessage({
        type: "retryReplay",
        roomid: m.roomid,
      });
    }
    return (
      <button className="tag missing" title="Retry fetching" onClick={retry}>
        {retrying ? "…" : "not fetched ↻"}
      </button>
    );
  }
  return <span className="tag">{m.status || "?"}</span>;
}
