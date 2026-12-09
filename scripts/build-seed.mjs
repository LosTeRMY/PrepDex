// Fabrique la base livrée avec l'extension (public/smogon-seed.json) : la mémoire des topics de tournois
// Smogon déjà lus, pour que la première recherche d'un utilisateur ne relise pas tout depuis 2022.
//
// Mise à jour : dans l'extension, From tournaments, une recherche From 2022 To <année en cours> par tier,
// puis « Export (JSON) » dans docs/ (tournaments-gen1ou.json … tournaments-gen9ou.json, tournaments-gen9ubers.json…
// tournaments-gen9lc.json) ; ensuite
// `npm run seed`. La mémoire étant commune à tous les tiers, le dernier export contient tout ;
// la date de la base est celle du plus ancien export (ce qui a bougé depuis sera relu).

import fs from "node:fs";
import path from "node:path";

const DOCS = "docs";
const OUT = "public/smogon-seed.json";
const FROM = Date.UTC(2022, 0, 1); // les recherches ont été faites depuis 2022
const THREADS = "https://www.smogon.com/forums/threads/";

const files = fs
  .readdirSync(DOCS)
  .filter((f) => /^tournaments-gen\d[a-z]+\.json$/.test(f))
  .map((f) => ({ f, mtime: fs.statSync(path.join(DOCS, f)).mtimeMs }));
// 9 OU (RBY à SV) + 6 tiers SV (Ubers, UU, RU, NU, PU, LC)
if (files.length < 15) {
  console.error(
    `Il faut les 15 exports dans ${DOCS}/ (trouvés : ${files.length}).`,
  );
  process.exit(1);
}
const latest = files.reduce((a, b) => (b.mtime > a.mtime ? b : a));
const asOf = Math.floor(Math.min(...files.map((x) => x.mtime)));
const { cache } = JSON.parse(
  fs.readFileSync(path.join(DOCS, latest.f), "utf8"),
);

const sec = (ms) => (ms ? Math.round(ms / 1000) : 0);
const threads = Object.values(cache).map((t) => [
  t.id,
  t.url.startsWith(THREADS) ? t.url.slice(THREADS.length) : t.url,
  t.title,
  t.label,
  sec(t.startedAt),
  sec(t.lastPostAt),
  t.replies,
  t.sticky ? 1 : 0,
  t.source,
  t.multiGen ? 1 : 0,
  t.replayIds ?? null,
  t.readReplies ?? null,
  t.readLastPost ? sec(t.readLastPost) : null,
]);

fs.writeFileSync(OUT, JSON.stringify({ asOf, from: FROM, threads }));
const opened = threads.filter((t) => t[10]).length;
console.log(
  `${OUT} : ${threads.length} topics (${opened} lus), au ${new Date(asOf).toISOString().slice(0, 10)}, ` +
    `${(fs.statSync(OUT).size / 1e6).toFixed(1)} Mo`,
);
