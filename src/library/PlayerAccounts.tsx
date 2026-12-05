// Comptes d'un joueur (en-tête de la vue joueur) : rattacher à un autre joueur, retirer un compte, renommer.
// Interface provisoire : sera refaite avec la maquette.

import { useState } from "react";
import { toID } from "../lib/protocol";
import type { Player } from "../lib/types";
import { linkToPlayer, renamePlayer, unlinkAccount } from "./actions";

interface Props {
  player: Player;
  players: Player[];
  onSelectPlayer: (id: string) => void;
}

export default function PlayerAccounts({
  player,
  players,
  onSelectPlayer,
}: Props) {
  const [linking, setLinking] = useState(false);
  const [target, setTarget] = useState("");
  const others = players.filter((p) => p.id !== player.id);

  async function onRename() {
    const name = prompt("Player name:", player.name);
    if (name === null) return;
    const err = await renamePlayer(player, name);
    if (err) alert(err);
  }

  // Joueur choisi : par son nom, sinon par l'un de ses comptes.
  async function onLink() {
    const q = toID(target);
    const t =
      others.find((p) => toID(p.name) === q) ??
      others.find((p) => p.accounts.includes(q));
    if (!t) return alert(`No player named "${target}".`);
    await linkToPlayer(player, t);
    setLinking(false);
    setTarget("");
    onSelectPlayer(t.accounts[0]); // on suit le joueur principal
  }

  return (
    <div className="accounts">
      <span className="meta">Accounts:</span>
      {player.accounts.map((a) => (
        <span className="tag" key={a}>
          {a}
          {player.grouped && (
            <button
              className="linkbtn"
              type="button"
              title="Remove this account"
              onClick={() => unlinkAccount(player, a)}>
              ×
            </button>
          )}
        </span>
      ))}
      {linking ? (
        <>
          <input
            list="link-players"
            placeholder="Main player…"
            autoFocus
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onLink()}
          />
          <datalist id="link-players">
            {others.map((p) => (
              <option value={p.name} key={p.id} />
            ))}
          </datalist>
          <button type="button" onClick={onLink} disabled={!target.trim()}>
            Link
          </button>
          <button
            className="linkbtn"
            type="button"
            onClick={() => setLinking(false)}>
            Cancel
          </button>
        </>
      ) : (
        <button
          className="linkbtn"
          type="button"
          onClick={() => setLinking(true)}>
          Link to player…
        </button>
      )}
      <button className="linkbtn" type="button" onClick={onRename}>
        Rename
      </button>
    </div>
  );
}
