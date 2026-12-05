import { describe, expect, it } from "vitest";
import {
  formatOf,
  parseReplay,
  replayIdFromInput,
  replayIdOf,
  roomidOfReplay,
  toID,
} from "./protocol";

describe("toID", () => {
  it("garde seulement a-z et 0-9, en minuscules", () => {
    expect(toID("Crit de Puceau!")).toBe("critdepuceau");
    expect(toID("jyusaan雨傘")).toBe("jyusaan");
    expect(toID(null)).toBe("");
  });
});

describe("formatOf / replayIdOf", () => {
  it("lit le tier d'une room de combat", () => {
    expect(formatOf("battle-gen4ou-981643")).toBe("gen4ou");
    expect(formatOf("lobby")).toBeNull();
  });
  it("donne l'ID du replay smogtours", () => {
    expect(replayIdOf("battle-gen7ou-982203")).toBe("smogtours-gen7ou-982203");
  });
});

describe("replayIdFromInput", () => {
  it.each([
    [
      "https://replay.pokemonshowdown.com/smogtours-gen4ou-123456",
      "smogtours-gen4ou-123456",
    ],
    ["replay.pokemonshowdown.com/gen9ou-2234567890?p2", "gen9ou-2234567890"],
    [
      " https://replay.pokemonshowdown.com/gen9ou-22-abcpw.json ",
      "gen9ou-22-abcpw",
    ],
    [
      "https://replay.pokemonshowdown.com/smogtours-gen7ou-982203/",
      "smogtours-gen7ou-982203",
    ],
    ["smogtours-gen4ou-1", "smogtours-gen4ou-1"],
  ])("accepte %s", (input, id) => {
    expect(replayIdFromInput(input)).toBe(id);
  });

  it.each([
    "https://google.com/x",
    "hello",
    "",
    "Round 3 : https://replay.pokemonshowdown.com/smogtours-gen4ou-1",
  ])("refuse %s", (input) => {
    expect(replayIdFromInput(input)).toBeNull();
  });
});

describe("roomidOfReplay", () => {
  it("smogtours : même clé que la surveillance", () => {
    expect(roomidOfReplay("smogtours-gen4ou-123")).toBe("battle-gen4ou-123");
  });
  it("autre serveur : préfixe replay- (pas de collision avec smogtours)", () => {
    expect(roomidOfReplay("gen4ou-123")).toBe("replay-gen4ou-123");
  });
});

describe("parseReplay", () => {
  const log = [
    "|j|☆Alpha",
    "|t:|1700000000",
    "|player|p1|Alpha|1",
    "|t:|1700000100",
    "|win|Alpha",
  ].join("\n");

  it("lit joueurs, tier, gagnant et dates", () => {
    expect(
      parseReplay({
        log,
        players: ["Alpha", "Beta"],
        formatid: "gen4ou",
        uploadtime: 1700000200,
      }),
    ).toEqual({
      format: "gen4ou",
      p1: "Alpha",
      p2: "Beta",
      winner: "Alpha",
      tie: false,
      forfeit: false,
      startedAt: 1700000000_000, // premier |t:|
      endedAt: 1700000200_000,
    });
  });

  it("détecte égalité et forfait", () => {
    expect(parseReplay({ log: "|t:|1\n|tie" }).tie).toBe(true);
    expect(
      parseReplay({ log: "|-message|Beta forfeited.\n|win|Alpha" }).forfeit,
    ).toBe(true);
  });

  it("tolère un JSON incomplet", () => {
    const r = parseReplay({});
    expect(r).toMatchObject({
      p1: null,
      p2: null,
      winner: null,
      startedAt: null,
      endedAt: null,
    });
  });
});
