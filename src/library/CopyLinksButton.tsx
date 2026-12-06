// Boutons de copie des liens de replay, un par ligne, prêts à coller (Discord, document, onglet From link) :
// - « page » : les matchs de la page affichée (15 au plus) ;
// - « all » : toute la liste filtrée (toutes pages), avec confirmation au-delà de 500 liens.
// Les matchs sans replay (en cours…) sont ignorés.

import { useState } from "react";
import type { Match } from "../lib/types";
import { CheckIcon, CopyIcon } from "./icons";

const CONFIRM_ABOVE = 500; // au-delà, on demande confirmation (copie sans filtre faite par erreur)

export default function CopyLinksButton({
  list,
  scope,
}: {
  list: Match[];
  scope: "page" | "all";
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const links = list.flatMap((m) =>
    m.status === "saved" && m.replayUrl ? [m.replayUrl] : [],
  );
  if (!links.length) return null;

  async function copy() {
    if (
      scope === "all" &&
      links.length > CONFIRM_ABOVE &&
      !confirm(`Copy ${links.length} links?`)
    )
      return;
    try {
      await navigator.clipboard.writeText(links.join("\n"));
      setState("copied");
    } catch {
      setState("failed"); // permission refusée…
    }
    setTimeout(() => setState("idle"), 1500);
  }

  const n = `${links.length} link${links.length > 1 ? "s" : ""}`;
  return (
    <button
      type="button"
      className="copy-link"
      onClick={copy}
      title={
        scope === "page"
          ? "Copy the replay links of this page, one per line"
          : "Copy the replay links of the whole list (all pages), one per line"
      }>
      {state === "copied" ? <CheckIcon /> : <CopyIcon />}
      {state === "copied"
        ? "Copied"
        : state === "failed"
          ? "Copy failed"
          : scope === "page"
            ? `Copy page (${n})`
            : `Copy all (${n})`}
    </button>
  );
}
