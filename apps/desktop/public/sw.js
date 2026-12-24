// Ruan vetëm faqen "Nuk ka lidhje". Të dhënat e shkollës nuk ruhen kurrë në telefon.
const CACHE = "erp-offline-1";
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.add(new Request("offline.html", { cache: "reload" })),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request)
      // Tuneli përgjigjet me 5xx kur kompjuteri kryesor është i fikur.
      .then((reply) => (reply.status >= 500 ? null : reply))
      .catch(() => null)
      .then(async (reply) => reply ?? (await caches.match("offline.html"))),
  );
});
