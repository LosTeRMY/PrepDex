// Bouton Refresh : interroge le serveur tout de suite.
// Grisé pendant la requête et quand la surveillance est en pause.

import { useState } from "react";
import { RefreshIcon } from "../library/icons";

export default function RefreshButton({ disabled }: { disabled: boolean }) {
  const [busy, setBusy] = useState(false); // état local : true pendant la requête

  async function refresh() {
    setBusy(true);
    try {
      await chrome.runtime.sendMessage({ type: "pollNow" });
    } catch {
      // service worker injoignable : on rend juste le bouton à nouveau cliquable
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      title="Query the server now"
      disabled={disabled || busy}
      onClick={refresh}>
      <RefreshIcon />
      Refresh
    </button>
  );
}
