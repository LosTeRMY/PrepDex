import { describe, expect, it } from "vitest";
import type { Pairing } from "../lib/pairings";
import { toID } from "../lib/protocol";
import type { Match, PlayerGroup } from "../lib/types";
import {
  detectAlts,
  oneLetterApart,
  refusalKey,
  withAutoLinks,
  type AltFinding,
} from "./alts";

// « Emeral-Janik = inc shutdown-Janik » : thread = replay
function build(...lines: string[]) {
  const pairings: Pairing[] = [];
  const matches: Match[] = [];
  lines.forEach((line, i) => {
    const [thread, replay] = line.split(" = ");
    const [a, b] = thread.replace("@", "").split("-");
    const [p1, p2] = replay.split("-");
    pairings.push({
      replayId: `smogtours-gen4ou-${i}`,
      a,
      b,
      ...(thread.startsWith("@") && { fromAuthor: true }),
    });
    matches.push({ roomid: `battle-gen4ou-${i}`, ids: [toID(p1), toID(p2)], p1, p2 });
  });
  return { pairings, matches };
}
const run = (lines: string[], groups: PlayerGroup[] = [], refused: string[] = []) => {
  const { pairings, matches } = build(...lines);
  const r = detectAlts(pairings, matches, groups, new Set(refused));
  const show = (f: AltFinding) => `${f.account}>${f.playerName} ${f.proofs.length}`;
  return { link: r.toLink.map(show), suggest: r.toSuggest.map(show), conflicts: r.conflicts };
};
const none = { link: [], suggest: [], conflicts: [] };
const group = (name: string, ...accounts: string[]): PlayerGroup => ({ id: `g-${name}`, name, accounts });

describe("faute de frappe dans un thread", () => {
  // « Emeral » vu dans deux threads, « Emerald » dans un seul
  const { pairings, matches } = build(
    "Emeral-Janik = crit-Janik",
    "Emeral-BKC = crit-BKC",
    "Emerald-SFG = crit-SFG",
  );
  const run = (threads: string[], refused: string[] = []) => {
    const r = detectAlts(
      pairings.map((p, i) => ({ ...p, thread: threads[i] })),
      matches,
      [],
      new Set(refused),
    );
    const show = (f: AltFinding) => `${f.account}>${f.playerName} ${f.proofs.length}`;
    return { link: r.toLink.map(show), suggest: r.toSuggest.map(show), conflicts: r.conflicts };
  };
  it("la preuve compte pour le vrai nom", () => {
    expect(run(["1", "2", "3"])).toEqual({ ...none, link: ["crit>Emeral 3"] });
  });
  it("le refus du vrai nom vaut aussi pour la faute", () => {
    expect(run(["1", "2", "3"], [refusalKey("crit", "emeral")])).toEqual(none);
  });
  it("les deux noms vus dans un seul thread : on ne sait pas, rien", () => {
    expect(run(["1", "1", "3"]).conflicts).toEqual(["crit"]);
  });
  it("oneLetterApart", () => {
    expect(oneLetterApart("emeral", "emerald")).toBe(true);
    expect(oneLetterApart("emeral", "emetal")).toBe(true);
    expect(oneLetterApart("xemeral", "emeral")).toBe(true);
    expect(oneLetterApart("emeral", "emeral")).toBe(false);
    expect(oneLetterApart("emeral", "emerlad")).toBe(false);
    expect(oneLetterApart("luma", "lumi")).toBe(false);
  });
});

describe("detectAlts", () => {
  it("les deux pseudos correspondent : rien", () => {
    expect(run(["Emeral-Janik = janik-EMERAL"])).toEqual(none);
  });
  it("1 adversaire : suggestion, 2 : à lier", () => {
    expect(run(["Emeral-Janik = ngtolo-Janik"]).suggest).toEqual(["ngtolo>Emeral 1"]);
    expect(run(["Emeral-Janik = inc shutdown-Janik", "BKC-Emeral = BKC-Inc Shutdown"]).link).toEqual([
      "incshutdown>Emeral 2",
    ]);
  });
  it("un Bo3 contre le même adversaire compte pour 1", () => {
    const bo3 = Array(3).fill("Emeral-Janik = ngtolo-Janik");
    expect(run(bo3).suggest).toEqual(["ngtolo>Emeral 1"]);
  });
  it("les preuves tirées de l'auteur comptent aussi", () => {
    expect(run(["@Emeral-Janik = ngtolo-Janik", "@Emeral-BKC = ngtolo-BKC"]).link).toEqual(["ngtolo>Emeral 2"]);
  });
  it("alt contre alt : reconnu depuis un alt prouvé, pas depuis une seule preuve", () => {
    const one = ["Emeral-Janik = inc-Janik", "Emeral-SFG = inc-bihi"];
    expect(run(one).suggest).toEqual(["inc>Emeral 1"]);
    expect(run([...one, "Emeral-BKC = inc-BKC"])).toEqual({
      link: ["inc>Emeral 3"],
      suggest: ["bihi>SFG 1"],
      conflicts: [],
    });
  });
  it("alt contre alt : reconnu depuis un compte déjà lié", () => {
    expect(run(["Emeral-SFG = inc-bihi"], [group("Emeral", "emeral", "inc")]).suggest).toEqual(["bihi>SFG 1"]);
  });
  it("deux joueurs possibles : aucune proposition", () => {
    expect(run(["Emeral-Janik = foo-Janik", "SFG-BKC = foo-BKC"])).toEqual({ ...none, conflicts: ["foo"] });
  });
  it("une seule erreur contre beaucoup de preuves ne bloque pas l'alt", () => {
    const good = ["Janik", "BKC", "SFG"].map((o) => `Emeral-${o} = foo-${o}`);
    expect(run([...good, "Emerald-Zokuru = foo-Zokuru"])).toEqual({ ...none, link: ["foo>Emeral 3"] });
  });
  it("un pseudo inscrit sous son propre nom n'est pas un alt (incognition)", () => {
    expect(run(["@monchooo-Janik = incognition-Janik", "incognition-BKC = incognition-BKC"])).toEqual(none);
  });
  it("alt très bien prouvé, inscrit une fois sous son propre nom : lié quand même", () => {
    const good = ["Janik", "BKC", "SFG"].map((o) => `Emeral-${o} = foo-${o}`);
    expect(run([...good, "foo-Zokuru = foo-Zokuru"]).link).toEqual(["foo>Emeral 3"]);
    expect(run([...good.slice(1), "foo-Zokuru = foo-Zokuru"])).toEqual(none);
  });
  it("deux pseudos qui ont joué l'un contre l'autre ne sont pas le même joueur", () => {
    const { pairings, matches } = build("Emeral-Janik = foo-Janik");
    matches.push({ roomid: "battle-gen4ou-99", ids: ["foo", "emeral"], p1: "foo", p2: "Emeral" });
    expect(detectAlts(pairings, matches, []).toSuggest).toEqual([]);
  });
  it("un compte lié à la main n'est jamais proposé à un autre joueur", () => {
    expect(run(["SFG-Janik = bihilebulgare-Janik"], [group("BIHI", "bihi", "bihilebulgare")])).toEqual(none);
  });
  it("un refus n'est jamais reproposé et lève le conflit", () => {
    const lines = ["Emeral-Janik = foo-Janik", "SFG-BKC = foo-BKC"];
    expect(run(lines, [], [refusalKey("foo", "SFG")]).suggest).toEqual(["foo>Emeral 1"]);
    expect(run(lines.slice(0, 1), [], [refusalKey("foo", "Emeral")])).toEqual(none);
  });
  it("un « joueur » qui est lui-même un alt : aucune proposition", () => {
    expect(
      run([
        "bar-Janik = foo-Janik",
        "Emeral-SFG = bar-SFG",
        "Emeral-BKC = bar-BKC",
      ]),
    ).toEqual({ link: ["bar>Emeral 2"], suggest: [], conflicts: ["foo"] });
  });
  it("replay absent de la bibliothèque : ignoré", () => {
    expect(detectAlts(build("Emeral-Janik = foo-Janik").pairings, [], []).toSuggest).toEqual([]);
  });
});

describe("withAutoLinks", () => {
  const { matches, pairings } = build(
    "Emeral-Janik = inc-Janik",
    "Emeral-BKC = inc-BKC",
    "BIG WILL-Janik = bigwill2024-Janik",
    "BIG WILL-BKC = bigwill2024-BKC",
    "Emeral-SFG = Emeral-SFG",
  );
  const link = (groups: PlayerGroup[]) =>
    withAutoLinks(
      groups,
      detectAlts(pairings, matches, groups).toLink,
      matches,
    );
  it("joueur sans regroupement : un nouveau, sous son nom Smogon", () => {
    expect(link([])).toEqual([
      { id: "bigwill2024", name: "BIG WILL", accounts: ["bigwill2024"], auto: ["bigwill2024"], virtual: true },
      { id: "emeral", name: "Emeral", accounts: ["emeral", "inc"], auto: ["inc"], virtual: true },
    ]);
  });
  it("regroupement existant, même renommé : complété, sans le modifier", () => {
    const mine = group("The King", "emeral", "old");
    expect(link([mine])[0]).toEqual({ ...mine, accounts: ["emeral", "old", "inc"], auto: ["inc"] });
    expect(mine.accounts).toEqual(["emeral", "old"]);
  });
});
