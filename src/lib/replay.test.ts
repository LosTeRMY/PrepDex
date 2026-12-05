import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchReplay } from "./replay";

afterEach(() => vi.unstubAllGlobals());

const stubFetch = (status: number, body: unknown = {}) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

describe("fetchReplay", () => {
  it("renvoie la fiche à enregistrer", async () => {
    stubFetch(200, {
      log: "|t:|1700000000\n|win|Alpha",
      players: ["Alpha", "Beta"],
      formatid: "gen4ou",
      uploadtime: 1700000200,
    });
    expect(await fetchReplay("smogtours-gen4ou-1")).toMatchObject({
      p1: "Alpha",
      p2: "Beta",
      winner: "Alpha",
      format: "gen4ou",
      status: "saved",
      replayUrl: "https://replay.pokemonshowdown.com/smogtours-gen4ou-1",
      teams: { p1: { leads: [], pokemon: [] } }, // extraites du log (détail : team.test.ts)
    });
  });

  it("champs absents : undefined (saveMatch ne les écrase pas)", async () => {
    stubFetch(200, { log: "" });
    const m = await fetchReplay("gen4ou-1");
    expect(m.startedAt).toBeUndefined();
    expect(m.format).toBeUndefined();
  });

  it("lève une erreur si le replay n'existe pas", async () => {
    stubFetch(404);
    await expect(fetchReplay("smogtours-gen4ou-1")).rejects.toThrow(
      "replay not found (404)",
    );
  });
});
