// Hook : relit les équipes manquantes des matchs donnés (vieux matchs, ou extraits par une version antérieure).
// Chaque match n'est tenté qu'une fois (un replay illisible n'est pas relancé en boucle), une relecture à la fois.

import { useEffect, useRef, useState } from "react";
import type { Match } from "../lib/types";
import { ensureTeams, needsTeams } from "./actions";

export function useEnsureTeams(list: Match[]) {
  const [progress, setProgress] = useState<string | null>(null);
  const [failed, setFailed] = useState(0);
  const tried = useRef(new Set<string>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    const todo = list.filter(
      (m) => needsTeams(m) && !tried.current.has(m.roomid),
    );
    if (!todo.length) return;
    for (const m of todo) tried.current.add(m.roomid);
    // Une erreur ne doit pas bloquer la file : les lots suivants s'exécutent quand même
    queue.current = queue.current.then(async () => {
      try {
        const r = await ensureTeams(todo, (done, total) =>
          setProgress(
            done < total ? `Reading replays ${done + 1}/${total}…` : null,
          ),
        );
        setFailed((f) => f + r.failed);
      } catch {
        setFailed((f) => f + todo.length);
      } finally {
        setProgress(null);
      }
    });
  }, [list]);

  return { progress, failed };
}
