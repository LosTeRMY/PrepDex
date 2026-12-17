import { beforeEach, expect, it, vi } from "vitest";
import type { Player, PlayerGroup } from "../lib/types";

const { groups, store } = vi.hoisted(() => ({
  groups: new Map<string, PlayerGroup>(),
  store: {} as Record<string, unknown>,
}));
vi.mock("../lib/db", () => ({
  putGroup: async (g: PlayerGroup) => void groups.set(g.id, g),
  deleteGroup: async (id: string) => void groups.delete(id),
  allGroups: async () => [...groups.values()],
  libraryChanged: async () => {},
}));
vi.stubGlobal("chrome", {
  storage: {
    local: {
      get: async (k: string) => ({ [k]: store[k] }),
      set: async (o: object) => void Object.assign(store, o),
    },
  },
});
import { linkAlt, linkToPlayer, renamePlayer, unlinkAccount } from "./actions";
import { REFUSED_KEY } from "./pairingStore";

const player = (name: string, accounts: string[], more: Partial<Player> = {}): Player => ({
  id: accounts[0], name, accounts, grouped: false, count: 1, w: 0, l: 0, last: 0, ...more,
});
const saved = () => [...groups.values()].map((g) => `${g.name}: ${g.accounts.join(", ")}`);
const emeral = player("Emeral", ["emeral", "inc"], { auto: ["inc"] });
beforeEach(() => {
  groups.clear();
  delete store[REFUSED_KEY];
});

it("× sur un lien automatique : refus retenu, rien d'écrit dans la base", async () => {
  await unlinkAccount(emeral, "inc");
  expect(store[REFUSED_KEY]).toContain("inc>emeral");
  expect(saved()).toEqual([]);
});
it("× sur un lien manuel : retiré et refusé, les liens automatiques ne sont pas écrits", async () => {
  groups.set("g-1", { id: "g-1", name: "Emeral", accounts: ["emeral", "old", "foo"] });
  const p = player("Emeral", ["emeral", "old", "foo", "inc"], { id: "g-1", grouped: true, auto: ["inc"] });
  await unlinkAccount(p, "foo");
  expect(saved()).toEqual(["Emeral: emeral, old"]);
  expect(store[REFUSED_KEY]).toContain("foo>emeral");
});
it("lier un compte à un joueur à liens automatiques : ceux-ci restent automatiques", async () => {
  await linkToPlayer(player("ngtolo", ["ngtolo"]), emeral);
  expect(saved()).toEqual(["Emeral: emeral, ngtolo"]);
});
it("renommer garde tous les comptes", async () => {
  await renamePlayer(emeral, "The King");
  expect(saved()).toEqual(["The King: emeral, inc"]);
});
it("suggestion acceptée : vers le joueur, ou vers un nouveau sous son nom Smogon", async () => {
  const f = (account: string, p: string) => ({ account, player: p.toLowerCase(), playerName: p, proofs: [] });
  const all = [emeral, player("ngtolo", ["ngtolo"]), player("ximraptor", ["ximraptor"])];
  expect(await linkAlt(f("ngtolo", "Emeral"), all)).toBe("emeral");
  expect(await linkAlt(f("ximraptor", "Raptor"), all)).toBe("ximraptor");
  expect(saved()).toEqual(["Emeral: emeral, ngtolo", "Raptor: ximraptor"]);
});
