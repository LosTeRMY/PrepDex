import { describe, expect, it } from "vitest";
import { DEFAULT_AVATAR, avatarSrc, extractAvatars } from "./avatar";
import gen4 from "./fixtures/gen4ou.log?raw";
import gen9 from "./fixtures/gen9ou.log?raw";

describe("extractAvatars", () => {
  it("lit l'avatar des deux joueurs", () => {
    expect(extractAvatars(gen4)).toEqual({ p1: "whitney", p2: "teamrocket" });
    expect(extractAvatars(gen9)).toEqual({ p1: "alder", p2: "266" });
  });

  it("garde le premier avatar non vide (reconnexion sans avatar)", () => {
    const log =
      "|player|p1|Alice|lucas|1200\n|player|p2|Bob|#custom|\n|player|p1|Alice||\n";
    expect(extractAvatars(log)).toEqual({ p1: "lucas", p2: "#custom" });
  });

  it("renvoie null sans ligne player", () => {
    expect(extractAvatars("|win|Alice\n")).toEqual({ p1: null, p2: null });
  });
});

describe("avatarSrc", () => {
  it("nom : banque locale", () => {
    expect(avatarSrc("whitney")).toBe("/sprites/trainers/whitney.png");
  });
  it("numéro : traduit en nom", () => {
    expect(avatarSrc("1")).toBe("/sprites/trainers/lucas.png");
  });
  it("personnalisé : chargé depuis Showdown", () => {
    expect(avatarSrc("#Some Player")).toBe(
      "https://play.pokemonshowdown.com/sprites/trainers-custom/someplayer.png",
    );
  });
  it("nom qui existe sur tout objet (constructor) : pas de plantage", () => {
    expect(avatarSrc("constructor")).toBe("/sprites/trainers/constructor.png");
  });
  it("vide ou hébergé ailleurs : avatar par défaut", () => {
    expect(avatarSrc(null)).toBe(DEFAULT_AVATAR);
    expect(avatarSrc("")).toBe(DEFAULT_AVATAR);
    expect(avatarSrc("x.png")).toBe(DEFAULT_AVATAR);
  });
});
