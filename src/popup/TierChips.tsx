// Tiers suivis (popup et Settings) : un champ avec les puces dedans (× pour retirer), saisie à la suite.
// Seuls les tiers de l'app sont acceptés (ceux de From tournaments, `TIERS`) : liste ouverte par la flèche
// ou pendant la frappe ; Entrée ou clic = ajouter ; ↑ / ↓ pour choisir ; Échap = fermer ;
// retour arrière dans le champ vide = retirer la dernière puce.

import { useRef, useState, type KeyboardEvent } from "react";
import { toID } from "../lib/protocol";
import { TIERS } from "../lib/smogon-forums";
import { ChevronDownIcon } from "../library/icons";

export const SUPPORTED = TIERS.map((t) => t.tier);

interface Props {
  tiers: string[];
  onChange: (tiers: string[]) => void;
}

export default function TierChips({ tiers, onChange }: Props) {
  const [input, setInput] = useState(""); // texte en cours de saisie
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1); // ligne choisie au clavier
  const inputRef = useRef<HTMLInputElement>(null);

  const q = toID(input);
  const shown = SUPPORTED.filter((t) => !tiers.includes(t) && t.includes(q));
  const visible = open && shown.length > 0;

  function add(list: string[]) {
    const added = list.map(toID).filter(Boolean);
    if (!added.length) return;
    const unknown = added.filter((t) => !SUPPORTED.includes(t));
    if (unknown.length) {
      setError(`Not supported yet: ${unknown.join(", ")}`);
      return;
    }
    onChange([...new Set([...tiers, ...added])]);
    setInput("");
    setError("");
    setActive(-1);
  }

  function keyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const n = shown.length;
      if (!n) return;
      setActive((i) =>
        e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (visible && active >= 0 && active < shown.length) add([shown[active]]);
      else add(input.split(/[,\s]+/));
    } else if (e.key === "Escape" && visible) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "Backspace" && !input && tiers.length) {
      onChange(tiers.slice(0, -1));
    }
  }

  return (
    <div className="tier-picker">
      <div className="tier-field" onClick={() => inputRef.current?.focus()}>
        {tiers.map((t) => (
          <span className="chip" key={t}>
            {t}
            <button
              type="button"
              title={`Remove ${t}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange(tiers.filter((v) => v !== t));
              }}>
              ×
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={input}
          autoComplete="off"
          placeholder={tiers.length ? "Add a tier…" : "e.g. gen4ou, gen9uu"}
          onChange={(e) => {
            setInput(e.target.value);
            setError("");
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            setActive(-1);
          }}
          onKeyDown={keyDown}
        />
        <button
          type="button"
          className="tier-toggle"
          title="Show supported tiers"
          // mousedown : sans voler le focus du champ (qui fermerait la liste)
          onMouseDown={(e) => {
            e.preventDefault();
            if (document.activeElement !== inputRef.current) {
              inputRef.current?.focus();
              setOpen(true);
            } else setOpen((o) => !o);
          }}>
          <ChevronDownIcon />
        </button>
      </div>
      {visible && (
        <ul className="suggest-list tier-list" role="listbox">
          {shown.map((t, i) => (
            <li
              key={t}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                add([t]);
              }}
              onMouseEnter={() => setActive(i)}>
              {t}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="rename-error">{error}</p>}
    </div>
  );
}
