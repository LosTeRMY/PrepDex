// Page Settings (lien en pied de la barre latérale ; « Manage » dans le popup), deux colonnes de cartes :
// - Notifications : interrupteur et tiers suivis, les mêmes réglages que le popup ;
// - Followed players : joueurs à cloche (notifiés dans tous les tiers), un par joueur regroupé, retrait de la cloche ;
// - Data : export / import de la bibliothèque ;
// - Report a bug : topic PrepDex sur Smogon ;
// - App information : version, auteur, non-affiliation.

import type { ChangeEvent, ReactNode } from "react";
import type { Match, Player } from "../lib/types";
import TierChips, { SUPPORTED } from "../popup/TierChips";
import { FOLLOWED_KEY, hasAny, setInList } from "../shared/players";
import { saveSettings, useSettings, useStorage } from "../shared/storage";
import { exportLibrary, importLibrary } from "./actions";
import { fmtDay } from "./data";
import {
  BellIcon,
  BellOffIcon,
  BugIcon,
  DatabaseIcon,
  DownloadIcon,
  ExternalIcon,
  InfoIcon,
  LayersIcon,
  LinkIcon,
  SettingsIcon,
  UploadIcon,
  UsersIcon,
} from "./icons";

// Topic PrepDex sur Smogon (bouton Report a bug ; vide = profil de l'auteur)
const TOPIC_URL =
  "https://www.smogon.com/forums/threads/prepdex-tournament-scouting-smogtours-notifications-chrome-extension.3792607/";
const AUTHOR = {
  name: "Emeral",
  url: "https://www.smogon.com/forums/members/emeral.72767/",
};
const VERSION = chrome.runtime.getManifest().version;

interface Props {
  matches: Match[]; // pour l'import (doublons)
  players: Player[];
  autoLinked: number; // alts liés automatiquement
  onSelectPlayer: (id: string) => void;
}

// En-tête de carte : icône dans un carré teinté, titre, sous-titre, et à droite un interrupteur ou un compteur
function CardHead(props: {
  icon: ReactNode;
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="set-head">
      <span className="set-ico">{props.icon}</span>
      <div>
        <h2>{props.title}</h2>
        {props.sub && <p>{props.sub}</p>}
      </div>
      {props.children && <div className="set-aside">{props.children}</div>}
    </div>
  );
}

export default function Settings({
  matches,
  players,
  autoLinked,
  onSelectPlayer,
}: Props) {
  const settings = useSettings();
  const followed = useStorage<string[]>(FOLLOWED_KEY, []);

  // Un joueur par ligne (regroupement compris), dernier match en premier, puis les comptes suivis sans match
  const rows = players
    .filter((p) => hasAny(followed, p.accounts))
    .sort((a, b) => (b.last ?? 0) - (a.last ?? 0));
  const covered = new Set(rows.flatMap((p) => p.accounts));
  const orphans = followed.filter((a) => !covered.has(a));
  const count = rows.length + orphans.length;

  async function onImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const n = await importLibrary(file, matches);
      alert(`${n} matches imported.`);
    } catch (err) {
      alert(`Import failed: ${(err as Error).message}`);
    }
    e.target.value = ""; // permet de réimporter le même fichier
  }

  const unfollowBtn = (name: string, accounts: string[]) => (
    <button
      type="button"
      className="small-btn icon-only"
      title={`Stop notifications for ${name}`}
      onClick={() => setInList(FOLLOWED_KEY, accounts, false)}>
      <BellOffIcon />
    </button>
  );
  const playerCell = (name: string, link?: () => void) => (
    <span className="set-player">
      <span className="initial">{name.charAt(0).toUpperCase()}</span>
      {link ? (
        <button type="button" className="plink" onClick={link}>
          {name}
        </button>
      ) : (
        name
      )}
    </span>
  );

  return (
    <section className="detail cards">
      <header className="page-head set-page-head">
        <span className="set-ico big">
          <SettingsIcon />
        </span>
        <div>
          <h1>Settings</h1>
          <p className="meta">
            Configure notifications, manage your data and get app information.
          </p>
        </div>
      </header>

      <div className="overview settings">
        <div className="set-cols">
          <div className="set-col">
            <section className="card set-card">
              <CardHead
                icon={<BellIcon />}
                title="Notifications"
                sub="Get notified when a followed match starts.">
                {settings.loaded && (
                  <label className="switch-row" title="Match notifications">
                    <input
                      type="checkbox"
                      className="switch"
                      aria-label="Match notifications"
                      checked={settings.notifications}
                      onChange={(e) =>
                        saveSettings({ notifications: e.target.checked })
                      }
                    />
                  </label>
                )}
              </CardHead>
              <p className="set-note">
                <InfoIcon />
                This controls all match notifications, for both followed tiers
                and followed players.
              </p>
              <div className="set-body set-split">
                <div className="set-label">
                  <span className="set-label-ico">
                    <LayersIcon />
                  </span>
                  Followed tiers
                  <span
                    className="set-info"
                    title={`Notifications and tournament search support these ${SUPPORTED.length} tiers.`}>
                    <InfoIcon />
                  </span>
                  <span className="meta">
                    {settings.tiers.length} / {SUPPORTED.length} tiers
                  </span>
                </div>
                <TierChips
                  tiers={settings.tiers}
                  onChange={(tiers) => saveSettings({ tiers })}
                />
                <p className="set-help">
                  Matches in followed tiers are saved automatically.
                </p>
              </div>
            </section>

            <section className="card set-card">
              <CardHead
                icon={<UsersIcon />}
                title="Followed players"
                sub="Receive matches from these players in all tiers, in addition to followed tiers.">
                {count} player{count === 1 ? "" : "s"}
              </CardHead>
              <div className="set-body">
                {count ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Player</th>
                        <th className="num">Matches</th>
                        <th>Last match</th>
                        <th className="actions-cell"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((p) => (
                        <tr key={p.id}>
                          <td>
                            {playerCell(p.name, () => onSelectPlayer(p.id))}
                          </td>
                          <td className="num">{p.count}</td>
                          <td>{p.last ? fmtDay.format(p.last) : "—"}</td>
                          <td className="actions-cell">
                            {unfollowBtn(p.name, p.accounts)}
                          </td>
                        </tr>
                      ))}
                      {orphans.map((a) => (
                        <tr key={a}>
                          <td>{playerCell(a)}</td>
                          <td className="num">0</td>
                          <td>—</td>
                          <td className="actions-cell">
                            {unfollowBtn(a, [a])}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="empty-state">
                    {/* Illustration de la maquette : nuage lavande (forme fournie par l'utilisateur, docs/Nuage.svg), icône au milieu, petits traits en haut à droite */}
                    <span className="empty-cloud" aria-hidden="true">
                      <svg className="cloud" viewBox="0 -4 113 63">
                        <path d="M16 59A16 16 0 0 1 12.04 27.5A26 26 0 0 1 55.79 7.04A24.5 24.5 0 0 1 94.42 25.07A17 17 0 1 1 96 59Z" />
                        <path
                          className="rays"
                          d="M88.4 3.2 88.9-2.8M92 5l4.3-4.3M94 9.1l6-.5"
                        />
                      </svg>
                      <UsersIcon />
                    </span>
                    <strong>No followed players</strong>
                    <p className="meta">
                      Use the bell on a player's page to follow them.
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>

          <div className="set-col">
            <section className="card set-card">
              <CardHead
                icon={<LinkIcon />}
                title="Link alts automatically"
                sub={
                  settings.autoLinkAlts && autoLinked
                    ? `${autoLinked} alt${autoLinked === 1 ? "" : "s"} recognized from Smogon threads. Turn off to unlink them.`
                    : "Recognized from the pairings in Smogon threads."
                }>
                {settings.loaded && (
                  <label
                    className="switch-row"
                    title="Link alts automatically">
                    <input
                      type="checkbox"
                      className="switch"
                      aria-label="Link alts automatically"
                      checked={settings.autoLinkAlts}
                      onChange={(e) =>
                        saveSettings({ autoLinkAlts: e.target.checked })
                      }
                    />
                  </label>
                )}
              </CardHead>
            </section>

            <section className="card set-card">
              <CardHead
                icon={<DatabaseIcon />}
                title="Data"
                sub="Export or import your PrepDex library."
              />
              <div className="set-body set-rows">
                <div className="set-row">
                  <button
                    type="button"
                    className="small-btn"
                    onClick={exportLibrary}>
                    <DownloadIcon />
                    Export library
                  </button>
                  <span className="meta">
                    Download a backup of your library as a JSON file.
                  </span>
                </div>
                <div className="set-row">
                  <label className="small-btn btn">
                    <UploadIcon />
                    Import library
                    <input
                      type="file"
                      accept="application/json"
                      hidden
                      onChange={onImport}
                    />
                  </label>
                  <span className="meta">
                    Restore a backup made with Export library.
                  </span>
                </div>
              </div>
            </section>

            <section className="card set-card">
              <CardHead
                icon={<BugIcon />}
                title="Report a bug"
                sub="Found a problem or have a suggestion? Let us know on Smogon."
              />
              <div className="set-body">
                <a
                  className="set-link-btn"
                  href={TOPIC_URL || AUTHOR.url}
                  target="_blank"
                  rel="noreferrer">
                  Open the PrepDex thread on Smogon
                  <ExternalIcon />
                </a>
              </div>
            </section>

            <section className="card set-card">
              <CardHead icon={<InfoIcon />} title="App information" />
              <div className="set-body set-rows set-info-rows">
                <div className="set-row">
                  <span className="set-key">Version</span>
                  <span className="version-pill">v{VERSION}</span>
                </div>
                <div className="set-row">
                  <span className="set-key">Made by</span>
                  <a
                    className="set-author"
                    href={AUTHOR.url}
                    target="_blank"
                    rel="noreferrer">
                    {AUTHOR.name} on Smogon
                    <ExternalIcon />
                  </a>
                </div>
                <p className="set-disclaimer">
                  Not affiliated with Smogon or Pokémon Showdown.
                </p>
              </div>
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}
