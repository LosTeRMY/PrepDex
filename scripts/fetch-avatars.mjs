// Banque d'avatars de dresseurs : à lancer une seule fois (ou pour mettre à jour), `npm run avatars`.
// Télécharge depuis Showdown tous les avatars officiels et la table numéro -> nom, puis écrit :
//   public/sprites/trainers/<nom>.png   (un fichier par avatar, 80 × 80)
//   src/lib/avatar-numbers.json         (anciens avatars désignés par un numéro, ex. "266" -> "…")
// Seuls les avatars personnalisés (« #nom ») restent chargés depuis Showdown, à l'affichage.

import { mkdir, writeFile } from "node:fs/promises";

const BASE = "https://play.pokemonshowdown.com";
const root = new URL("..", import.meta.url);
const dir = new URL("public/sprites/trainers/", root);

async function get(path) {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`${path} : ${res.status}`);
  return res;
}

// Objet littéral `BattleAvatarNumbers={…}` du fichier battle-dex-data.js.
function avatarNumbers(js) {
  const start = js.indexOf("BattleAvatarNumbers={");
  if (start < 0) throw new Error("BattleAvatarNumbers introuvable");
  const open = js.indexOf("{", start);
  const literal = js.slice(open, js.indexOf("}", open) + 1);
  // Uniquement des « nombre: 'nom' » : on vérifie avant d'évaluer.
  if (!/^[{}\s\w:,'"#.-]*$/.test(literal)) throw new Error("format inattendu");
  return Function(`return ${literal}`)();
}

const [listing, data] = await Promise.all([
  get("/sprites/trainers/").then((r) => r.text()),
  get("/js/battle-dex-data.js").then((r) => r.text()),
]);
const files = [...new Set(listing.match(/(?<=href=")[\w.-]+\.png(?=")/g))];
if (files.length < 100)
  throw new Error(`liste des avatars suspecte (${files.length})`);

await mkdir(dir, { recursive: true });
// 8 téléchargements à la fois, pour ne pas surcharger le serveur.
let next = 0;
let bytes = 0;
await Promise.all(
  Array.from({ length: 8 }, async () => {
    while (next < files.length) {
      const f = files[next++];
      const buf = Buffer.from(
        await (await get(`/sprites/trainers/${f}`)).arrayBuffer(),
      );
      bytes += buf.length;
      await writeFile(new URL(f, dir), buf);
    }
  }),
);

const numbers = avatarNumbers(data);
await writeFile(
  new URL("src/lib/avatar-numbers.json", root),
  JSON.stringify(numbers) + "\n",
);
console.log(
  `${files.length} avatars (${(bytes / 1024 / 1024).toFixed(1)} Mo), ${Object.keys(numbers).length} numéros`,
);
