// IndexedDB, partagée entre le service worker et la page bibliothèque :
// - "matches" : un enregistrement par match, clé = roomid ;
// - "players" : regroupements de comptes d'un même joueur, clé = id (ajoutée en version 2).
// Version 3 : index "ids" de "matches" supprimé (jamais utilisé : les filtres se font en mémoire).

import { toID } from "./protocol";
import { fixTeams } from "./team";
import type { Match, PlayerGroup } from "./types";

const STORE = "matches";
const PLAYERS = "players";
let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    // Nom d'origine (avant PrepDex) gardé : le changer donnerait une base vide
    const req = indexedDB.open("smogtours-watch", 3);
    // Création ou mise à niveau : on ajoute les tables manquantes et on retire l'index inutile,
    // les données restent.
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE))
        db.createObjectStore(STORE, { keyPath: "roomid" });
      else {
        const s = req.transaction!.objectStore(STORE);
        if (s.indexNames.contains("ids")) s.deleteIndex("ids");
      }
      if (!db.objectStoreNames.contains(PLAYERS))
        db.createObjectStore(PLAYERS, { keyPath: "id" });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Une autre page demande une version plus récente : on libère la base.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

const reqP = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function tx<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => Promise<T>,
  store = STORE,
): Promise<T> {
  const t = (await open()).transaction(store, mode);
  const done = new Promise((resolve, reject) => {
    t.oncomplete = resolve;
    t.onerror = t.onabort = () => reject(t.error);
  });
  let result: T;
  try {
    result = await fn(t.objectStore(store));
  } catch (e) {
    // Erreur en cours de route (ex. fiche invalide à l'import) : on annule tout, rien n'est écrit.
    try {
      t.abort();
    } catch {}
    await done.catch(() => {});
    throw e;
  }
  await done;
  return result;
}

// Signale à la bibliothèque (useMatches) que la base a changé : à appeler après chaque écriture.
export const libraryChanged = () =>
  chrome.storage.local.set({ dbRev: Date.now() });

// Pseudos normalisés du match (champ "ids", filtre par joueur).
const idsOf = (m: Partial<Match>) => [m.p1, m.p2].filter(Boolean).map(toID);

export const getMatch = (roomid: string) =>
  tx("readonly", (s) => reqP(s.get(roomid) as IDBRequest<Match | undefined>));
export const allMatches = () =>
  tx("readonly", (s) => reqP(s.getAll() as IDBRequest<Match[]>));
export const deleteMatch = (roomid: string) =>
  tx("readwrite", (s) => reqP(s.delete(roomid)));

// Fusionne un patch dans le match (ou le crée). Les valeurs undefined sont ignorées.
export function saveMatch(
  roomid: string,
  patch: Partial<Match>,
): Promise<Match> {
  return tx("readwrite", async (s) => {
    const cur: Match = (await reqP(
      s.get(roomid) as IDBRequest<Match | undefined>,
    )) || { roomid, ids: [] };
    for (const [k, v] of Object.entries(patch))
      if (v !== undefined) (cur as any)[k] = v;
    cur.ids = idsOf(cur);
    await reqP(s.put(cur));
    return cur;
  });
}

export const importMatches = (records: Match[]) =>
  tx("readwrite", async (s) => {
    for (const r of records) {
      if (r.teams) fixTeams(r.teams); // export d'une version plus ancienne
      await reqP(s.put({ ...r, ids: idsOf(r) }));
    }
  });

// Correction unique des équipes déjà enregistrées (fixTeams), sans rien retélécharger.
// Renvoie le nombre de matchs corrigés.
export const fixStoredTeams = () =>
  tx("readwrite", async (s) => {
    let n = 0;
    for (const m of await reqP(s.getAll() as IDBRequest<Match[]>))
      if (m.teams && fixTeams(m.teams)) {
        await reqP(s.put(m));
        n++;
      }
    return n;
  });

// ---------- regroupements de comptes ----------
export const allGroups = () =>
  tx("readonly", (s) => reqP(s.getAll() as IDBRequest<PlayerGroup[]>), PLAYERS);
export const putGroup = (g: PlayerGroup) =>
  tx("readwrite", (s) => reqP(s.put(g)), PLAYERS);
export const deleteGroup = (id: string) =>
  tx("readwrite", (s) => reqP(s.delete(id)), PLAYERS);
