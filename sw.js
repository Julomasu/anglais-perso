// Service worker : l'app marche hors ligne une fois ouverte une première fois.
// Change VERSION à chaque mise en ligne pour que les téléphones récupèrent la nouvelle version.
const VERSION = "cursus-v2";
const FICHIERS = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.webmanifest",
  "./matieres/index.json",
  "./src/app.js",
  "./src/contenu.js",
  "./src/correction.js",
  "./src/progression.js",
  "./src/rendu.js",
  "./src/voix.js",
  "./icones/icone.svg",
  "./icones/icone-180.png",
  "./icones/icone-192.png",
  "./icones/icone-512.png",
];

// Les chapitres sont listés dans matieres/index.json : on les met tous en cache à l'installation
async function chapitres() {
  const index = await (await fetch("./matieres/index.json", { cache: "no-store" })).json();
  return index.matieres.flatMap((m) => m.parties.flatMap((p) => p.modules.map((mod) => `./matieres/${m.id}/${mod}.json`)));
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await cache.addAll([...FICHIERS, ...(await chapitres())]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((cles) => Promise.all(cles.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Réseau d'abord (pour avoir le nouveau contenu), cache si hors ligne
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((rep) => {
        const copie = rep.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copie));
        return rep;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
