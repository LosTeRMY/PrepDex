// Comptes liés d'un joueur (en-tête de la page joueur) : une puce par compte (× = le retirer du regroupement),
// et « + » qui ouvre une petite fenêtre pour lier un autre joueur ou compte à celui-ci (il garde son nom).

import { useState, type FormEvent } from "react";
import { toID } from "../lib/protocol";
import type { Player } from "../lib/types";
import { linkToPlayer, unlinkAccount } from "./actions";
import { CloseIcon, PlusIcon } from "./icons";

interface Props {
  player: Player;
  players: Player[];
}

export default function PlayerAccounts({ player, players }: Props) {
  const [linking, setLinking] = useState(false);
  const [target, setTarget] = useState("");
  const others = players.filter((p) => p.id !== player.id);

  function close() {
    setLinking(false);
    setTarget("");
  }

  // Joueur à lier : par son nom, sinon par l'un de ses comptes ; tous ses comptes rejoignent celui-ci.
  async function onLink(e: FormEvent) {
    e.preventDefault();
    const q = toID(target);
    const t =
      others.find((p) => toID(p.name) === q) ??
      others.find((p) => p.accounts.includes(q));
    if (!t) return alert(`No player or account named "${target}".`);
    await linkToPlayer(t, player);
    close();
  }

  return (
    <div className="accounts">
      <span className="accounts-label">Linked accounts:</span>
      {player.accounts.map((a) => (
        <span className="account-chip" key={a}>
          {a}
          {player.grouped && (
            <button
              type="button"
              title="Unlink this account"
              onClick={() => unlinkAccount(player, a)}>
              <CloseIcon />
            </button>
          )}
        </span>
      ))}
      <span className="link-wrap">
        <button
          type="button"
          className="add-account"
          title="Link an account"
          onClick={() => (linking ? close() : setLinking(true))}>
          <PlusIcon />
        </button>
        {linking && (
          <form className="link-popover" onSubmit={onLink}>
            <span className="link-title">Link account to {player.name}</span>
            <input
              list="link-players"
              placeholder="Player or account…"
              autoFocus
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && close()}
            />
            <datalist id="link-players">
              {others.map((p) => (
                <option value={p.name} key={p.id} />
              ))}
            </datalist>
            <div className="link-actions">
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button
                type="submit"
                className="primary"
                disabled={!target.trim()}>
                Link
              </button>
            </div>
          </form>
        )}
      </span>
    </div>
  );
}
