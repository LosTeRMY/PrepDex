// Banque de mini-icônes : à lancer une seule fois (ou pour mettre à jour), `npm run sprites`.
// Télécharge depuis Showdown la planche des mini-icônes du teambuilder, la liste des espèces et les
// positions des formes spéciales, puis écrit :
//   public/sprites/pokemonicons-sheet.png  (planche : cases de 40 × 30, 12 par ligne)
//   src/lib/icon-index.json                 (espèce normalisée -> numéro de case)
// L'extension n'interroge plus jamais Showdown pour les images.
// Même calcul que le client Showdown (battle-dex.js, getPokemonIconNum).

import { mkdir, writeFile } from "node:fs/promises";

const BASE = "https://play.pokemonshowdown.com";
const root = new URL("..", import.meta.url);

async function get(path) {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`${path} : ${res.status}`);
  return res;
}

// Objet littéral `BattlePokemonIconIndexes={…}` du fichier battle-dex-data.js.
function iconIndexes(js) {
  const start = js.indexOf("BattlePokemonIconIndexes={");
  if (start < 0) throw new Error("BattlePokemonIconIndexes introuvable");
  const open = js.indexOf("{", start);
  let depth = 0;
  let end = open;
  for (; end < js.length; end++) {
    if (js[end] === "{") depth++;
    else if (js[end] === "}" && --depth === 0) break;
  }
  const literal = js.slice(open, end + 1);
  // Uniquement des « clé: nombre(+nombre) » : on vérifie avant d'évaluer.
  if (!/^[{}\s\w:+,'"-]*$/.test(literal)) throw new Error("format inattendu");
  return Function(`return ${literal}`)();
}

const [sheet, dex, data] = await Promise.all([
  get("/sprites/pokemonicons-sheet.png").then((r) => r.arrayBuffer()),
  get("/data/pokedex.json").then((r) => r.json()),
  get("/js/battle-dex-data.js").then((r) => r.text()),
]);

const index = {};
for (const [id, species] of Object.entries(dex)) {
  const num = species.num;
  if (num > 0 && num <= 1025) index[id] = num;
}
for (const [id, num] of Object.entries(iconIndexes(data))) index[id] = num;

await mkdir(new URL("public/sprites/", root), { recursive: true });
await writeFile(
  new URL("public/sprites/pokemonicons-sheet.png", root),
  Buffer.from(sheet),
);
const sorted = Object.fromEntries(Object.entries(index).sort());
await writeFile(
  new URL("src/lib/icon-index.json", root),
  JSON.stringify(sorted) + "\n",
);
console.log(
  `planche ${Math.round(sheet.byteLength / 1024)} Ko, ${Object.keys(sorted).length} espèces`,
);
