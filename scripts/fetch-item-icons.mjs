// Banque d'icônes d'objets : à lancer une seule fois (ou pour mettre à jour), avec `npm run sprites`.
// Télécharge depuis Showdown la planche des icônes d'objets et la liste des objets, puis écrit :
//   public/sprites/itemicons-sheet.png  (planche : cases de 24 × 24, 16 par ligne)
//   src/lib/item-index.json              (objet normalisé -> numéro de case, champ spritenum de Showdown)
// L'extension n'interroge jamais Showdown pour ces images. Même calcul que le client (battle-dex.js, getItemIcon).

import { mkdir, writeFile } from "node:fs/promises";

const BASE = "https://play.pokemonshowdown.com";
const root = new URL("..", import.meta.url);

async function get(path) {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`${path} : ${res.status}`);
  return res;
}

const [sheet, js] = await Promise.all([
  get("/sprites/itemicons-sheet.png").then((r) => r.arrayBuffer()),
  get("/data/items.js").then((r) => r.text()),
]);

// items.js : `exports.BattleItems = {leftovers:{name:"Leftovers",spritenum:242,…},…}`.
// Lu sans l'exécuter : début de chaque objet (clé + nom), puis son premier spritenum avant l'objet suivant.
const starts = [
  ...js.matchAll(/([a-z0-9]+):\{(?:[^{}]*?,)?name:"((?:[^"\\]|\\.)*)"/g),
];
const index = {};
for (let i = 0; i < starts.length; i++) {
  const from = starts[i].index;
  const to = i + 1 < starts.length ? starts[i + 1].index : js.length;
  const num = /spritenum:(\d+)/.exec(js.slice(from, to))?.[1];
  if (num !== undefined) index[starts[i][1]] = Number(num);
}
if (Object.keys(index).length < 400) throw new Error("format inattendu");

await mkdir(new URL("public/sprites/", root), { recursive: true });
await writeFile(
  new URL("public/sprites/itemicons-sheet.png", root),
  Buffer.from(sheet),
);
const sorted = Object.fromEntries(Object.entries(index).sort());
await writeFile(
  new URL("src/lib/item-index.json", root),
  JSON.stringify(sorted) + "\n",
);
console.log(
  `planche ${Math.round(sheet.byteLength / 1024)} Ko, ${Object.keys(sorted).length} objets`,
);
