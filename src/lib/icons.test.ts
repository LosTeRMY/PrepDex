import { describe, expect, it } from "vitest";
import { iconNum, iconPosition } from "./icons";

describe("iconNum", () => {
  it("espèce de base : numéro du Pokédex", () => {
    expect(iconNum("Garchomp")).toBe(445);
    expect(iconNum("Ho-Oh")).toBe(250);
    expect(iconNum("Chi-Yu")).toBe(1004);
  });

  it("formes : case dédiée", () => {
    expect(iconNum("Landorus-Therian")).not.toBe(iconNum("Landorus"));
    expect(iconNum("Rotom-Heat")).not.toBe(iconNum("Rotom"));
    expect(iconNum("Ogerpon-Wellspring")).not.toBe(iconNum("Ogerpon"));
  });

  it("forme inconnue ou « -* » : espèce de base ; inconnu : 0", () => {
    expect(iconNum("Greninja-*")).toBe(iconNum("Greninja"));
    expect(iconNum("Garchomp-Unknownform")).toBe(445);
    expect(iconNum("Notapokemon")).toBe(0);
  });
});

describe("iconPosition", () => {
  it("cases de 40 × 30, 12 par ligne", () => {
    expect(iconPosition("Garchomp")).toEqual({
      x: (445 % 12) * 40,
      y: 37 * 30,
    });
    expect(iconPosition("Notapokemon")).toEqual({ x: 0, y: 0 });
  });
});
