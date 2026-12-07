import { describe, expect, it } from "vitest";
import type { Match, PlayerGroup } from "../lib/types";
import {
  avatarOf,
  buildPlayers,
  eventsOf,
  filterMatches,
  filterPlayers,
  opponentOf,
  pagerItems,
  paginate,
  resultFor,
  sortMatches,
  splitTrash,
  timeAgo,
} from "./data";
import { roundOf } from "./ongoing";

// Match enregistré entre p1 et p2 (ids calculés comme dans db.ts).
const M = (
  roomid: string,
  p1: string,
  p2: string,
  winner: string | null,
  extra: Partial<Match> = {},
): Match => ({
  roomid,
  p1,
  p2,
  winner,
  status: "saved",
  ids: [p1, p2].map((s) => s.toLowerCase()),
  startedAt: 1,
  ...extra,
});

const matches = [
  M("a", "AltA", "Beta", "AltA", {
    startedAt: 3,
    format: "gen4ou",
    event: "WCUP",
  }),
  M("b", "Beta", "AltB", "Beta", { startedAt: 2, format: "gen7ou" }),
  M("c", "Gamma", "Beta", "Gamma", {
    startedAt: 1,
    format: "gen4ou",
    event: "SPL",
  }),
];
const groups: PlayerGroup[] = [
  { id: "g-1", name: "Alpha", accounts: ["alta", "altb"] },
];

describe("buildPlayers", () => {
  const players = buildPlayers(matches, groups);
  const byId = (id: string) => players.find((p) => p.id === id)!;

  it("regroupe les comptes sous le nom du regroupement", () => {
    expect(byId("g-1")).toMatchObject({
      name: "Alpha",
      accounts: ["alta", "altb"],
      grouped: true,
      count: 2,
      w: 1,
      l: 1,
    });
    expect(players.find((p) => p.id === "alta")).toBeUndefined();
  });

  it("joueur seul : un compte, dernier pseudo vu, bilan", () => {
    expect(byId("beta")).toMatchObject({
      name: "Beta",
      accounts: ["beta"],
      grouped: false,
      count: 3,
      w: 1,
      l: 2,
      last: 3,
    });
  });

  it("ne compte ni victoire ni défaite sans résultat", () => {
    const p = buildPlayers([M("x", "A", "B", null, { status: "live" })], []);
    expect(p.map((x) => [x.w, x.l])).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });
});

describe("filterPlayers", () => {
  const players = buildPlayers(matches, groups);
  it("trouve un joueur par son nom ou par l'un de ses comptes", () => {
    expect(filterPlayers(players, "alph", "az").map((p) => p.name)).toEqual([
      "Alpha",
    ]);
    expect(filterPlayers(players, "altb", "az").map((p) => p.name)).toEqual([
      "Alpha",
    ]);
  });
  it("trie par nombre de matchs", () => {
    expect(filterPlayers(players, "", "count").map((p) => p.name)).toEqual([
      "Beta",
      "Alpha",
      "Gamma",
    ]);
  });
});

describe("filterMatches / sortMatches", () => {
  const alpha = ["alta", "altb"];
  it("filtre par comptes du joueur, tier et événement", () => {
    expect(filterMatches(matches, alpha, "").map((m) => m.roomid)).toEqual([
      "a",
      "b",
    ]);
    expect(filterMatches(matches, null, "gen4ou").map((m) => m.roomid)).toEqual(
      ["a", "c"],
    );
    expect(
      filterMatches(matches, null, "", "SPL").map((m) => m.roomid),
    ).toEqual(["c"]);
    expect(filterMatches(matches, alpha, "gen4ou", "SPL")).toEqual([]);
  });
  it("trie par date (récent d'abord), tier ou adversaire", () => {
    expect(sortMatches(matches, "date", null).map((m) => m.roomid)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(sortMatches(matches, "tier", null).map((m) => m.roomid)).toEqual([
      "a",
      "c",
      "b",
    ]);
    const beta = ["beta"];
    expect(
      sortMatches(matches, "opp", beta).map((m) => opponentOf(m, beta)),
    ).toEqual(["AltA", "AltB", "Gamma"]);
  });
});

describe("resultFor", () => {
  it("résultat du point de vue des comptes du joueur", () => {
    expect(resultFor(matches[0], ["alta", "altb"]).cls).toBe("win");
    expect(resultFor(matches[1], ["alta", "altb"]).cls).toBe("loss");
    expect(resultFor(M("t", "A", "B", null, { tie: true }), ["a"]).cls).toBe(
      "tie",
    );
    expect(
      resultFor(M("l", "A", "B", null, { status: "live" }), ["a"]).cls,
    ).toBe("");
  });
});

describe("eventsOf / splitTrash", () => {
  it("liste les événements sans doublon, triés", () => {
    expect(
      eventsOf([...matches, M("d", "X", "Y", "X", { event: "SPL" })]),
    ).toEqual(["SPL", "WCUP"]);
  });
  it("sépare la corbeille", () => {
    const { matches: kept, trash } = splitTrash([
      ...matches,
      M("z", "X", "Y", "X", { deletedAt: 5 }),
    ]);
    expect(kept).toHaveLength(3);
    expect(trash.map((m) => m.roomid)).toEqual(["z"]);
  });
});

describe("avatarOf", () => {
  const av = (p1: string | null, p2: string | null) => ({
    avatars: { p1, p2 },
  });
  it("prend l'avatar du match le plus récent qui en a un, du bon côté", () => {
    const list = [
      M("x", "Beta", "AltA", null, { startedAt: 5, ...av("lucas", null) }),
      M("y", "AltB", "Beta", null, { startedAt: 4, ...av("dawn", "red") }),
    ];
    expect(avatarOf(list, ["alta", "altb"])).toEqual({
      avatar: "dawn",
      toRead: null,
    });
  });
  it("signale le match le plus récent à relire s'il date d'avant les avatars", () => {
    const r = avatarOf(matches, ["beta"]);
    expect(r).toEqual({ avatar: null, toRead: matches[0] });
  });
});

describe("pagination", () => {
  const list = Array.from({ length: 25 }, (_, i) => i);
  it("découpe par pages et borne le numéro de page", () => {
    expect(paginate(list, 3, 10)).toEqual({
      rows: [20, 21, 22, 23, 24],
      page: 3,
      pages: 3,
    });
    expect(paginate(list, 9, 10).page).toBe(3);
    expect(paginate([], 1, 10)).toEqual({ rows: [], page: 1, pages: 1 });
  });
  it("numéros affichés, null = « … »", () => {
    expect(pagerItems(1, 10)).toEqual([1, 2, 3, null, 10]);
    expect(pagerItems(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pagerItems(10, 10)).toEqual([1, null, 8, 9, 10]);
    expect(pagerItems(1, 1)).toEqual([1]);
  });
});

describe("timeAgo / roundOf", () => {
  const now = 10 * 24 * 3600 * 1000;
  it("temps écoulé", () => {
    expect(timeAgo(now - 30 * 1000, now)).toBe("just now");
    expect(timeAgo(now - 5 * 60000, now)).toBe("5 min ago");
    expect(timeAgo(now - 3 * 3600000, now)).toBe("3 h ago");
    expect(timeAgo(now - 25 * 3600000, now)).toBe("1 day ago");
    expect(timeAgo(now - 3 * 24 * 3600000, now)).toBe("3 days ago");
  });
  it("étape du tournoi d'après le titre du topic", () => {
    expect(roundOf("SPL XVI - Week 4")).toBe("Week 4");
    expect(roundOf("Smogon Tour 38 Semifinals")).toBe("Semifinals");
    expect(roundOf("DPP Classic IX: Round 4")).toBe("Round 4");
    expect(roundOf("DPP World Cup 2026 Replays")).toBe("");
  });
});
