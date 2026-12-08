// Hook : taille de la fenêtre bibliothèque. Proportions fixes (celles de la taille maximum, 1345 × 757, 16:9),
// entre une taille minimum (en dessous, la mise en page casse) et la taille maximum, sans dépasser l'écran.
// Chrome ne sait pas verrouiller les proportions pendant le redimensionnement : la fenêtre est corrigée
// juste après (chrome.windows.onBoundsChanged), et ramenée en taille normale si on l'agrandit (□ ou plein écran).

import { useEffect } from "react";

const MAX_W = 1345;
const MAX_H = 757;
const RATIO = MAX_W / MAX_H;
const MIN_W = 1020; // contenu minimum de 1000 px (ui.css) + bords de la fenêtre
const TOLERANCE = 2; // px : arrondis de Chrome, évite de corriger sa propre correction en boucle

type Size = { width: number; height: number };

// Taille aux bonnes proportions la plus proche de la largeur voulue, bornée par le min, le max et l'écran.
function fit(width: number): Size {
  const max = Math.min(
    MAX_W,
    screen.availWidth,
    Math.floor(screen.availHeight * RATIO),
  );
  const w = Math.round(Math.max(Math.min(width, max), Math.min(MIN_W, max)));
  return { width: w, height: Math.round(w / RATIO) };
}

// Position centrée dans la zone disponible de l'écran.
function centered(size: Size) {
  const s = screen as Screen & { availLeft?: number; availTop?: number };
  return {
    left: (s.availLeft ?? 0) + Math.round((s.availWidth - size.width) / 2),
    top: (s.availTop ?? 0) + Math.round((s.availHeight - size.height) / 2),
  };
}

export function useLibraryWindowSize() {
  useEffect(() => {
    let id: number | undefined;
    let last: Size = { width: 0, height: 0 }; // dernière taille acceptée
    let disposed = false; // fenêtre démontée pendant l'initialisation : ne pas s'abonner

    const onBounds = (win: chrome.windows.Window) => {
      const wid = win.id;
      if (wid == null || wid !== id || win.width == null || win.height == null)
        return;
      // Agrandie (□, double-clic sur la barre de titre) ou plein écran : retour à la taille maximum.
      if (win.state === "maximized" || win.state === "fullscreen") {
        const size = fit(MAX_W);
        last = size;
        chrome.windows.update(wid, {
          state: "normal",
          ...size,
          ...centered(size),
        });
        return;
      }
      // Le côté le plus modifié décide (bord gauche/droit : largeur ; bord haut/bas : hauteur ; coin : largeur).
      const dw = Math.abs(win.width - last.width);
      const dh = Math.abs(win.height - last.height);
      const size = fit(dh > dw ? win.height * RATIO : win.width);
      last = size;
      if (
        Math.abs(size.width - win.width) <= TOLERANCE &&
        Math.abs(size.height - win.height) <= TOLERANCE
      )
        return;
      chrome.windows.update(wid, size);
    };

    (async () => {
      const win = await chrome.windows.getCurrent();
      if (disposed) return;
      if (win.type !== "popup" || win.id == null) return; // ouverte dans un onglet : rien à faire
      id = win.id;
      // À l'ouverture : taille maximum (ou plus petite si l'écran l'impose), centrée.
      const size = fit(MAX_W);
      last = size;
      await chrome.windows.update(id, {
        state: "normal",
        ...size,
        ...centered(size),
      });
      if (disposed) return;
      chrome.windows.onBoundsChanged.addListener(onBounds);
    })();

    return () => {
      disposed = true;
      chrome.windows.onBoundsChanged.removeListener(onBounds);
    };
  }, []);
}
