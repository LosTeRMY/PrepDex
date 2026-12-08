// Menu « ⋯ » d'une ligne de match : Edit event, Copy link, Delete (corbeille).
// Liste en position fixe (calculée depuis le bouton) pour ne pas être coupée par le défilement du tableau ;
// ouverte vers le haut si la place manque en bas. Fermée par un clic à côté, Échap, défilement ou redimensionnement.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Match } from "../lib/types";
import { setDeleted } from "./actions";
import { CopyIcon, EllipsisIcon, MoveIcon, TrashIcon } from "./icons";
import MoveToEventDialog from "./MoveToEventDialog";

const MENU_HEIGHT = 120; // hauteur approximative, pour décider d'ouvrir vers le haut

export default function RowMenu({
  m,
  events,
}: {
  m: Match;
  events: string[]; // suggestions de la fenêtre Edit event
}) {
  const [pos, setPos] = useState<CSSProperties | null>(null); // null = fermé
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);

  function toggle() {
    if (pos) return setPos(null);
    const r = btn.current!.getBoundingClientRect();
    const right = window.innerWidth - r.right;
    setPos(
      r.bottom + MENU_HEIGHT > window.innerHeight
        ? { bottom: window.innerHeight - r.top + 4, right }
        : { top: r.bottom + 4, right },
    );
  }

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  async function copyLink() {
    await navigator.clipboard.writeText(m.replayUrl!);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      setPos(null);
    }, 800);
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="row-icon"
        title="More actions"
        aria-label="More actions"
        aria-expanded={!!pos}
        onClick={toggle}>
        <EllipsisIcon />
      </button>
      {pos && (
        <ul className="row-menu" ref={menu} style={pos} role="menu">
          <li>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPos(null);
                setEditing(true);
              }}>
              <MoveIcon />
              Edit event
            </button>
          </li>
          {m.replayUrl && (
            <li>
              <button type="button" role="menuitem" onClick={copyLink}>
                <CopyIcon />
                {copied ? "Copied" : "Copy link"}
              </button>
            </li>
          )}
          <li>
            <button
              type="button"
              role="menuitem"
              className="danger"
              onClick={() => {
                setPos(null);
                setDeleted([m.roomid], Date.now());
              }}>
              <TrashIcon />
              Delete
            </button>
          </li>
        </ul>
      )}
      {editing && (
        <MoveToEventDialog
          roomids={[m.roomid]}
          current={m.event ?? ""}
          events={events}
          onClose={() => setEditing(false)}
          onDone={() => setEditing(false)}
        />
      )}
    </>
  );
}
