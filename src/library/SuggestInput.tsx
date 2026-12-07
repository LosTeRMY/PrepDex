// Champ de texte avec sa propre liste de suggestions, au style de l'app (remplace le <datalist> de Chrome,
// dont l'apparence ne se règle pas). La liste s'ouvre quand on tape ou qu'on clique dans le champ,
// se filtre pendant la saisie (casse ignorée), défile au-delà de 8 lignes.
// Clic = choisir ; ↑ / ↓ puis Entrée aussi ; Échap ou clic à côté = fermer.
// La liste est placée en position fixe sous le champ : elle n'est pas coupée par une fenêtre qui défile (dialogues).

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from "react";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "list"
> & {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
};

export default function SuggestInput({
  value,
  onChange,
  suggestions,
  onKeyDown,
  onBlur,
  ...rest
}: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1); // ligne choisie au clavier
  const inputRef = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState<CSSProperties>({});

  const q = value.trim().toLowerCase();
  const shown = suggestions.filter(
    (s) => s.toLowerCase().includes(q) && s !== value,
  );
  const visible = open && shown.length > 0 && !rest.disabled;

  // Position de la liste : juste sous le champ, même largeur ; recalculée si la fenêtre change de taille
  useLayoutEffect(() => {
    if (!visible) return;
    const place = () => {
      const b = inputRef.current?.getBoundingClientRect();
      if (b) setPos({ left: b.left, top: b.bottom + 4, width: b.width });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [visible]);

  function pick(s: string) {
    onChange(s);
    setOpen(false);
    setActive(-1);
  }

  function keyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (visible && e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % shown.length);
      return;
    }
    if (visible && e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? shown.length - 1 : i - 1));
      return;
    }
    if (visible && e.key === "Enter" && active >= 0 && active < shown.length) {
      e.preventDefault();
      pick(shown[active]);
      return;
    }
    if (visible && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }
    onKeyDown?.(e);
  }

  return (
    <span className="suggest">
      <input
        {...rest}
        ref={inputRef}
        value={value}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onMouseDown={() => setOpen(true)}
        onKeyDown={keyDown}
        onBlur={(e) => {
          setOpen(false);
          setActive(-1);
          onBlur?.(e);
        }}
      />
      {visible && (
        <ul className="suggest-list" role="listbox" style={pos}>
          {shown.map((s, i) => (
            <li
              key={s}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : undefined}
              // mousedown (avant la perte du focus du champ, qui fermerait la liste)
              onMouseDown={(e) => {
                e.preventDefault();
                pick(s);
              }}
              onMouseEnter={() => setActive(i)}>
              {s}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
