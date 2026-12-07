// Types des attaques : à lancer une seule fois (ou pour mettre à jour), avec `npm run sprites`.
// Télécharge depuis Showdown la liste des attaques, puis écrit src/lib/move-types.json
// (attaque normalisée -> type, ex. hydropump -> Water). Types actuels (ex. Bite est Dark, même en Gen 1).
// L'extension n'interroge jamais Showdown pour ces données.

import { writeFile } from "node:fs/promises";

const res = await fetch("https://play.pokemonshowdown.com/data/moves.js");
if (!res.ok) throw new Error(`moves.js : ${res.status}`);
const js = await res.text();

// moves.js : `exports.BattleMovedex = {absorb:{num:71,…,name:"Absorb",…,type:"Grass",…},…}`.
// Lu sans l'exécuter : chaque nom, puis le premier type qui le suit.
const index = {};
for (const m of js.matchAll(/name:"((?:[^"\\]|\\.)*)"[^]*?\btype:"(\w+)"/g)) {
  index[m[1].toLowerCase().replace(/[^a-z0-9]/g, "")] = m[2];
}
if (Object.keys(index).length < 800) throw new Error("format inattendu");

const sorted = Object.fromEntries(Object.entries(index).sort());
await writeFile(
  new URL("../src/lib/move-types.json", import.meta.url),
  JSON.stringify(sorted) + "\n",
);
console.log(`${Object.keys(sorted).length} attaques`);
