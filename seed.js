// seed.js — v10.2: воспроизводимая генерация по СИДУ (пункт 1 плана улучшений).
// Все генераторы сайта дергают Math.random напрямую; WITH_SEED перехватывает
// Math.random на время синхронной генерации (mulberry32), поэтому один и тот же
// сид даёт байт-в-байт тот же результат на любой вкладке — и у любого игрока,
// открывшего ссылку ?seed=…&tab=….
// Пустой сид → обычный Math.random (как раньше). Кнопка «🔗 Ссылка» в шапке
// копирует URL с текущим сидом и вкладкой.
(function () {
  "use strict";

  // FNV-1a: строковый сид → 32-битное состояние генератора
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str == null ? "" : str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function withSeed(seed, fn) {
    const raw = String(seed == null ? "" : seed).trim();
    if (!raw) return fn(); // без сида — честный случайный ролл
    let state = hashSeed(raw);
    const rand = function () {
      // mulberry32
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const orig = Math.random;
    Math.random = rand;
    // v10.4: счётчик глубины — генераторы внутри WITH_SEED видят «мы под сидом»
    // и отключают недетерминированные примеси (анти-повтор предметов items.js),
    // иначе находки не воспроизводятся сидом
    globalThis.__SR_SEED_DEPTH__ = (globalThis.__SR_SEED_DEPTH__ || 0) + 1;
    try { return fn(); } finally {
      Math.random = orig;
      globalThis.__SR_SEED_DEPTH__--;
    }
  }

  // текущий сид из глобального поля шапки (пусто = случайно)
  function currentSeed() {
    if (typeof document === "undefined" || !document.getElementById) return "";
    const el = document.getElementById("globalSeed");
    return el ? String(el.value || "").trim() : "";
  }

  // генерация N штук: у каждой свой под-сид «сид:N» — серия воспроизводима,
  // но экземпляры не одинаковы
  function withSeedEach(seed, count, fn) {
    const raw = String(seed == null ? "" : seed).trim();
    const out = [];
    for (let i = 0; i < count; i++) out.push(withSeed(raw ? raw + ":" + i : "", function () { return fn(i); }));
    return out;
  }

  globalThis.WITH_SEED = withSeed;
  globalThis.WITH_SEED_EACH = withSeedEach;
  globalThis.SEED_HASH = hashSeed;
  globalThis.SEED_CURRENT = currentSeed;

  // браузер: разбор ?seed=…&tab=… при загрузке — сид подставляется в поле,
  // вкладка открывается; «🔗 Ссылка» копирует такой URL
  if (typeof document !== "undefined" && document.getElementById) {
    const qs = new URLSearchParams((typeof location !== "undefined" ? location.search : "").replace(/^\?/, ""));
    const qSeed = (qs.get("seed") || "").trim();
    if (qSeed) {
      const el = document.getElementById("globalSeed");
      if (el) el.value = qSeed;
    }
    document.addEventListener("DOMContentLoaded", function () {
      const qTab = (qs.get("tab") || "").trim();
      if (qTab) {
        const btn = document.querySelector('.tab[data-tab="' + qTab.replace(/"/g, "") + '"]');
        if (btn) btn.click();
      }
      const linkBtn = document.getElementById("btnSeedLink");
      const status = document.getElementById("seedStatus");
      if (linkBtn) linkBtn.addEventListener("click", function () {
        try {
          const active = document.querySelector(".tab.active");
          const tab = active ? String(active.getAttribute("data-tab") || "") : "";
          const seed = currentSeed();
          const u = new URL(typeof location !== "undefined" ? location.href : "https://example.local/");
          if (seed) u.searchParams.set("seed", seed); else u.searchParams.delete("seed");
          if (tab) u.searchParams.set("tab", tab);
          const url = u.toString();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(function () {
              if (status) status.textContent = "Ссылка с сидом скопирована: " + url;
            }).catch(function () {
              if (status) status.textContent = "URL с сидом: " + url;
            });
          } else if (status) {
            status.textContent = "URL с сидом: " + url;
          }
        } catch (eLink) {
          if (status) status.textContent = "Не удалось собрать ссылку: " + eLink.message;
        }
      });
    });
  }
})();
