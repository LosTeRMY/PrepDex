// Petit bouton « copier en image » : copie l'élément visé tel qu'il est affiché (page en cours comprise),
// en PNG, dans le presse-papiers, prêt à coller dans Discord. Les éléments .no-capture sont exclus de l'image.

import { toBlob } from "html-to-image";
import { useState, type RefObject } from "react";
import { CheckIcon, CopyIcon } from "./icons";

export default function CopyImageButton({
  target,
}: {
  target: RefObject<HTMLElement | null>;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    const el = target.current;
    if (!el) return;
    try {
      // Fond de la page sous l'élément, sinon les zones transparentes deviennent noires ou blanches.
      const bg = getComputedStyle(document.body).backgroundColor;
      const png = toBlob(el, {
        pixelRatio: 2, // net sur les écrans haute définition et une fois agrandi dans Discord
        backgroundColor: bg,
        filter: (n) =>
          !(n instanceof Element && n.classList.contains("no-capture")),
      }).then((b) => {
        if (!b) throw new Error("empty image");
        return b;
      });
      // Promesse passée directement : la copie reste rattachée au clic pendant le rendu.
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": png }),
      ]);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 1500);
  }

  return (
    <button
      type="button"
      className="copy-img no-capture"
      title={state === "failed" ? "Copy failed" : "Copy as image"}
      onClick={copy}>
      {state === "copied" ? <CheckIcon /> : <CopyIcon />}
      {state === "copied" && <span>Copied</span>}
      {state === "failed" && <span>Failed</span>}
    </button>
  );
}
