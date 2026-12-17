// Comptes liés d'un joueur (en-tête de la page joueur) : une puce par compte (× = le retirer du regroupement),
// autant que la largeur le permet puis « +N more » (petite fenêtre avec tous les comptes) : l'en-tête et
// ses filtres restent sur une ligne quelle que soit la taille de la fenêtre ;
// et « + » qui ouvre une petite fenêtre pour relier ce joueur (un alt) à son compte principal :
// on tape le compte principal, le joueur affiché le rejoint (le principal garde son nom) et sa page s'ouvre.
// Alts détectés (alts.ts) : « auto » sur un compte lié tout seul (clic = ses preuves), bouton « N suggested »
// (ou « Emeral? » sur la page de l'alt) pour les autres.

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { toID } from "../lib/protocol";
import type { Player } from "../lib/types";
import {
  linkAlt,
  linkToPlayer,
  refuseSuggestion,
  unlinkAccount,
} from "./actions";
import { playerKey, type AltFinding, type AltResult } from "./alts";
import { CloseIcon, PlayIcon, PlusIcon } from "./icons";
import SuggestInput from "./SuggestInput";

const GAP = 8; // écart entre les éléments de la ligne (--sp-sm)

interface Props {
  player: Player;
  players: Player[];
  alts: AltResult;
  onOpenRoom: (roomid: string) => void; // ouvre le replay d'une preuve
  onSelectPlayer: (id: string) => void; // ouvre la page du compte principal après le lien
}

export default function PlayerAccounts({
  player,
  players,
  alts,
  onOpenRoom,
  onSelectPlayer,
}: Props) {
  const [linking, setLinking] = useState(false);
  const [target, setTarget] = useState("");
  // Fenêtre ouverte : tous les comptes, suggestions, ou preuves d'un compte lié tout seul (son pseudo)
  const [open, setOpen] = useState<"" | "*all" | "*suggested" | string>("");
  const toggle = (what: string) => setOpen((o) => (o === what ? "" : what));
  const rowRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(player.accounts.length); // puces qui tiennent dans la ligne
  const shown = player.accounts.slice(0, fit);
  const hidden = player.accounts.length - shown.length;
  // Suggestions : alts possibles de ce joueur, ou joueur dont celui-ci serait l'alt
  const key = playerKey(player);
  const suggested = alts.toSuggest.filter((f) => f.player === key);
  const mainOf = alts.toSuggest.filter((f) =>
    player.accounts.includes(f.account),
  );
  const suggestions = [...mainOf, ...suggested];
  const suggestLabel =
    mainOf.length === 1 && !suggested.length
      ? `${mainOf[0].playerName}?`
      : `${suggestions.length} suggested`;
  const proofs = alts.toLink.find((f) => f.account === open);

  // Nombre de puces qui tiennent : mesuré sur une copie invisible de la ligne complète
  // (étiquette, toutes les puces, « +N more », « + » et suggestions), recalculé quand la largeur change.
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
  }, [player.accounts, player.grouped, player.auto, suggestLabel]);

  // Fenêtre ouverte : fermée par un clic à côté ou Échap
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element).closest(".link-popover, .opens-popover"))
        setOpen("");
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen("");
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  // Plus assez de comptes cachés (retrait) : la fenêtre se ferme
  useEffect(() => {
    if (hidden <= 0) setOpen((o) => (o === "*all" ? "" : o));
  }, [hidden]);

  const chip = (a: string) => (
    <span className="account-chip" key={a} title={a}>
      <span className="chip-name">{a}</span>
      {/* Pas de × sur le compte principal (celui qui porte le nom du joueur) : on retire les alts */}
      {player.auto?.includes(a) && (
        <button
          type="button"
          className="auto-tag opens-popover"
          title="Linked automatically: show why"
          onClick={() => toggle(a)}>
          auto
        </button>
      )}
      {(player.grouped || player.auto) && a !== toID(player.name) && (
        <button
          type="button"
          title="Unlink this account"
          onClick={async () => {
            await unlinkAccount(player, a);
            // Reste sur ce joueur, même si le regroupement a été supprimé (un seul compte restant)
            onSelectPlayer(player.accounts.find((x) => x !== a) ?? a);
          }}>
          <CloseIcon />
        </button>
      )}
    </span>
  );
  // Adversaires qui prouvent l'alt, chacun avec son replay
  const proofList = (f: AltFinding) => (
    <div className="alt-proofs">
      {f.proofs.map((p) => (
        <div className="alt-proof" key={p.opponent}>
          <span>vs {p.opponentName}</span>
          {playBtn(p.roomid)}
        </div>
      ))}
    </div>
  );
  // Nom d'une suggestion, qui ouvre la page du joueur (texte simple s'il n'est pas dans la bibliothèque)
  const suggestedName = (f: AltFinding) => {
    const isMain = mainOf.includes(f);
    const name = isMain ? f.playerName : f.account;
    const page = players.find((p) =>
      isMain ? playerKey(p) === f.player : p.accounts.includes(f.account),
    );
    return page ? (
      <button
        type="button"
        className="plink"
        title={`Open ${name}'s page`}
        onClick={() => onSelectPlayer(page.accounts[0])}>
        {name}
      </button>
    ) : (
      <span>{name}</span>
    );
  };
  const playBtn = (roomid: string) => (
    <button
      type="button"
      className="icon-mini"
      title="Watch the replay"
      onClick={() => onOpenRoom(roomid)}>
      <PlayIcon />
    </button>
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
        <span className="plus-and-suggested">
          <span className="add-account" />
          {suggestions.length > 0 && (
            <span className="more-accounts suggested">{suggestLabel}</span>
          )}
        </span>
      </div>
      <span className="accounts-label">Linked accounts:</span>
      {shown.map(chip)}
      {hidden > 0 && (
        <span className="link-wrap">
          <button
            type="button"
            className="more-accounts opens-popover"
            title="Show all linked accounts"
            onClick={() => toggle("*all")}>
            +{hidden} more
          </button>
          {open === "*all" && (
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
      {suggestions.length > 0 && (
        <button
          type="button"
          className="more-accounts suggested opens-popover"
          title="Possible alts, recognized from Smogon threads"
          onClick={() => toggle("*suggested")}>
          {suggestLabel}
        </button>
      )}
      {open === "*suggested" && suggestions.length > 0 && (
        <div className="link-popover alt-suggestions">
          <span className="link-title">
            {suggested.length ? "Suggested accounts" : "Same player as…"}
          </span>
          <div className="alt-proofs">
            {suggestions.map((f) => (
              <div className="alt-proof" key={f.account + f.player}>
                <div className="alt-name">
                  {suggestedName(f)}
                  <small>
                    {f.proofs.length} opponent{f.proofs.length > 1 ? "s" : ""} ·
                    vs {f.proofs.map((p) => p.opponentName).join(", ")}
                  </small>
                </div>
                {playBtn(f.proofs[0].roomid)}
                <button
                  type="button"
                  className="primary"
                  onClick={async () => onSelectPlayer(await linkAlt(f, players))}>
                  Link
                </button>
                <button
                  type="button"
                  className="refuse"
                  onClick={() => refuseSuggestion(f, players)}>
                  Not the same player
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {proofs && (
        <div className="link-popover">
          <span className="link-title">
            {proofs.account} · linked automatically, {proofs.proofs.length}{" "}
            opponents
          </span>
          {proofList(proofs)}
        </div>
      )}
    </div>
  );
}
