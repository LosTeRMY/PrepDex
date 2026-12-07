// Bouton « Copy links » : copie les liens de replay, un par ligne, prêts à coller (Discord, document, onglet From link).
// 1er clic : les matchs de la page affichée (15 au plus) ; 2e clic dans les 4 secondes : toute la liste filtrée
// (toutes pages), avec confirmation au-delà de 500 liens. Les matchs sans replay (en cours…) sont ignorés.

import { useRef, useState } from "react";
import type { Match } from "../lib/types";
import { CheckIcon, CopyIcon } from "./icons";

const CONFIRM_ABOVE = 500; // au-delà, on demande confirmation (copie sans filtre faite par erreur)
const AGAIN = 4000; // délai pour le 2e clic (ms)

const linksOf = (list: Match[]) =>
  list.flatMap((m) =>
    m.status === "saved" && m.replayUrl ? [m.replayUrl] : [],
  );

export default function CopyLinksButton({
  page,
  all,
}: {
  page: Match[]; // matchs de la page affichée
  all: Match[]; // toute la liste filtrée
}) {
  // page : la page vient d'être copiée (un 2e clic copie tout) ; all : tout a été copié
  const [state, setState] = useState<"idle" | "page" | "all" | "failed">(
    "idle",
  );
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pageLinks = linksOf(page);
  const allLinks = linksOf(all);
  if (!allLinks.length) return null;

  async function copy() {
    // Une seule page, ou 2e clic : toute la liste
    const toAll =
      state === "page" ||
      !pageLinks.length ||
      allLinks.length === pageLinks.length;
    const links = toAll ? allLinks : pageLinks;
    if (
      toAll &&
      links.length > CONFIRM_ABOVE &&
      !confirm(`Copy ${links.length} links?`)
    )
      return;
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(links.join("\n"));
      setState(toAll ? "all" : "page");
    } catch {
      setState("failed"); // permission refusée…
    }
    timer.current = setTimeout(() => setState("idle"), AGAIN);
  }

  const n = (k: number) => `${k} link${k > 1 ? "s" : ""}`;
  return (
    <button
      type="button"
      className="copy-link"
      onClick={copy}
      title={
        state === "page"
          ? `Click again to copy all ${n(allLinks.length)} (all pages)`
          : `Click: copy the replay links of this page (${n(pageLinks.length)}). Click twice: copy all ${n(allLinks.length)}.`
      }>
      {state === "page" || state === "all" ? <CheckIcon /> : <CopyIcon />}
      {state === "page"
        ? `${pageLinks.length} copied · again for all`
        : state === "all"
          ? `All ${allLinks.length} copied`
          : state === "failed"
            ? "Copy failed"
            : "Copy links"}
    </button>
  );
}
