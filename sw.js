// sw.js — v10.4: офлайн-кэш «Системы Развития» (п.9 плана улучшений).
// Precache всех локальных файлов сайта + html2canvas с CDN (jsdelivr отдаёт
// CORS-заголовки, поэтому попадает в кэш). Стратегия: cache-first, при мимо —
// сеть с подкладыванием в кэш (runtime). Смена версии CACHE = сброс старого.
const CACHE = "sr-gen-v10.4";

const LOCAL = [
  "./", "./index.html", "./manifest.json",
  "./icons/icon-192.png", "./icons/icon-512.png",
  "./data.js", "./logic.js", "./seed.js",
  "./beast-data.js", "./beast-seeds.js",
  "./app.js", "./beast.js", "./npc-names.js",
  "./items-seeds.js", "./items-seeds2.js", "./items-seeds3.js", "./items-seeds4.js", "./items-seeds5.js",
  "./items-core.js", "./items-core2.js", "./items-core3.js", "./items.js",
  "./ability-um-b64.js", "./ability-um-b642.js", "./ability-um-b643.js", "./ability-um-b644.js",
  "./ability-tech-b64.js", "./ability-tech-b642.js", "./ability-tech-b643.js", "./ability-tech-b644.js",
  "./ability-dna-b64.js", "./ability-dna-b642.js", "./ability-dna-b643.js", "./ability-dna-b644.js", "./ability-dna-b645.js",
  "./ability-loader.js", "./ability.js",
  "./art-core1.js", "./art-core2.js", "./art-core3.js", "./art-core4.js", "./art-core5.js", "./art-web.js", "./art.js",
  "./npc-core1.js", "./npc-core2.js", "./npc-core3.js", "./npc-core4.js", "./npc-core5.js", "./npc-web.js", "./npc.js",
  "./world.js", "./collection.js"
];
const CDN = ["https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // каждый файл отдельно: один сбой не валит всю установку
      return Promise.all(LOCAL.map(function (u) {
        return fetch(u, { cache: "no-cache" }).then(function (r) {
          if (r.ok || r.type === "opaque") return c.put(u, r.clone());
        }).catch(function () {});
      })).then(function () {
        return Promise.all(CDN.map(function (u) {
          return fetch(u, { mode: "cors", cache: "no-cache" }).then(function (r) {
            if (r.ok) return c.put(u, r.clone());
          }).catch(function () {});
        }));
      }).then(function () { return self.skipWaiting(); });
    })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const ours = url.origin === self.location.origin;
  if (!ours && CDN.indexOf(e.request.url) === -1) return; // прочие внешние — не трогаем
  e.respondWith(
    caches.match(e.request).then(function (r) {
      if (r) return r;
      return fetch(e.request).then(function (resp) {
        if (resp.ok) {
          const cl = resp.clone();
          caches.open(CACHE).then(function (c) { try { c.put(e.request, cl); } catch (e2) {} });
        }
        return resp;
      }).catch(function () {
        // офлайн и не в кэше: для страницы отдаём index.html
        if (ours && e.request.mode === "navigate") return caches.match("./index.html");
        return Response.error();
      });
    })
  );
});
