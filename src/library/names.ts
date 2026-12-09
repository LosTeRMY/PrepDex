// Nom principal d'un compte : celui de son regroupement (« Link to… »), sinon le pseudo lui-même.
// All matches, Corbeille, What's new et l'onglet Replays affichent ce nom ; le pseudo réel du match reste au survol.

import { createContext } from "react";
import { toID } from "../lib/protocol";
import type { PlayerGroup } from "../lib/types";

export type NameOf = (name: string) => string;

export function mainNames(groups: PlayerGroup[]): NameOf {
  const byAccount = new Map<string, string>();
  for (const g of groups) for (const a of g.accounts) byAccount.set(a, g.name);
  return (name) => byAccount.get(toID(name)) ?? name;
}

export const NameContext = createContext<NameOf>((name) => name);
