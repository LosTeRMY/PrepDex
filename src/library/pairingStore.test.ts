import { expect, it } from "vitest";
import { packPairings, threadIdOf, unpackPairings } from "./pairingStore";

it("pairings : forme courte et retour", () => {
  const pairings = [
    { replayId: "gen4ou-1", a: "Emeral", b: "Janik" },
    { replayId: "gen4ou-2", a: "Emeral", b: "Janik" },
    { replayId: "gen4ou-3", a: "Emeral", b: "Janik", fromAuthor: true },
  ];
  const rows = packPairings(pairings);
  expect(rows).toHaveLength(2);
  expect(unpackPairings({ "1": rows })).toEqual(
    pairings.map((p) => ({ ...p, thread: "1" })),
  );
});
it("numéro du thread", () => {
  expect(threadIdOf("https://www.smogon.com/forums/threads/dpp-cup-2026.3792004/")).toBe("3792004");
  expect(threadIdOf("https://www.smogon.com/forums/threads/3792004/")).toBe("3792004");
});
