// Comptes liés d'un joueur (en-tête de la page joueur) : une puce par compte (× = le retirer du regroupement),
// autant que la largeur le permet puis « +N more » (petite fenêtre avec tous les comptes) : l'en-tête et
// ses filtres restent sur une ligne quelle que soit la taille de la fenêtre ;
// et « + » qui ouvre une petite fenêtre pour relier ce joueur (un alt) à son compte principal :
// on tape le compte principal, le joueur affiché le rejoint (le principal garde son nom) et sa page s'ouvre.

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { toID } from "../lib/protocol";
import type { Player } from "../lib/types";
import { linkToPlayer, unlinkAccount } from "./actions";
import { CloseIcon, PlusIcon } from "./icons";
import SuggestInput from "./SuggestInput";

const GAP = 8; // écart entre les éléments de la ligne (--sp-sm)

interface Props {
  player: Player;
  players: Player[];
  onSelectPlayer: (id: string) => void; // ouvre la page du compte principal après le lien
}

export default function PlayerAccounts({
  player,
  players,
  onSelectPlayer,
}: Props) {
  const [linking, setLinking] = useState(false);
  const [target, setTarget] = useState("");
  const [showAll, setShowAll] = useState(false); // fenêtre « tous les comptes »
  const allRef = useRef<HTMLSpanElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(player.accounts.length); // puces qui tiennent dans la ligne
  const shown = player.accounts.slice(0, fit);
  const hidden = player.accounts.length - shown.length;

  // Nombre de puces qui tiennent : mesuré sur une copie invisible de la ligne complète
  // (étiquette, toutes les puces, « +N more », « + »), recalculé quand la largeur change.
  useLayoutEffect(() => {
    const row = rowRef.current;
    const m = measureRef.current;
    if (!row || !m) return;
    const compute = () => {
      const w = [...m.children].map((e) => (e as HTMLElement).offsetWidth);
      const [label, chips, more, plus] = [
        w[0],
        w.slice(1, -2),
        w.at(-2)!,
        w.at(-1)!,
      ];
      let avail = row.clientWidth - label - GAP - plus;
      const all = chips.reduce((a, c) => a + c + GAP, 0);
      if (all <= avail) return setFit(chips.length);
      avail -= more + GAP;
      let n = 0;
      let used = 0;
      while (n < chips.length && used + chips[n] + GAP <= avail)
        used += chips[n++] + GAP;
      setFit(n);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(row);
    return () => ro.disconnect();
  }, [player.accounts, player.grouped]);

  // Fenêtre « tous les comptes » : fermée par un clic à côté ou Échap
  useEffect(() => {
    if (!showAll) return;
    const onDown = (e: MouseEvent) => {
      if (!allRef.current?.contains(e.target as Node)) setShowAll(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowAll(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showAll]);
  // Plus assez de comptes cachés (retrait) : la fenêtre se ferme
  useEffect(() => {
    if (hidden <= 0) setShowAll(false);
  }, [hidden]);

  const chip = (a: string) => (
    <span className="account-chip" key={a} title={a}>
      <span className="chip-name">{a}</span>
      {/* Pas de × sur le compte principal (celui qui porte le nom du joueur) : on retire les alts */}
      {player.grouped && a !== toID(player.name) && (
        <button
          type="button"
          title="Unlink this account"
          onClick={async () => {
            await unlinkAccount(player, a);
            // Reste sur ce joueur, même si le regroupement a été supprimé (un seul compte restant)
            onSelectPlayer(player.accounts.find((x) => x !== a)!);
          }}>
          <CloseIcon />
        </button>
      )}
    </span>
  );
  const others = players.filter((p) => p.id !== player.id);

  function close() {
    setLinking(false);
    setTarget("");
  }

  // Compte principal : par son nom, sinon par l'un de ses comptes ; le joueur affiché (tous ses comptes) le rejoint.
  async function onLink(e: FormEvent) {
    e.preventDefault();
    const q = toID(target);
    const t =
      others.find((p) => toID(p.name) === q) ??
      others.find((p) => p.accounts.includes(q));
    if (!t) return alert(`No player or account named "${target}".`);
    await linkToPlayer(player, t);
    close();
    onSelectPlayer(t.accounts[0]);
  }

  return (
    <div className="accounts" ref={rowRef}>
      {/* Copie invisible pour la mesure */}
      <div className="accounts-measure" ref={measureRef} aria-hidden="true">
        <span className="accounts-label">Linked accounts:</span>
        {player.accounts.map(chip)}
        <span className="more-accounts">+{player.accounts.length} more</span>
        <span className="add-account" />
      </div>
      <span className="accounts-label">Linked accounts:</span>
      {shown.map(chip)}
      {hidden > 0 && (
        <span className="link-wrap" ref={allRef}>
          <button
            type="button"
            className="more-accounts"
            title="Show all linked accounts"
            onClick={() => setShowAll((v) => !v)}>
            +{hidden} more
          </button>
          {showAll && (
            <div className="link-popover all-accounts">
              <span className="link-title">
                {player.accounts.length} linked accounts
              </span>
              <div className="all-accounts-list">
                {player.accounts.map(chip)}
              </div>
            </div>
          )}
        </span>
      )}
      <span className="link-wrap">
        <button
          type="button"
          className="add-account"
          title="Link to a main account"
          onClick={() => (linking ? close() : setLinking(true))}>
          <PlusIcon />
        </button>
        {linking && (
          <form className="link-popover" onSubmit={onLink}>
            <span className="link-title">Link {player.name} to…</span>
            <SuggestInput
              suggestions={others.map((p) => p.name)}
              placeholder="Main player or account…"
              autoFocus
              value={target}
              onChange={setTarget}
              onKeyDown={(e) => e.key === "Escape" && close()}
            />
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
