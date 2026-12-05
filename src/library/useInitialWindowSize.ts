// Hook : à l'ouverture, met la fenêtre de la bibliothèque à 1366 × 768 (taille de référence, portables),
// sans dépasser l'écran disponible (barre des tâches exclue) : un écran plus petit l'aurait fait déborder.
// La fenêtre reste ensuite redimensionnable ; ui.css fixe un minimum de contenu utilisable.

import { useEffect } from "react";

const WIDTH = 1366;
const HEIGHT = 768;

export function useInitialWindowSize() {
  useEffect(() => {
    (async () => {
      const win = await chrome.windows.getCurrent();
      if (win.type !== "popup" || win.id == null) return; // ouverte dans un onglet : rien à faire
      const s = screen as Screen & { availLeft?: number; availTop?: number };
      const width = Math.min(WIDTH, s.availWidth);
      const height = Math.min(HEIGHT, s.availHeight);
      if (win.width === width && win.height === height) return;
      // Centrée dans la zone disponible, pour qu'aucun bord ne sorte de l'écran.
      await chrome.windows.update(win.id, {
        width,
        height,
        left: (s.availLeft ?? 0) + Math.round((s.availWidth - width) / 2),
        top: (s.availTop ?? 0) + Math.round((s.availHeight - height) / 2),
      });
    })();
  }, []);
}
