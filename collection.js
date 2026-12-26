// collection.js — v10.2: КОЛЛЕКЦИЯ и пакетная печать (пункт 1 плана улучшений).
// ★ на каждой карточке кладёт её в localStorage (до 200 шт.); вкладка
// «💾 Коллекция» показывает список, отдаёт/принимает JSON и печатает карточки
// буклетом — одна карточка на лист А4, сколько бы их ни было.
// Хранилище вынесено в чистую фабрику COLLECTION_STORE(storage) — работает
// и в Node-тестах (подставляем фейковое хранилище).
(function () {
  "use strict";

  var KEY = "srCollectionV1";

  function store(storage) {
    function load() {
      try {
        const raw = storage.getItem(KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    }
    function save(arr) {
      try { storage.setItem(KEY, JSON.stringify(arr.slice(0, 200))); } catch (e2) {}
    }
    return {
      all: function () { return load(); },
      add: function (item) {
        const a = load();
        a.unshift(item);
        if (a.length > 200) a = a.slice(0, 200);
        save(a);
        return a.length;
      },
      remove: function (idx) {
        const a = load();
        a.splice(idx, 1);
        save(a);
        return a.length;
      },
      replaceAll: function (items) {
        const a = Array.isArray(items) ? items.filter(function (x) { return x && x.name && x.html; }) : [];
        save(a);
        return a.length;
      },
      clear: function () { save([]); return 0; }
    };
  }

  globalThis.COLLECTION_STORE = store;

  // ---------- браузерная часть ----------
  if (typeof document === "undefined" || !document.getElementById) return;

  function storage() {
    try { return window.localStorage; } catch (e) {
      return { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} };
    }
  }
  const st = store(storage());

  function activeTab() {
    const t = document.querySelector(".tab.active");
    return t ? String(t.getAttribute("data-tab") || "") : "";
  }

  function updateBadge() {
    const badge = document.getElementById("collBadge");
    const n = st.all().length;
    if (badge) badge.textContent = n > 0 ? " (" + n + ")" : "";
    const cnt = document.getElementById("collCount");
    if (cnt) cnt.textContent = "В коллекции: " + n + " (максимум 200)";
  }

  function renderList() {
    const list = document.getElementById("collList");
    if (!list) return;
    const items = st.all();
    if (!items.length) {
      list.innerHTML = '<p class="coll-empty">Пока пусто. Нажимайте «★» на любой карточке — зомби, звере, NPC, предмете, артефакте или генерации «Мира».</p>';
      updateBadge();
      return;
    }
    let h = "";
    items.forEach(function (it, i) {
      h += '<div class="coll-line"><span class="coll-idx">' + (i + 1) + '</span>' +
        '<b>' + escHtml(it.name || "—") + '</b>' +
        '<span class="coll-meta">' + escHtml(it.tab || "—") + " • " + escHtml(it.ts || "") +
        (it.seed ? " • сид " + escHtml(it.seed) : "") + '</span>' +
        '<button class="coll-show" data-i="' + i + '" type="button">👁 показать</button>' +
        '<button class="coll-del" data-i="' + i + '" type="button">✖</button></div>';
    });
    list.innerHTML = h;
    updateBadge();
  }

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/&gt;/g, "&gt;").replace(/"/g, "&quot;");
  }

  // ★ на карточках — делегирование: работает для всех вкладок сразу
  document.addEventListener("click", function (ev) {
    const t = ev.target;
    if (!t || !t.closest) return;
    const colBtn = t.closest("button.ic-col");
    if (colBtn) {
      const card = colBtn.closest(".zcard");
      if (!card) return;
      const nameEl = card.querySelector(".zname, .npc2-name");
      st.add({
        ts: new Date().toISOString().slice(0, 16).replace("T", " "),
        tab: activeTab(),
        name: nameEl ? nameEl.textContent.trim() : "Без имени",
        seed: (typeof globalThis.SEED_CURRENT === "function") ? globalThis.SEED_CURRENT() : "",
        html: card.outerHTML
      });
      renderList();
      colBtn.textContent = "★ 1"; // короткая подсказка «добавлено»
      setTimeout(function () { colBtn.textContent = "★"; }, 900);
      return;
    }
    const del = t.closest("button.coll-del");
    if (del) { st.remove(parseInt(del.getAttribute("data-i"), 10) || 0); renderList(); return; }
    const show = t.closest("button.coll-show");
    if (show) {
      const prev = document.getElementById("collPreview");
      const it = st.all()[parseInt(show.getAttribute("data-i"), 10) || 0];
      if (prev) { prev.innerHTML = it ? it.html : ""; prev.hidden = !it; }
      return;
    }
  });

  // CSS кнопки ★ и списка коллекции (один раз)
  if (!document.getElementById("coll-style")) {
    const cssSt = document.createElement("style");
    cssSt.id = "coll-style";
    cssSt.textContent =
      '.ic-col { background:#fff7df; border:1px solid #e6c34a; color:#8a6d00; padding:10px; border-radius:6px; font-size:.9rem; font-weight:bold; cursor:pointer; min-width:44px; }' +
      '.ic-col:hover { filter:brightness(.96); }' +
      '.coll-line { display:flex; gap:10px; align-items:center; padding:6px 2px; border-bottom:1px dotted rgba(0,0,0,.15); flex-wrap:wrap; }' +
      '.coll-idx { color:#8a8a96; min-width:26px; }' +
      '.coll-meta { color:#8a8a96; font-size:.82rem; }' +
      '.coll-empty { color:#8a8a96; }' +
      'button.coll-show, button.coll-del { background:#f4f4f6; border:1px solid rgba(0,0,0,.08); border-radius:6px; padding:5px 10px; cursor:pointer; }';
    document.head.appendChild(cssSt);
  }

  // экспорт / импорт / печать / очистка
  document.addEventListener("DOMContentLoaded", function () {
    renderList();
    const expBtn = document.getElementById("btnCollExport");
    const impBtn = document.getElementById("btnCollImport");
    const prnBtn = document.getElementById("btnCollPrint");
    const clrBtn = document.getElementById("btnCollClear");
    const ta = document.getElementById("collJson");
    if (expBtn && ta) expBtn.addEventListener("click", function () {
      ta.value = JSON.stringify(st.all(), null, 1);
      if (typeof ta.hidden !== "undefined") ta.hidden = false;
    });
    if (impBtn && ta) impBtn.addEventListener("click", function () {
      try {
        const data = JSON.parse(ta.value);
        const n = st.replaceAll(data);
        renderList();
        const status = document.getElementById("collStatus");
        if (status) status.textContent = "Импортировано: " + n;
      } catch (eImp) {
        const status2 = document.getElementById("collStatus");
        if (status2) status2.textContent = "Битый JSON: " + eImp.message;
      }
    });
    if (clrBtn) clrBtn.addEventListener("click", function () {
      if (window.confirm && !window.confirm("Очистить коллекцию полностью?")) return;
      st.clear();
      renderList();
    });
    if (prnBtn) prnBtn.addEventListener("click", function () {
      const items = st.all();
      const status = document.getElementById("collStatus");
      if (!items.length) { if (status) status.textContent = "Коллекция пуста — печатать нечего."; return; }
      const w = window.open("", "_blank");
      if (!w) { if (status) status.textContent = "Окно печати заблокировано браузером — разрешите всплывающие окна."; return; }
      let styles = "";
      try {
        document.querySelectorAll("style").forEach(function (s) { styles += "<style>" + s.textContent + "</style>"; });
      } catch (eSt) {}
      let body = "";
      items.forEach(function (it) { body += '<div class="print-page">' + (it.html || "") + '</div>'; });
      w.document.write('<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">' +
        '<title>Коллекция — Система Развития</title>' + styles +
        '<style>body { margin:0; background:#fff; }' +
        '.print-page { page-break-after: always; break-after: page; padding: 12px; }' +
        '.print-page button { display:none !important; }' +
        '@media print { .print-page { page-break-after: always; } }</style></head><body>' + body + '</body></html>');
      w.document.close();
      setTimeout(function () { try { w.focus(); w.print(); } catch (eP) {} }, 400);
      if (status) status.textContent = "Буклет: " + items.length + " карточка(ек), по одной на лист А4.";
    });
  });
})();
