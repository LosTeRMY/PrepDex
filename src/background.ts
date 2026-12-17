// Service worker : surveille les combats smogtours des tiers choisis,
// notifie au démarrage d'un match et enregistre le replay à la fin.
//
// Cycle d'un match :
//   apparaît dans le roomlist  -> "live" (+ notification)
//   disparaît du roomlist      -> "ended", on cherche le replay
//   replay trouvé              -> "saved"  /  pas trouvé après les relances -> "missing"

import {
  SERVER_URL,
  CLIENT_URL,
  formatOf,
  replayIdOf,
  toID,
} from "./lib/protocol";
import { fetchReplay } from "./lib/replay";
import {
  getMatch,
  saveMatch,
  allMatches,
  deleteMatch,
  libraryChanged,
  fixStoredTeams,
  allGroups,
} from "./lib/db";
import { DEFAULT_SETTINGS, getSettings, type Status } from "./shared/settings";
import { autoGroups, FOLLOWED_KEY, getList } from "./shared/players";

const POLL_MS = 10_000;
const TIMEOUT_MS = 8_000;
const FRESH_MS = 90_000; // au-delà, on a pu rater des choses : pas de notification au réveil
const RETRY_DELAYS = [5, 15, 30, 60, 120, 300].map((s) => s * 1000);
const LOG_MAX = 200;
const ROOMLIST_MAX = 100; // le serveur ne renvoie que les 100 derniers combats d'une liste

// Infos d'une room dans la réponse roomlist.
type RoomInfo = { p1?: string; p2?: string };
// Replay à récupérer : tentative n° attempt, prochaine tentative à next.
type PendingJob = { roomid: string; attempt: number; next: number };
// État persistant de la surveillance.
interface State {
  live: Record<string, string>; // roomid -> format
  pending: PendingJob[];
  lastPollAt: number;
}

// ---------- journal ----------
let logBuf: string[] | null = null;
let logLoad: Promise<string[]> | null = null; // lecture partagée : deux appels simultanés reçoivent le même tableau
let logTimer: ReturnType<typeof setTimeout> | undefined;
async function log(...parts: unknown[]) {
  const line = `${new Date().toLocaleTimeString("fr-FR")} ${parts.join(" ")}`;
  console.log("[prepdex]", line);
  logBuf ??= await (logLoad ??= chrome.storage.local
    .get("log")
    .then((r) => (r.log as string[]) || []));
  logBuf.push(line);
  logBuf.splice(0, logBuf.length - LOG_MAX);
  clearTimeout(logTimer);
  logTimer = setTimeout(() => chrome.storage.local.set({ log: logBuf }), 500);
}

// ---------- stockage ----------
async function getState(): Promise<State> {
  const { state } = await chrome.storage.local.get("state");
  return { live: {}, pending: [], lastPollAt: 0, ...(state as Partial<State>) };
}
const saveState = (state: State) => chrome.storage.local.set({ state });
const setStatus = (status: Status) => chrome.storage.local.set({ status });

// Une seule opération sur l'état à la fois.
let chain: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn);
  // La file reste utilisable même si l'écriture du journal échoue.
  chain = run.catch((e) => log("error", e?.message || e)).catch(() => {});
  return run;
}

// ---------- connexion ----------
let ws: WebSocket | null = null;
let waiter: {
  resolve: (rooms: Record<string, RoomInfo>) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
} | null = null;
let pollTimer: ReturnType<typeof setInterval> | undefined;

function connect() {
  if (ws) return;
  log("connecting to", SERVER_URL);
  ws = new WebSocket(SERVER_URL);
  ws.onopen = () => {
    log("connected");
    setStatus({ connected: true });
    clearInterval(pollTimer);
    pollTimer = setInterval(poll, POLL_MS);
    poll();
  };
  ws.onmessage = (ev) => onMessage(String(ev.data));
  ws.onclose = () => {
    log("disconnected");
    ws = null;
    clearInterval(pollTimer);
    pollTimer = undefined;
    cancelWaiter("disconnected");
    setStatus({ connected: false });
    setTimeout(ensureRunning, 5000);
  };
}

function onMessage(data: string) {
  const prefix = "|queryresponse|roomlist|";
  for (const line of data.split("\n")) {
    if (line.startsWith(prefix) && waiter) {
      const w = waiter;
      waiter = null;
      clearTimeout(w.timer);
      try {
        w.resolve(JSON.parse(line.slice(prefix.length))?.rooms || {});
      } catch (e) {
        w.reject(e as Error);
      }
    } else if (line.startsWith("|popup|") || line.startsWith("|error|")) {
      log("server:", line.slice(0, 200));
    }
  }
}

// Annule la requête en cours (déconnexion, pause) avec son minuteur.
function cancelWaiter(reason: string) {
  if (!waiter) return;
  clearTimeout(waiter.timer);
  waiter.reject(new Error(reason));
  waiter = null;
}

// Une requête à la fois : les réponses du serveur ne disent pas à quelle liste (tier) elles correspondent.
// Sans réponse à temps, on ferme la connexion (reconnexion 5 s plus tard) : une réponse tardive
// serait sinon prise pour celle du tier suivant, qui paraîtrait vide et verrait ses matchs « terminés ».
function queryRoomlist(tier: string): Promise<Record<string, RoomInfo>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (waiter?.timer === timer) waiter = null;
      reject(new Error("no response"));
      ws?.close();
    }, TIMEOUT_MS);
    waiter = { resolve, reject, timer };
    ws!.send(`|/cmd roomlist ${tier}`);
  });
}

// ---------- sondage ----------
// Au plus un sondage en attente : si le serveur est lent, les sondages ne s'empilent pas.
let pollQueued: Promise<void> | null = null;
function poll() {
  return (pollQueued ??= exclusive(async () => {
    pollQueued = null;
    const settings = await getSettings();
    if (!settings.enabled) return; // en pause : on ne touche à rien
    const state = await getState();
    const now = Date.now();

    const seen = new Map<string, RoomInfo>(); // roomid -> {p1, p2}
    const checked = new Set<string>(); // tiers dont on a bien reçu la liste
    // Joueurs suivis (cloche) : leurs matchs dans tous les tiers
    const followed = new Set(await getList(FOLLOWED_KEY));
    // Regroupements : un compte suivi fait suivre tous les comptes de son joueur (même liés après la cloche)
    if (followed.size)
      for (const g of [...(await allGroups()), ...(await autoGroups())])
        if (g.accounts.some((a) => followed.has(a)))
          for (const a of g.accounts) followed.add(a);
    let allChecked = false; // liste de tous les combats bien reçue et complète
    // Une seule requête : la liste de tous les combats, triée ici (tiers suivis + joueurs suivis).
    if (
      ws?.readyState === WebSocket.OPEN &&
      (settings.tiers.length || followed.size)
    ) {
      try {
        const rooms = Object.entries(await queryRoomlist(""));
        for (const [roomid, info] of rooms) {
          const format = formatOf(roomid);
          if (
            format &&
            (settings.tiers.includes(format) ||
              followed.has(toID(info.p1 ?? "")) ||
              followed.has(toID(info.p2 ?? "")))
          )
            seen.set(roomid, info);
        }
        if (rooms.length < ROOMLIST_MAX) {
          allChecked = true;
          for (const tier of settings.tiers) checked.add(tier);
        } else {
          // Liste pleine (100 combats, très rare) : peut-être tronquée, on redemande tier par tier
          log("roomlist (all) full: asking each tier");
          for (const tier of settings.tiers) {
            if (ws?.readyState !== WebSocket.OPEN) break; // connexion fermée (délai dépassé)
            try {
              for (const [roomid, info] of Object.entries(
                await queryRoomlist(tier),
              ))
                if (formatOf(roomid) === tier) seen.set(roomid, info);
              checked.add(tier);
            } catch (e) {
              log("roomlist", tier, ":", (e as Error).message);
            }
          }
        }
      } catch (e) {
        log("roomlist :", (e as Error).message);
      }
    }

    let changed = false;

    // Nouveaux matchs
    const notify = settings.notifications && now - state.lastPollAt < FRESH_MS;
    for (const [roomid, { p1, p2 }] of seen) {
      if (state.live[roomid] || (await getMatch(roomid))) continue;
      const format = formatOf(roomid)!;
      state.live[roomid] = format;
      await saveMatch(roomid, {
        format,
        p1,
        p2,
        startedAt: now,
        status: "live",
      });
      if (notify) notifyStart(roomid, format, p1, p2);
      log("match", roomid, p1, "vs", p2);
      changed = true;
    }

    // Matchs terminés : absents d'une liste bien reçue, ou tier retiré des réglages (et plus de joueur suivi)
    for (const [roomid, format] of Object.entries(state.live)) {
      if (seen.has(roomid)) continue;
      if (settings.tiers.includes(format) && !checked.has(format)) continue; // liste non reçue : on attend
      if (!settings.tiers.includes(format) && followed.size && !allChecked)
        continue; // match d'un joueur suivi : liste de tous les combats non reçue
      delete state.live[roomid];
      state.pending.push({ roomid, attempt: 0, next: now + RETRY_DELAYS[0] });
      await saveMatch(roomid, { status: "ended" });
      log("ended", roomid);
      changed = true;
    }

    if (checked.size || allChecked) state.lastPollAt = now;
    // Mise en pause pendant ce sondage : on garde les replays en attente pour la reprise.
    const stillEnabled = (await getSettings()).enabled;
    if (stillEnabled && (await fetchPendingReplays(state))) changed = true;
    await saveState(state);
    if (stillEnabled) {
      await setStatus({
        connected: ws?.readyState === WebSocket.OPEN,
        lastPollAt: state.lastPollAt,
        liveCount: Object.keys(state.live).length,
      });
    }
    if (changed) libraryChanged();
  }));
}

// ---------- replays ----------
// Renvoie true si un match a changé de statut.
async function fetchPendingReplays(state: State): Promise<boolean> {
  const now = Date.now();
  const remaining: PendingJob[] = [];
  let changed = false;
  for (const job of state.pending) {
    if (job.next > now) {
      remaining.push(job);
      continue;
    }
    if (await tryFetchReplay(job.roomid)) {
      changed = true;
      continue;
    }
    job.attempt++;
    if (job.attempt < RETRY_DELAYS.length) {
      job.next = now + RETRY_DELAYS[job.attempt];
      remaining.push(job);
    } else {
      await saveMatch(job.roomid, { status: "missing" });
      log("replay not found", job.roomid);
      changed = true;
    }
  }
  state.pending = remaining;
  return changed;
}

// Échec (pas encore en ligne, délai dépassé…) : false, la relance suivante est programmée.
async function tryFetchReplay(roomid: string): Promise<boolean> {
  const id = replayIdOf(roomid);
  try {
    await saveMatch(roomid, await fetchReplay(id));
    log("replay", id);
    return true;
  } catch (e) {
    log("replay", id, ":", (e as Error).message);
    return false;
  }
}

// ---------- notification ----------
function notifyStart(roomid: string, format: string, p1?: string, p2?: string) {
  chrome.notifications.create(roomid, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: `${format} — match started`,
    message: `${p1 || "?"} vs ${p2 || "?"}`,
    contextMessage: "smogtours · clic pour regarder",
    silent: true,
  });
}

chrome.notifications.onClicked.addListener((id) => {
  chrome.tabs.create({ url: `${CLIENT_URL}/${id}` });
  chrome.notifications.clear(id);
});

// ---------- corbeille ----------
// Un match en corbeille garde sa fiche (deletedAt) : la surveillance ne le recrée donc pas.
// La corbeille est vidée à la fermeture de la bibliothèque (et au démarrage, par sécurité) :
// on supprime la fiche et on l'oublie aussi dans state, pour qu'aucun sondage ne la recrée.
// Un match encore en cours reste en corbeille jusqu'à une purge après sa fin : supprimé maintenant,
// il serait recréé au sondage suivant puisqu'il est toujours dans le roomlist.
function purgeTrash() {
  return exclusive(async () => {
    const state = await getState();
    const old = (await allMatches()).filter(
      (m) => m.deletedAt && !state.live[m.roomid],
    );
    if (!old.length) return;
    const ids = new Set(old.map((m) => m.roomid));
    for (const id of ids) await deleteMatch(id);
    for (const id of ids) delete state.live[id];
    state.pending = state.pending.filter((j) => !ids.has(j.roomid));
    await saveState(state);
    libraryChanged();
    log("trash purged:", ids.size, "match(es)");
  });
}

// ---------- cycle de vie ----------
async function ensureRunning() {
  const { enabled } = await getSettings();
  if (!enabled) return pause();
  // Online = toujours connecté, même sans tier ni joueur suivi (rien n'est alors enregistré)
  connect();
}

// Surveillance désactivée : on se déconnecte et on ne fait plus rien.
// Les matchs live et les replays en attente restent dans state pour la reprise.
async function pause() {
  clearInterval(pollTimer);
  pollTimer = undefined;
  if (ws) {
    const w = ws;
    ws = null;
    w.onclose = null; // pas de reconnexion automatique
    w.close();
    cancelWaiter("paused");
    log("paused");
  }
  const status =
    ((await chrome.storage.local.get("status")).status as Status) || {};
  if (!status.paused) {
    const { lastPollAt } = await getState();
    await setStatus({
      connected: false,
      paused: true,
      lastPollAt,
      liveCount: status.liveCount,
    });
  }
}

chrome.alarms.create("keepalive", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(ensureRunning);
chrome.runtime.onStartup.addListener(ensureRunning);
chrome.runtime.onStartup.addListener(purgeTrash);

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  // Équipes enregistrées par une version précédente : noms corrigés (ex. Ogerpon compté deux fois)
  if (reason === "update") {
    const n = await fixStoredTeams();
    if (n) {
      libraryChanged();
      log(`teams fixed in ${n} match(es)`);
    }
  }
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({
    settings: { ...DEFAULT_SETTINGS, ...(settings as object) },
  });
  purgeTrash();
  ensureRunning();
});

chrome.storage.onChanged.addListener((changes) => {
  if ((changes.log?.newValue as string[] | undefined)?.length === 0)
    logBuf = [];
  if (changes.settings || changes[FOLLOWED_KEY]) ensureRunning();
});

// Bibliothèque : une seule fenêtre dédiée. Ouverte en 1345 × 757 (16:9) (taille maximum) ; la bibliothèque
// garde ensuite ses proportions, entre un minimum et ce maximum, sans dépasser l'écran (useLibraryWindowSize).
async function openLibrary() {
  const url = chrome.runtime.getURL("library.html");
  const wins = await chrome.windows.getAll({
    populate: true,
    windowTypes: ["popup"],
  });
  const existing = wins.find((w) => w.tabs?.some((t) => t.url === url));
  if (existing?.id != null) {
    await chrome.storage.session.set({ libWindowId: existing.id });
    await chrome.windows.update(existing.id, {
      focused: true,
      drawAttention: true,
    });
    return;
  }
  const win = await chrome.windows.create({
    url,
    type: "popup",
    width: 1345,
    height: 757,
  });
  await chrome.storage.session.set({ libWindowId: win?.id });
}

// Fermeture de la bibliothèque : on vide la corbeille.
chrome.windows.onRemoved.addListener(async (windowId) => {
  const { libWindowId } = await chrome.storage.session.get("libWindowId");
  if (windowId !== libWindowId) return;
  await chrome.storage.session.remove("libWindowId");
  purgeTrash();
});

// Messages envoyés par le popup et la bibliothèque.
type Message =
  | { type: "openLibrary" }
  | { type: "pollNow" }
  | { type: "retryReplay"; roomid: string };

chrome.runtime.onMessage.addListener((msg: Message, _sender, sendResponse) => {
  const reply = (p: Promise<unknown>) => {
    p.then(
      () => sendResponse(true),
      () => sendResponse(false),
    );
    return true; // réponse asynchrone
  };
  if (msg?.type === "openLibrary") return reply(openLibrary());
  if (msg?.type === "pollNow") return reply(ensureRunning().then(poll));
  if (msg?.type === "retryReplay") {
    return reply(
      exclusive(async () => {
        const state = await getState();
        if (!state.pending.some((j) => j.roomid === msg.roomid)) {
          state.pending.push({ roomid: msg.roomid, attempt: 0, next: 0 });
        }
        await saveState(state);
        // En pause, poll() ne fait rien : le match attend la reprise en "fetching…".
        await saveMatch(msg.roomid, { status: "ended" });
        libraryChanged();
      }).then(poll),
    );
  }
});

ensureRunning();
