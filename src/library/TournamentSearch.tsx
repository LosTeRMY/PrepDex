// Onglet « From tournaments » de Add replays (étape 2b, provisoire) : lance la recherche des tournois
// DPP OU sur le forum Smogon et affiche le résultat brut, pour vérifier le moteur avant de faire l'écran
// définitif (cases à cocher, noms d'événement, ajout).

import { useState } from "react";
import { SMOGON_BASE, SmogonCheckError } from "../lib/smogon";
import { scanTournaments, type ScanResult } from "./tournaments";

const FROM_YEAR = 2022;
const TIER = "gen4ou";

export default function TournamentSearch({
  onBusy,
}: {
  onBusy: (busy: boolean) => void;
}) {
  const now = new Date().getFullYear();
  const years = Array.from({ length: now - FROM_YEAR + 1 }, (_, i) => now - i);
  const [year, setYear] = useState(0); // 0 : depuis 2022
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsCheck, setNeedsCheck] = useState(false);
  const [seconds, setSeconds] = useState(0);

  async function onSearch() {
    setResult(null);
    setError(null);
    setNeedsCheck(false);
    setProgress("Starting…");
    onBusy(true);
    const start = Date.now();
    try {
      setResult(
        await scanTournaments(
          { tier: TIER, fromYear: FROM_YEAR, year: year || undefined },
          setProgress,
        ),
      );
      setSeconds(Math.round((Date.now() - start) / 1000));
    } catch (e) {
      if (e instanceof SmogonCheckError) setNeedsCheck(true);
      else setError(`Failed: ${(e as Error).message}`);
    } finally {
      setProgress(null);
      onBusy(false);
    }
  }

  const busy = progress !== null;
  // Total sans doublons (un même replay peut être posté dans deux tournois)
  const total = new Set(result?.groups.flatMap((g) => g.ids)).size;

  // Provisoire (étape 2b) : résultat complet en fichier JSON, pour le comparer à Replay Bank
  function onDownload() {
    const data = result!.groups.map((g) => ({
      name: g.name,
      year: g.year,
      threads: g.threads.map(({ thread, ids }) => ({
        title: thread.title,
        url: thread.url,
        source: thread.source,
        ids,
      })),
    }));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }),
    );
    a.download = "tournaments-scan.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <>
      <div className="thread-row">
        <span className="tier-fixed">DPP OU</span>
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          disabled={busy}>
          <option value={0}>Since {FROM_YEAR}</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <button type="button" onClick={onSearch} disabled={busy}>
          Search
        </button>
      </div>
      <p className="meta">
        Searches the Smogon tournament forums. The first search takes a few
        minutes; the next ones only read what changed.
      </p>

      {progress && <p className="meta">{progress}</p>}
      {needsCheck && (
        <p>
          Smogon wants to check your browser.{" "}
          <a
            className="link"
            href={`${SMOGON_BASE}/forums/`}
            target="_blank"
            rel="noopener">
            Open Smogon ↗
          </a>
          , wait for the forum to show, then click Search again (what was
          already read is kept).
        </p>
      )}
      {error && <p>{error}</p>}

      {result && (
        <>
          <div
            className={`thread-result${result.groups.length ? "" : " none"}`}>
            <p className="thread-count">
              {result.groups.length} tournaments · {total} {TIER} replays
            </p>
            <p className="meta">
              {seconds} s · {result.opened} topics read ·{" "}
              <button type="button" className="linkbtn" onClick={onDownload}>
                Download result (JSON)
              </button>{" "}
              {result.failed > 0 && ` · ${result.failed} topics unreadable`}
            </p>
            <p className="meta">
              {result.sources
                .map((s) =>
                  s.error
                    ? `${s.name}: ${s.error}`
                    : `${s.name}: ${s.threads} topics (${s.pages} p.)`,
                )
                .join(" · ")}
            </p>
          </div>
          <div className="tournament-list">
            {result.groups.map((g) => (
              <details key={g.key}>
                <summary>
                  <b>{g.name}</b> · {g.year} · {g.threads.length} topic
                  {g.threads.length > 1 ? "s" : ""} · {g.ids.length} replays
                </summary>
                <ul>
                  {g.threads.map(({ thread, ids }) => (
                    <li key={thread.id} className="meta">
                      <a
                        className="link"
                        href={thread.url}
                        target="_blank"
                        rel="noopener">
                        {thread.title}
                      </a>{" "}
                      — {ids.length} · {thread.source}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </>
      )}
    </>
  );
}
