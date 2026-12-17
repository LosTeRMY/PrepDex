import { describe, expect, it } from "vitest";
import {
  extractTeams,
  fixTeams,
  TEAMS_VERSION,
  type MatchTeams,
  type SideTeam,
} from "./team";
// Vrais replays (joueurs anonymisés en Alice / Bob, chat retiré).
import gen3ou from "./fixtures/gen3ou.log?raw";
import gen4ou from "./fixtures/gen4ou.log?raw";
import gen7ou from "./fixtures/gen7ou.log?raw";
import gen9doublesou from "./fixtures/gen9doublesou.log?raw";
import gen9ou from "./fixtures/gen9ou.log?raw";

const mon = (side: SideTeam, species: string) =>
  side.pokemon.find((p) => p.species === species);
const species = (side: SideTeam) => side.pokemon.map((p) => p.species);

describe("vrais replays", () => {
  it("gen 4 : sans aperçu, seulement les Pokémon sortis ; échanges d'objets (Tour de Magie)", () => {
    const t = extractTeams(gen4ou);
    expect(t.version).toBe(TEAMS_VERSION);
    expect(t.p1.size).toBe(6);
    expect(t.p1.leads).toEqual(["Uxie"]);
    expect(t.p2.leads).toEqual(["Tyranitar"]);
    // Uxie donne son Mouchoir Choix à Tyranitar et reçoit sa Baie Chople.
    expect(mon(t.p1, "Uxie")).toMatchObject({
      item: "Choice Scarf",
      moves: ["U-turn", "Trick"],
    });
    expect(mon(t.p2, "Tyranitar")?.item).toBe("Chople Berry");
    // Motisma-Chaleur donne son Mouchoir Choix à Laggron et reçoit ses Restes.
    expect(mon(t.p2, "Rotom-Heat")?.item).toBe("Choice Scarf");
    expect(mon(t.p1, "Swampert")?.item).toBe("Leftovers");
    // Talents révélés directement ou par « [from] ability: … [of] … » (Sable Volant).
    expect(mon(t.p2, "Gyarados")?.ability).toBe("Intimidate");
    expect(mon(t.p2, "Tyranitar")?.ability).toBe("Sand Stream");
  });

  it("gen 9 : aperçu des 6, Téracristal, objets révélés", () => {
    const t = extractTeams(gen9ou);
    expect(t.p1.pokemon).toHaveLength(6);
    expect(t.p2.pokemon).toHaveLength(6);
    expect(t.p2.leads).toEqual(["Pelipper"]);
    expect(mon(t.p1, "Ursaluna")).toMatchObject({
      tera: "Fighting",
      item: "Flame Orb",
    });
    expect(mon(t.p2, "Great Tusk")).toMatchObject({
      item: "Booster Energy",
      ability: "Protosynthesis",
    });
    // Pokémon jamais sorti : connu par l'aperçu, sans attaque.
    expect(mon(t.p1, "Corviknight")?.moves).toEqual([]);
  });

  it("gen 3 : équipe partielle", () => {
    const t = extractTeams(gen3ou);
    expect(t.p1.size).toBe(6);
    expect(species(t.p1)).toEqual(["Skarmory", "Gengar"]);
  });

  it("gen 7 : méga (forme de départ + méga-gemme), forme « -* » de l'aperçu, capacités Z ignorées", () => {
    const t = extractTeams(gen7ou);
    expect(t.p2.pokemon).toHaveLength(6);
    expect(species(t.p2)).not.toContain("Swampert-Mega");
    expect(species(t.p2)).not.toContain("Greninja-*");
    expect(mon(t.p2, "Swampert")).toMatchObject({ item: "Swampertite" });
    expect(mon(t.p2, "Greninja")?.ability).toBe("Battle Bond");
    expect(mon(t.p1, "Slowbro")?.item).toBe("Slowbronite");
    expect(mon(t.p1, "Tornadus-Therian")?.moves).not.toContain(
      "Supersonic Skystrike",
    );
  });

  it("double : deux leads par joueur", () => {
    const t = extractTeams(gen9doublesou);
    expect(t.p1.leads).toEqual(["Grimmsnarl", "Chi-Yu"]);
    expect(t.p2.leads).toEqual(["Overqwil", "Gholdengo"]);
    expect(mon(t.p1, "Kingambit")?.tera).toBe("Dark");
  });
});

// Logs minimaux pour les cas particuliers.
const L = (...lines: string[]) => lines.join("\n");
const start = (p1: string, p2: string) => [
  `|switch|p1a: A|${p1}|100/100`,
  `|switch|p2a: B|${p2}|100/100`,
  "|turn|1",
];

describe("cas particuliers", () => {
  it("attaques appelées par une autre ou prolongées : ignorées", () => {
    const t = extractTeams(
      L(
        ...start("Snorlax, M", "Dragonite"),
        "|move|p1a: A|Sleep Talk|p1a: A",
        "|move|p1a: A|Body Slam|p2a: B|[from]Sleep Talk",
        "|move|p2a: B|Outrage|p1a: A",
        "|move|p2a: B|Outrage|p1a: A|[from]lockedmove",
        "|move|p2a: B|Struggle|p1a: A",
      ),
    );
    expect(mon(t.p1, "Snorlax")?.moves).toEqual(["Sleep Talk"]);
    expect(mon(t.p2, "Dragonite")?.moves).toEqual(["Outrage"]);
  });

  it("Illusion : les attaques faites sous le déguisement reviennent à Zoroark", () => {
    const t = extractTeams(
      L(
        "|poke|p1|Zoroark, M|",
        "|poke|p1|Tyranitar, M|",
        ...start("Tyranitar, M", "Alakazam"),
        "|move|p1a: A|Night Daze|p2a: B",
        "|replace|p1a: A|Zoroark, M",
        "|move|p1a: A|Flamethrower|p2a: B",
      ),
    );
    expect(mon(t.p1, "Tyranitar")?.moves).toEqual([]);
    expect(mon(t.p1, "Zoroark")?.moves).toEqual(["Night Daze", "Flamethrower"]);
    expect(t.p1.leads).toEqual(["Zoroark"]);
  });

  it("Morphing : les attaques copiées ne sont pas celles de Métamorph", () => {
    const t = extractTeams(
      L(
        ...start("Ditto", "Garchomp, M"),
        "|move|p1a: A|Transform|p2a: B",
        "|-transform|p1a: A|p2a: B",
        "|move|p1a: A|Earthquake|p2a: B",
      ),
    );
    expect(mon(t.p1, "Ditto")?.moves).toEqual(["Transform"]);
  });

  it("objets : Restes, Casque Brut ([of]), Larcin, Fouille, consommé", () => {
    const t = extractTeams(
      L(
        ...start("Ferrothorn", "Weavile"),
        "|-heal|p1a: A|80/100|[from] item: Leftovers",
        "|-damage|p2a: B|70/100|[from] item: Rocky Helmet|[of] p1a: A",
        "|-item|p2a: B|Air Balloon|[from] move: Thief|[of] p1a: A",
        "|-enditem|p2a: B|Air Balloon",
      ),
    );
    // Le premier objet révélé de Noacier (Restes) reste son objet de départ.
    expect(mon(t.p1, "Ferrothorn")?.item).toBe("Leftovers");
    // Dimoret a volé : son objet d'origine reste inconnu.
    expect(mon(t.p2, "Weavile")?.item).toBeUndefined();

    const t2 = extractTeams(
      L(
        ...start("Exeggutor-Alola", "Heatran"),
        "|-item|p2a: B|Air Balloon|[from] ability: Frisk|[of] p1a: A",
        "|-enditem|p1a: A|Sitrus Berry|[eat]",
      ),
    );
    expect(mon(t2.p2, "Heatran")?.item).toBe("Air Balloon");
    expect(mon(t2.p1, "Exeggutor-Alola")).toMatchObject({
      ability: "Frisk",
      item: "Sitrus Berry",
    });
  });

  it("Calque : Trace pour le copieur, le talent copié pour la cible", () => {
    const t = extractTeams(
      L(
        ...start("Porygon2", "Gyarados, M"),
        "|-ability|p1a: A|Intimidate|[from] ability: Trace|[of] p2a: B",
      ),
    );
    expect(mon(t.p1, "Porygon2")?.ability).toBe("Trace");
    expect(mon(t.p2, "Gyarados")?.ability).toBe("Intimidate");
  });

  it("aperçu « Urshifu-* » : remplacé par la forme révélée", () => {
    const t = extractTeams(
      L(
        "|poke|p1|Urshifu-*, M|",
        ...start("Urshifu-Rapid-Strike, M", "Gholdengo"),
      ),
    );
    expect(species(t.p1)).toEqual(["Urshifu-Rapid-Strike"]);
  });

  it("log vide : équipes vides", () => {
    expect(extractTeams("")).toEqual({
      version: TEAMS_VERSION,
      p1: { leads: [], pokemon: [] },
      p2: { leads: [], pokemon: [] },
    });
  });
});

describe("Ogerpon (masque Turquoise) Téracristallisé", () => {
  const log = [
    "|poke|p1|Ogerpon, F|",
    "|poke|p1|Great Tusk|",
    "|switch|p1a: Ogerpon|Ogerpon, L50, F|100/100",
    "|turn|1",
    "|-terastallize|p1a: Ogerpon|Grass",
    "|move|p1a: Ogerpon|Ivy Cudgel|p2a: X",
    "|switch|p1a: Great Tusk|Great Tusk|100/100",
    "|turn|2",
    "|switch|p1a: Ogerpon|Ogerpon-Teal-Tera, L50, F, tera:Grass|100/100",
    "|move|p1a: Ogerpon|Horn Leech|p2a: X",
  ].join("\n");

  it("compté une seule fois, sous le nom de l'aperçu", () => {
    const t = extractTeams(log);
    expect(species(t.p1)).toEqual(["Ogerpon", "Great Tusk"]);
    expect(mon(t.p1, "Ogerpon")).toMatchObject({
      tera: "Grass",
      moves: ["Ivy Cudgel", "Horn Leech"],
    });
  });

  it("fixTeams fusionne la fiche en double d'une ancienne extraction", () => {
    const t: MatchTeams = {
      version: 1,
      p1: {
        leads: ["Ogerpon"],
        pokemon: [
          { species: "Ogerpon", moves: ["Ivy Cudgel"], tera: "Grass" },
          { species: "Great Tusk", moves: [] },
          { species: "Ogerpon-Teal", moves: ["Horn Leech", "Ivy Cudgel"] },
        ],
      },
      p2: { leads: [], pokemon: [] },
    };
    expect(fixTeams(t)).toBe(true);
    expect(species(t.p1)).toEqual(["Ogerpon", "Great Tusk"]);
    expect(mon(t.p1, "Ogerpon")?.moves).toEqual(["Ivy Cudgel", "Horn Leech"]);
    expect(fixTeams(t)).toBe(false);
  });
});

describe("Floette-Eternal méga-évoluée (formats Champions)", () => {
  it("revenue en jeu sous « Floette-Mega » : comptée une seule fois", () => {
    const t = extractTeams(
      [
        "|poke|p1|Floette-Eternal, F|",
        "|poke|p1|Garchomp, M|",
        "|switch|p1a: Flo|Floette-Eternal, F|100/100",
        "|turn|1",
        "|detailschange|p1a: Flo|Floette-Mega, F",
        "|-mega|p1a: Flo|Floette|Floettite",
        "|move|p1a: Flo|Moonblast|p2a: X",
        "|switch|p1a: Chomp|Garchomp, M|100/100",
        "|switch|p1a: Flo|Floette-Mega, F|100/100",
        "|move|p1a: Flo|Protect|p1a: Flo",
      ].join("\n"),
    );
    expect(t.p1.pokemon.map((p) => p.species)).toEqual([
      "Floette-Eternal",
      "Garchomp",
    ]);
    expect(t.p1.pokemon[0]).toMatchObject({
      moves: ["Moonblast", "Protect"],
      item: "Floettite",
    });
  });
  it("fixTeams fusionne les équipes déjà enregistrées, sans toucher à une vraie Floette", () => {
    const team = (...species: string[]) => ({
      version: 1,
      p1: {
        leads: [],
        pokemon: species.map((s) => ({ species: s, moves: [s] })),
      },
      p2: { leads: [], pokemon: [] },
    });
    const split = team("Floette-Eternal", "Floette");
    expect(fixTeams(split)).toBe(true);
    expect(split.p1.pokemon).toEqual([
      { species: "Floette-Eternal", moves: ["Floette-Eternal", "Floette"] },
    ]);
    expect(fixTeams(team("Floette", "Garchomp"))).toBe(false);
  });
});
