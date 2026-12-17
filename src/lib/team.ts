// Extraction des équipes depuis le log d'un replay (toutes générations).
// On ne garde que ce que le combat a révélé : en gen 1-4, pas d'aperçu d'équipe, donc
// seulement les Pokémon sortis ; à partir de la gen 5, l'aperçu (|poke|) donne les 6 espèces.

export interface TeamPokemon {
  species: string; // espèce de base ("Garchomp", "Landorus-Therian") ; méga / formes temporaires : forme de départ
  moves: string[]; // attaques utilisées (dans l'ordre d'apparition)
  item?: string; // objet de départ, s'il a été révélé
  ability?: string; // talent, s'il a été révélé
  tera?: string; // type Téracristal (gen 9), s'il a été utilisé
}

export interface SideTeam {
  leads: string[]; // espèce(s) envoyée(s) en premier (2 en double)
  pokemon: TeamPokemon[];
  size?: number; // taille annoncée de l'équipe (|teamsize|)
}

export interface MatchTeams {
  version: number; // version de l'extraction (voir TEAMS_VERSION)
  p1: SideTeam;
  p2: SideTeam;
}

// À augmenter quand l'extraction change : les fiches plus anciennes seront réextraites à la demande.
export const TEAMS_VERSION = 1;

type Side = "p1" | "p2";

// Formes prises pendant le combat (méga, Téracristal, talents…) : on garde la forme de départ.
const BATTLE_FORM =
  /-(Mega(-[XYZ])?|Primal|Ultra|Busted|Zen|Blade|School|Hero|Ash|Noice|Hangry|Complete|Tera|Terastal|Stellar|Sunshine)$/;

// Noms qui restent différents de l'aperçu une fois la forme de combat retirée :
// Ogerpon Téracristallisé (masque Turquoise) = "Ogerpon-Teal-Tera", mais "Ogerpon" dans l'aperçu.
const SAME_AS: Record<string, string> = { "Ogerpon-Teal": "Ogerpon" };
const baseName = (species: string) => SAME_AS[species] ?? species;

// Méga dont la forme de départ n'est pas l'espèce de base : seule Floette-Eternal méga-évolue.
const MEGA_OF: Record<string, string> = { "Floette-Mega": "Floette-Eternal" };

// "Swampert-Mega, L50, M" -> "Swampert"
const speciesOf = (details: string) => {
  const name = details.split(",")[0].trim();
  return MEGA_OF[name] ?? baseName(name.replace(BATTLE_FORM, ""));
};

// Équipes enregistrées avant la correction des noms (SAME_AS, MEGA_OF) : la fiche en double est
// fusionnée dans la bonne (attaques, objet, talent, Téra). Renvoie true si quelque chose a changé.
export function fixTeams(t: MatchTeams): boolean {
  let changed = false;
  for (const side of [t.p1, t.p2]) {
    if (!side) continue;
    // « Floette » à côté de Floette-Eternal : la même, revenue en jeu après sa méga-évolution
    const eternal = side.pokemon.some((p) => p.species === "Floette-Eternal");
    const fixed = (species: string) =>
      eternal && species === "Floette" ? "Floette-Eternal" : baseName(species);
    for (const p of [...side.pokemon]) {
      const name = fixed(p.species);
      if (name === p.species) continue;
      changed = true;
      const target = side.pokemon.find((x) => x.species === name);
      if (!target) {
        p.species = name;
        continue;
      }
      for (const m of p.moves)
        if (!target.moves.includes(m)) target.moves.push(m);
      target.item ??= p.item;
      target.ability ??= p.ability;
      target.tera ??= p.tera;
      side.pokemon.splice(side.pokemon.indexOf(p), 1);
    }
    side.leads = side.leads.map(fixed);
  }
  return changed;
}

// "p1a: Nick" -> { side: "p1", slot: "p1a", nick: "Nick" } ; null si ce n'est pas un Pokémon.
function parseIdent(text: string | undefined) {
  const m = /^(p[12])([a-z]?): ?(.*)$/.exec(text?.trim() ?? "");
  return m
    ? { side: m[1] as Side, slot: m[1] + (m[2] || "a"), nick: m[3] }
    : null;
}

// Valeur d'une balise "[from] …" / "[of] …" dans les champs d'une ligne.
const tag = (fields: string[], name: string) =>
  fields
    .find((f) => f.startsWith(`[${name}]`))
    ?.slice(name.length + 2)
    .trim();

// Objets obtenus pendant le combat : ce n'est pas l'objet de départ de celui qui les reçoit.
const GAINED_ITEM = /^(ability: (Pickup|Harvest)|move: (Recycle|Bestow))$/;

export function extractTeams(log: string): MatchTeams {
  const sides: Record<Side, SideTeam> = {
    p1: { leads: [], pokemon: [] },
    p2: { leads: [], pokemon: [] },
  };
  const bySpecies = (side: Side, species: string) => {
    const list = sides[side].pokemon;
    let p = list.find((x) => x.species === species);
    // Aperçu « Urshifu-* » : la forme exacte est révélée à l'entrée en combat.
    p ??= list.find(
      (x) =>
        x.species.endsWith("-*") &&
        (species === x.species.slice(0, -2) ||
          species.startsWith(x.species.slice(0, -1))),
    );
    if (p) {
      if (p.species.endsWith("-*")) p.species = species;
      return p;
    }
    p = { species, moves: [] };
    list.push(p);
    return p;
  };

  const byNick = new Map<string, TeamPokemon>(); // "p1|Nick" -> Pokémon
  const active = new Map<
    string,
    {
      mon: TeamPokemon;
      movesSince: string[]; // attaques ajoutées depuis l'entrée (pour Illusion)
      transformed: boolean;
      lead: boolean; // entré avant le premier tour
    }
  >(); // slot -> Pokémon actif
  let started = false; // premier |turn| passé : les entrées suivantes ne sont plus des leads
  // Pokémon dont l'objet actuel n'est plus celui de départ (échangé, volé, ramassé).
  const swapped = new Set<TeamPokemon>();
  let trick: {
    user: TeamPokemon;
    target: TeamPokemon;
    userOrig: boolean; // l'objet donné par user était-il son objet de départ ?
    targetOrig: boolean;
  } | null = null;

  const monOf = (text: string | undefined) => {
    const id = parseIdent(text);
    if (!id) return null;
    return (
      active.get(id.slot)?.mon ?? byNick.get(`${id.side}|${id.nick}`) ?? null
    );
  };
  const setItem = (mon: TeamPokemon | null, item: string) => {
    // Le premier objet connu est l'objet de départ, sauf si le Pokémon en a déjà changé.
    if (mon && item && !swapped.has(mon)) mon.item ??= item;
  };
  const setAbility = (mon: TeamPokemon | null, ability: string) => {
    if (mon && ability) mon.ability ??= ability;
  };

  for (const line of log.split("\n")) {
    const f = line.split("|"); // f[0] = "" ; f[1] = type de ligne
    const type = f[1];
    const from = tag(f, "from");
    const of = tag(f, "of");

    switch (type) {
      case "teamsize": {
        const side = f[2] as Side;
        if (sides[side]) sides[side].size = Number(f[3]) || undefined;
        break;
      }
      case "poke": {
        const side = f[2] as Side;
        if (sides[side]) bySpecies(side, speciesOf(f[3]));
        break;
      }
      case "turn":
        started = true;
        break;
      case "switch":
      case "drag": {
        const id = parseIdent(f[2]);
        if (!id) break;
        const mon = bySpecies(id.side, speciesOf(f[3]));
        byNick.set(`${id.side}|${id.nick}`, mon);
        active.set(id.slot, {
          mon,
          movesSince: [],
          transformed: false,
          lead: !started,
        });
        if (!started) sides[id.side].leads.push(mon.species);
        break;
      }
      case "replace": {
        // Illusion (Zoroark) révélée : ce qui a été fait depuis l'entrée l'a été par Zoroark.
        const id = parseIdent(f[2]);
        const cur = id && active.get(id.slot);
        if (!id || !cur) break;
        const mon = bySpecies(id.side, speciesOf(f[3]));
        cur.mon.moves = cur.mon.moves.filter(
          (m) => !cur.movesSince.includes(m),
        );
        for (const m of cur.movesSince)
          if (!mon.moves.includes(m)) mon.moves.push(m);
        if (cur.lead) {
          const leads = sides[id.side].leads;
          const i = leads.indexOf(cur.mon.species);
          if (i >= 0) leads[i] = mon.species;
        }
        byNick.set(`${id.side}|${id.nick}`, mon);
        active.set(id.slot, { ...cur, mon, movesSince: [] });
        break;
      }
      case "move": {
        // Attaque appelée par une autre (Blabla Dodo, Métronome…) ou prolongée : déjà comptée ou pas la sienne.
        if (from) break;
        const id = parseIdent(f[2]);
        const cur = id && active.get(id.slot);
        const move = f[3];
        if (!cur || !move || cur.transformed) break;
        // Lutte, attaques Dynamax et capacités Z : pas l'attaque de base du Pokémon.
        if (
          move === "Struggle" ||
          /^(G-)?Max /.test(move) ||
          f.includes("[zeffect]")
        )
          break;
        if (!cur.mon.moves.includes(move)) {
          cur.mon.moves.push(move);
          cur.movesSince.push(move);
        }
        break;
      }
      case "-transform": {
        // Morphing : les attaques suivantes sont celles de la cible.
        const id = parseIdent(f[2]);
        const cur = id && active.get(id.slot);
        if (cur) cur.transformed = true;
        break;
      }
      case "-terastallize": {
        const mon = monOf(f[2]);
        if (mon) mon.tera ??= f[3];
        break;
      }
      case "-mega": {
        // |-mega|p1a: Nick|Charizard|Charizardite X
        setItem(monOf(f[2]), f[4]);
        break;
      }
      case "-activate": {
        // |-activate|p1a: Nick|item: Quick Claw  /  |ability: Synchronize
        if (f[3]?.startsWith("item: ")) setItem(monOf(f[2]), f[3].slice(6));
        else if (f[3]?.startsWith("ability: "))
          setAbility(monOf(f[2]), f[3].slice(9));
        else if (/^move: (Trick|Switcheroo)$/.test(f[3] ?? "")) {
          const user = monOf(f[2]);
          const target = monOf(of);
          trick =
            user && target
              ? {
                  user,
                  target,
                  userOrig: !swapped.has(user),
                  targetOrig: !swapped.has(target),
                }
              : null;
        }
        break;
      }
      case "-item": {
        const mon = monOf(f[2]);
        const item = f[3];
        if (/^move: (Trick|Switcheroo)$/.test(from ?? "")) {
          // L'objet reçu venait de l'autre Pokémon de l'échange : c'était son objet de départ
          // (s'il ne l'avait pas lui-même déjà échangé avant).
          if (trick && mon === trick.target && trick.userOrig)
            trick.user.item ??= item;
          if (trick && mon === trick.user && trick.targetOrig)
            trick.target.item ??= item;
          if (mon) swapped.add(mon);
        } else if (
          /^(move: (Thief|Covet)|ability: (Magician|Pickpocket))$/.test(
            from ?? "",
          )
        ) {
          setItem(monOf(of), item); // objet volé : c'était celui de la victime
          if (mon) swapped.add(mon);
        } else if (GAINED_ITEM.test(from ?? "")) {
          if (mon) swapped.add(mon);
        } else {
          setItem(mon, item); // révélé (Fouille, Ballon…) : l'objet du Pokémon nommé
          if (from === "ability: Frisk") setAbility(monOf(of), "Frisk");
        }
        break;
      }
      case "-enditem": {
        // Consommé, détruit ou arraché : l'objet du Pokémon nommé.
        setItem(monOf(f[2]), f[3]);
        break;
      }
      case "-ability": {
        const mon = monOf(f[2]);
        if (from === "ability: Trace") {
          setAbility(mon, "Trace");
          setAbility(monOf(of), f[3]); // le talent copié appartient à la cible
        } else if (!from?.startsWith("move:")) {
          setAbility(mon, f[3]); // Échange / Imitation : talent emprunté, ignoré
        }
        break;
      }
    }

    // Révélations indirectes sur n'importe quelle ligne : « [from] item: Leftovers », « [from] ability: Levitate ».
    // Le propriétaire est le Pokémon de [of] s'il y en a un (Casque Brut, Sable Volant…), sinon le Pokémon nommé.
    if (type !== "-item" && type !== "-ability" && type !== "-enditem") {
      const owner = () => monOf(of) ?? monOf(f[2]);
      if (from?.startsWith("item: ")) setItem(owner(), from.slice(6));
      else if (from?.startsWith("ability: "))
        setAbility(owner(), from.slice(9));
    }
  }

  return { version: TEAMS_VERSION, ...sides };
}
