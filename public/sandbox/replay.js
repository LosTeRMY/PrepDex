// Démarre le lecteur (replay-player.js) avec le log du replay demandé (?id=…), téléchargé à l'ouverture.
// Chargé avant les scripts Showdown : le téléchargement du log commence tout de suite, et le lecteur
// démarre quand le log est arrivé ET que tous les scripts sont exécutés (DOMContentLoaded).
// ?theme=light|dark : thème de l'app.
(function () {
  const params = new URLSearchParams(location.search);
  const id = params.get("id") || "";
  const theme = params.get("theme") === "dark" ? "dark" : "light";
  const ready = () => parent.postMessage("replay-ready", "*"); // l'app retire son icône de chargement
  const domReady = new Promise((r) =>
    addEventListener("DOMContentLoaded", r, { once: true }),
  );
  const fail = (msg) =>
    domReady.then(() => {
      document.body.textContent = msg;
      ready();
    });

  if (!/^[\w-]+$/.test(id)) {
    fail("Replay unavailable.");
    return;
  }

  // Zoom automatique : la scène (combat + boutons, 640 × 440) occupe toute la largeur, jusqu'à
  // MAX_ZOOM (150 %), mais tient en hauteur pour que les boutons restent visibles sans défiler ;
  // le log est dessous, on fait défiler la page pour l'atteindre.
  const MAX_ZOOM = 1.5;
  const STAGE_W = 640;
  const STAGE_H = 440; // hauteur de .stage dans replay.html
  const PAD = 8 * 2; // marges (gauche et droite, haut et bas)
  const layout = () => {
    const wrapper = document.querySelector(".wrapper");
    if (!wrapper) return;
    // Largeur sans la barre de défilement
    const w = document.documentElement.clientWidth - PAD;
    const h = innerHeight - PAD;
    const zoom = Math.max(0.5, Math.min(MAX_ZOOM, w / STAGE_W, h / STAGE_H));
    wrapper.style.setProperty("--zoom", zoom.toFixed(3));
  };
  layout();
  addEventListener("resize", layout);

  const log = fetch(`https://replay.pokemonshowdown.com/${id}.json`)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    })
    .then((d) => String(d.log || ""));

  Promise.all([log, domReady]).then(
    ([text]) => {
      try {
        // Le lecteur lit le log dans <script type="text/plain" class="battle-log-data">
        const data = document.createElement("script");
        data.type = "text/plain";
        data.className = "battle-log-data";
        data.textContent = text;
        document.body.appendChild(data);
        Replays.init();
        Replays.changeSetting("color", theme);
        ready();
      } catch {
        fail("Replay player unavailable."); // scripts Showdown non chargés (hors ligne…)
      }
    },
    () => fail("Replay not found."),
  );
})();
