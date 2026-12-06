// Écran Replay (partie droite) : le lecteur officiel de Showdown, seul, sans l'interface de leur site.
// Il tourne dans une page « sandbox » de l'extension (sandbox/replay.html), seule autorisée à charger
// le script du lecteur ; le log est téléchargé à l'ouverture, rien n'est stocké.

import { useEffect, useRef, useState } from "react";
import type { Match } from "../lib/types";
import { fmtDay, fmtTime } from "./data";
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  ExternalIcon,
  LoaderIcon,
} from "./icons";

export default function ReplayPanel({
  match,
  onBack,
}: {
  match: Match;
  onBack: () => void;
}) {
  const id = match.replayUrl?.split("/").pop() ?? "";
  const frame = useRef<HTMLIFrameElement>(null);
  const [copied, setCopied] = useState(false);

  // Copie le lien du replay (à coller dans Discord…), avec « Copied » pendant 1,5 s.
  async function copyLink() {
    if (!match.replayUrl) return;
    await navigator.clipboard.writeText(match.replayUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  const [ready, setReady] = useState(false);

  // Icône de chargement jusqu'au signal du lecteur (log téléchargé et lecteur démarré, ou erreur).
  useEffect(() => {
    setReady(false);
    const onMessage = (e: MessageEvent) => {
      if (
        e.source === frame.current?.contentWindow &&
        e.data === "replay-ready"
      )
        setReady(true);
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  }, [id]);
  // Thème de l'app au moment de l'ouverture.
  const theme =
    document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const src = chrome.runtime.getURL(
    `sandbox/replay.html?id=${encodeURIComponent(id)}&theme=${theme}`,
  );

  return (
    <section className="detail">
      {/* Back | p1 vs p2, date, tier, événement | Copy link, Open in browser */}
      <header className="page-head viewer-head">
        <div className="viewer-title">
          <button type="button" className="back-btn" onClick={onBack}>
            <ArrowLeftIcon />
            Back
          </button>
          <span className="vsep" />
          <h1>
            {match.p1} vs {match.p2}
          </h1>
          {match.startedAt && (
            <span className="meta num">
              {fmtDay.format(match.startedAt)}{" "}
              <span className="time">{fmtTime.format(match.startedAt)}</span>
            </span>
          )}
          {match.format && <span className="tier">{match.format}</span>}
          {match.event && <span className="meta">{match.event}</span>}
        </div>
        <div className="page-actions">
          <button type="button" className="copy-link" onClick={copyLink}>
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? "Copied" : "Copy link"}
          </button>
          <a
            className="btn copy-link"
            href={match.replayUrl}
            target="_blank"
            rel="noopener">
            <ExternalIcon />
            Open in browser
          </a>
        </div>
      </header>
      <div className="replay-wrap">
        <iframe ref={frame} className="replay-frame" src={src} title="Replay" />
        {!ready && (
          <div className="replay-loading">
            <span className="loading">
              <LoaderIcon /> Loading replay…
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
