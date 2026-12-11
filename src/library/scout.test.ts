import { describe, expect, it } from "vitest";
import { extractTeams, type SideTeam, TEAMS_VERSION } from "../lib/team";
import type { Match } from "../lib/types";
import { genOf, scoutPlayer, sideOf } from "./scout";
import gen4ou from "../lib/fixtures/gen4ou.log?raw";

// Équipe minimale : espèces + options par Pokémon.
const side = (
  leads: string[],
  ...mons: [string, Partial<SideTeam["pokemon"][number]>?][]
): SideTeam => ({
  leads,
  pokemon: mons.map(([species, o]) => ({ species, moves: [], ...o })),
});

const M = (
  roomid: string,
  startedAt: number,
  format: string,
  me: SideTeam,
  winner: string | null,
): Match => ({
  roomid,
  ids: ["alice", "bob"],
  p1: "Alice",
  p2: "Bob",
  winner,
  status: "saved",
  startedAt,
  format,
  teams: { version: TEAMS_VERSION, p1: me, p2: side([]) },
});

const alice = ["alice"];
const matches = [
  M(
    "a",
    1,
    "gen4ou",
    side(
      ["Uxie"],
      ["Uxie", { item: "Choice Scarf", moves: ["Trick", "U-turn"] }],
      ["Swampert", { item: "Leftovers", moves: ["Earthquake"] }],
    ),
    "Alice",
  ),
  M(
    "b",
    3,
    "gen4ou",
    side(
      ["Swampert"],
      [
        "Swampert",
        { item: "Leftovers", moves: ["Earthquake", "Stealth Rock"] },
      ],
      ["Uxie", { item: "Choice Scarf", moves: ["Trick"] }],
    ),
    "Bob",
  ),
  M(
    "c",
    2,
    "gen9ou",
    side(
      ["Kingambit"],
      ["Kingambit", { tera: "Dark", ability: "Supreme Overlord" }],
      ["Swampert", { item: "Rocky Helmet" }],
    ),
    "Alice",
  ),
];

describe("genOf / sideOf", () => {
  it("génération du format", () => {
    expect(genOf("gen4ou")).toBe(4);
    expect(genOf("gen9doublesou")).toBe(9);
    expect(genOf(null)).toBeNull();
  });
  it("côté du joueur selon ses comptes", () => {
    expect(sideOf(matches[0], ["bob"])).toBe(matches[0].teams!.p2);
    expect(sideOf(matches[0], ["carol"])).toBeNull();
    expect(sideOf({ ...matches[0], teams: null }, alice)).toBeNull();
  });
});

describe("Rotom-Appliance (gen 4)", () => {
  const rotom = (format: string, form: string, move: string) =>
    M(
      format + form,
      1,
      format,
      side([form], [form, { moves: [move] }], ["Jirachi"]),
      "Alice",
    );
  const list = [
    rotom("gen4ou", "Rotom-Wash", "Hydro Pump"),
    rotom("gen4ou", "Rotom-Heat", "Overheat"),
    rotom("gen4ou", "Rotom-Fan", "Air Slash"),
    rotom("gen5ou", "Rotom-Wash", "Hydro Pump"),
  ];
  const s = scoutPlayer(list, alice);

  it("formes regroupées en gen 4 seulement", () => {
    expect(s.usage.map((u) => [u.species, u.count])).toEqual([
      ["Jirachi", 4],
      ["Rotom-Appliance", 3],
      ["Rotom-Wash", 1],
    ]);
    expect(s.leads.map((l) => [l.species, l.count])).toEqual([
      ["Rotom-Appliance", 3],
    ]);
    expect(s.details["Rotom-Appliance"].moves.map((m) => m.name)).toEqual([
      "Air Slash",
      "Hydro Pump",
      "Overheat",
    ]);
  });

  it("match stocké inchangé", () => {
    expect(list[0].teams!.p1.pokemon[0].species).toBe("Rotom-Wash");
  });
});

describe("scoutPlayer", () => {
  const s = scoutPlayer(matches, alice);

  it("bilan et équipes, une ligne par match, du plus récent au plus ancien", () => {
    expect(s).toMatchObject({ analysed: 3, pending: 0, w: 2, l: 1 });
    expect(s.teams).toEqual([
      {
        roomid: "b",
        species: ["Swampert", "Uxie"],
        leads: ["Swampert"],
        missing: 0,
      },
      {
        roomid: "c",
        species: ["Kingambit", "Swampert"],
        leads: ["Kingambit"],
        missing: 0,
      },
      {
        roomid: "a",
        species: ["Uxie", "Swampert"],
        leads: ["Uxie"],
        missing: 0,
      },
    ]);
  });

  it("usage : du plus joué au moins joué, % des matchs analysés, bilan V/D", () => {
    expect(s.usage).toEqual([
      { species: "Swampert", count: 3, pct: 100, w: 2, l: 1 },
      { species: "Uxie", count: 2, pct: 67, w: 1, l: 1 },
      { species: "Kingambit", count: 1, pct: 33, w: 1, l: 0 },
    ]);
  });

  it("leads : seulement les matchs gen 1-4", () => {
    expect(s.leads).toEqual([
      { species: "Swampert", count: 1, pct: 50, w: 0, l: 1 },
      { species: "Uxie", count: 1, pct: 50, w: 1, l: 0 },
    ]);
  });

  it("fiche Pokémon : objets, attaques, talents, Téra en % de ses apparitions", () => {
    expect(s.details.Swampert).toMatchObject({
      count: 3,
      leads: 1,
      items: [
        { name: "Leftovers", count: 2, pct: 67 },
        { name: "Rocky Helmet", count: 1, pct: 33 },
      ],
      moves: [
        { name: "Earthquake", count: 2, pct: 67 },
        { name: "Stealth Rock", count: 1, pct: 33 },
      ],
    });
    expect(s.details.Kingambit).toMatchObject({
      teras: [{ name: "Dark", count: 1, pct: 100 }],
      abilities: [{ name: "Supreme Overlord", count: 1, pct: 100 }],
    });
  });

  it("page Pokémon : paires d'attaques, coéquipiers, taux de lead gen 1-4", () => {
    expect(s.details.Swampert).toMatchObject({
      leadGames: 2, // matchs a et b (gen 4) ; c est en gen 9
      leadW: 0,
      leadL: 1,
      pairs: [{ name: "Earthquake + Stealth Rock", count: 1, pct: 33 }],
      teammates: [
        { name: "Uxie", count: 2, pct: 67 },
        { name: "Kingambit", count: 1, pct: 33 },
      ],
    });
    expect(s.details.Uxie.pairs).toEqual([
      { name: "Trick + U-turn", count: 1, pct: 50 },
    ]);
  });

  it("membres non révélés : taille annoncée moins Pokémon vus", () => {
    const partial = {
      ...matches[0],
      teams: {
        ...matches[0].teams!,
        p1: { ...matches[0].teams!.p1, size: 6 },
      },
    };
    expect(scoutPlayer([partial], alice).teams[0].missing).toBe(4);
  });

  it("matchs sans équipe extraite : comptés à part", () => {
    const r = scoutPlayer(
      [...matches, { ...matches[0], roomid: "d", teams: null }],
      alice,
    );
    expect(r.pending).toBe(1);
    expect(r.analysed).toBe(3);
  });

  it("vrai replay : Alice en gen 4", () => {
    const real: Match = {
      ...matches[0],
      teams: extractTeams(gen4ou),
      winner: null,
    };
    const r = scoutPlayer([real], alice);
    expect(r.leads.map((l) => l.species)).toEqual(["Uxie"]);
    expect(r.usage).toHaveLength(6);
  });
});
