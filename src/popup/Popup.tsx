// Le popup complet : assemble les composants, de haut en bas.

import {
  saveSettings,
  useSettings,
  useStorage,
  useStorageState,
  type Status,
} from "../shared/storage";
import StatusPill from "./StatusPill";
import TierChips from "./TierChips";
import DebugPanel from "./DebugPanel";
import RefreshButton from "./RefreshButton";
import { useEffect, useState } from "react";
import { allGroups } from "../lib/db";
import { autoGroups, FOLLOWED_KEY, GOTO_KEY } from "../shared/players";
import {
  ArrowUpRightIcon,
  BellIcon,
  BookOpenIcon,
  InfoIcon,
  LayersIcon,
  SettingsIcon,
} from "../library/icons";
import { SUPPORTED } from "./TierChips";

export default function Popup() {
  const settings = useSettings();
  const [status, statusLoaded] = useStorageState<Status>("status", {});
  const followed = useStorage<string[]>(FOLLOWED_KEY, []);
  // Nombre de joueurs suivis : un joueur regroupé sous plusieurs comptes compte pour un
  const [followedCount, setFollowedCount] = useState(0);
  useEffect(() => {
    // Joueurs à liens automatiques d'abord : ils comprennent les comptes liés à la main
    Promise.all([autoGroups(), allGroups()])
      .then((lists) => {
        const groups = lists.flat();
        const left = new Set(followed);
        let n = 0;
        for (const g of groups)
          if (g.accounts.some((a) => left.has(a))) {
            n++;
            for (const a of g.accounts) left.delete(a);
          }
        setFollowedCount(n + left.size);
      })
      .catch(() => setFollowedCount(followed.length));
  }, [followed]);

  async function openLibrary() {
    await chrome.runtime.sendMessage({ type: "openLibrary" });
    window.close();
  }
  // ⚙ et « Manage » : bibliothèque ouverte sur Settings
  async function openSettings() {
    await chrome.storage.local.set({
      [GOTO_KEY]: { page: "settings", at: Date.now() },
    });
    await openLibrary();
  }

  return (
    <>
      {/* Barre du haut : nom, pastille de statut, ⚙ (Settings de la bibliothèque) */}
      <header className="bar">
        <span className="brand">
          <img src="/icons/logo.svg" alt="" />
          PrepDex
        </span>
        <span className="spacer"></span>
        {/* Affichés une fois les réglages lus : pas de bascule visible à l'ouverture */}
        {settings.loaded && statusLoaded && (
          <StatusPill
            enabled={settings.enabled}
            connected={!!status.connected}
            onToggle={() => saveSettings({ enabled: !settings.enabled })}
          />
        )}
        <button
          type="button"
          className="pop-gear"
          title="Settings"
          aria-label="Settings"
          onClick={openSettings}>
          <SettingsIcon />
        </button>
      </header>

      {/* Interrupteur des notifications : icône, titre, sous-titre (maquette) */}
      <section className="block">
        <label className="pop-notif">
          <span className="set-ico">
            <BellIcon />
          </span>
          <span className="pop-text">
            <strong>Match notifications</strong>
            <span>Notify when a followed match starts.</span>
          </span>
          {settings.loaded && (
            <input
              type="checkbox"
              className="switch"
              checked={settings.notifications}
              onChange={(e) =>
                saveSettings({ notifications: e.target.checked })
              }
            />
          )}
        </label>
        {followedCount > 0 && (
          <p className="hint pop-hint">
            Following {followedCount} player
            {followedCount > 1 ? "s" : ""}, any tier ·{" "}
            <button type="button" className="linkbtn" onClick={openSettings}>
              Manage
            </button>
          </p>
        )}
      </section>

      {/* Tiers suivis */}
      <section className="block">
        <div className="pop-label">
          <span className="pop-label-ico">
            <LayersIcon />
          </span>
          Followed tiers
          <span
            className="set-info"
            title={`Notifications and tournament search support these ${SUPPORTED.length} tiers.`}>
            <InfoIcon />
          </span>
          <span className="pop-count">
            {settings.tiers.length} / {SUPPORTED.length}
          </span>
        </div>
        <TierChips
          tiers={settings.tiers}
          onChange={(tiers) => saveSettings({ tiers })}
        />
        {/* Rien de suivi : online ou pas, aucun match ne sera enregistré */}
        {settings.loaded && !settings.tiers.length && !followed.length && (
          <p className="hint">Nothing is being watched yet.</p>
        )}
      </section>

      {/* Boutons Open library / Refresh */}
      <section className="block row">
        <button className="primary" onClick={openLibrary}>
          <BookOpenIcon />
          Open library
          <ArrowUpRightIcon />
        </button>
        <RefreshButton disabled={!settings.enabled} />
      </section>

      {/* Debug (replié) : dernier sondage + journal */}
      <DebugPanel lastPollAt={status.lastPollAt} />
    </>
  );
}
