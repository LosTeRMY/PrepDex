import { afterEach, describe, expect, it, vi } from "vitest";
import type { Match } from "../lib/types";
import { missingEvents } from "./ongoing";
import { scanTournaments, weekThreads } from "./tournaments";

const DAY = 24 * 3600 * 1000;
const match = (n: number, event?: string, more = {}): Match => ({
  roomid: `battle-gen4ou-${n}`,
  ids: [],
  event,
  ...more,
});
const ids = (...n: number[]) => n.map((x) => `smogtours-gen4ou-${x}`);

describe("missingEvents", () => {
  it("match smogtours sans événement : celui du tournoi ; les autres ne changent pas", () => {
    expect(
      missingEvents(
        [{ name: "FCPL VI", ids: ids(1, 2, 9) }],
        [match(1), match(2, "Friendly"), match(3)].map((m, i) =>
          i === 1 ? { ...m, event: undefined } : m,
        ),
      ),
    ).toEqual([
      { roomid: "battle-gen4ou-1", event: "FCPL VI" },
      { roomid: "battle-gen4ou-2", event: "FCPL VI" },
    ]);
    expect(
      missingEvents([{ name: "FCPL VI", ids: ids(2) }], [match(2, "Mine")]),
    ).toEqual([]);
  });
  it("reprend le nom déjà donné aux autres matchs du tournoi", () => {
    expect(
      missingEvents(
        [{ name: "DPP World Cup 2026", ids: ids(1, 2, 3) }],
        [match(1, "DPP WCUP 2026"), match(2, "DPP WCUP 2026"), match(3)],
      ),
    ).toEqual([{ roomid: "battle-gen4ou-3", event: "DPP WCUP 2026" }]);
  });
  it("deux tournois possibles, ou match en corbeille : rien", () => {
    const two = [
      { name: "A", ids: ids(1) },
      { name: "B", ids: ids(1) },
    ];
    expect(missingEvents(two, [match(1)])).toEqual([]);
    expect(
      missingEvents(two.slice(1), [match(1, undefined, { deletedAt: 5 })]),
    ).toEqual([]);
  });
});

it("weekThreads : semaines actives et semaines déjà lues", () => {
  const now = 100 * DAY;
  const week = (id: number, days: number, replayIds?: string[]) => ({
    id,
    lastPostAt: now - days * DAY,
    replayIds,
  });
  expect(
    weekThreads([week(1, 2), week(2, 20), week(3, 20, ["x"])], now).map(
      (t) => t.id,
    ),
  ).toEqual([1, 3]);
});

describe("scanTournaments", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("tournoi en cours : lit le topic Replays et la semaine active, pas l'ancienne", async () => {
    const now = Date.now();
    const base = (id: number, title: string, days: number, replies: number) => [
      id, `t.${id}/`, title, "", (now - 30 * DAY) / 1000, (now - days * DAY) / 1000,
      replies, 0, "Smogon Premier League", 1, null, null, null,
    ];
    const seed = {
      asOf: now,
      from: 0,
      threads: [
        base(1, "SPL XVII - Replays", 3, 5),
        base(2, "SPL XVII - Week 1", 25, 5),
        base(3, "SPL XVII - Week 4", 1, 5),
      ],
    };
    const store: Record<string, unknown> = {};
    vi.stubGlobal("chrome", {
      runtime: { getURL: (p: string) => p },
      storage: {
        local: {
          get: async (k: string) => ({ [k]: store[k] }),
          set: async (o: object) => void Object.assign(store, o),
        },
      },
    });
    const opened: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      if (url === "smogon-seed.json") return { ok: true, json: async () => seed };
      const id = /threads\/t\.(\d)/.exec(url)?.[1];
      if (id) opened.push(id);
      // Topic Replays bien rempli (il ne paraît pas incomplet)
      const links = id === "1" ? ids(1, 2, 3, 4, 5, 6, 7, 8) : id ? ids(8, 9) : [];
      return {
        ok: true,
        url,
        text: async () =>
          links.map((x) => `https://replay.pokemonshowdown.com/${x} `).join(""),
      };
    });
    const year = new Date(now).getFullYear();
    const r = await scanTournaments({ tier: "gen4ou", from: year - 1, to: year }, () => {});
    expect(opened.sort()).toEqual(["1", "3"]);
    expect(r.groups[0].ids).toHaveLength(9); // le replay 8, dans les deux topics, compte une fois
  });
});
