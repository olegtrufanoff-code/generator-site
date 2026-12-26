// items.js — веб-порт генератора предметов «Системы Развития» v8.62
// (scBuildFromRow v7.7→v8.43, items-core*.js). Вместо листа «Справочник» —
// сиды items-seeds*.js; вместо панели таблицы — форма на вкладке «Предметы»;
// карточка — .zcard на странице (кнопка PNG у каждой карточки).
(function () {
  "use strict";

  // ---------- ЧТЕНИЕ «СПРАВОЧНИКА» (веб-версия scLoad) ----------
  function parseSeedRows(seed) {
    return String(seed || "").split("\n").filter(function (l) { return l.trim(); })
      .map(function (l) { return l.split("|").map(function (c) { return c.trim(); }); });
  }

  function scLoadWeb() {
    var items = [], prefixes = [];
    parseSeedRows(globalThis.ITEM_SEED).forEach(function (c) {
      if (!c[0] || !c[2]) return;
      items.push({
        name: c[0], gender: c[1] || "м", type: c[2], slot: c[3] || "—",
        path: c[4], desc: c[5], stat: c[6], stat2: c[7],
        mech: c[8], dmgPz: c[9], uni: c[10]
      });
    });
    parseSeedRows(globalThis.ITEM_PREFIX_SEED).forEach(function (c) {
      if (!c[0] || !c[2]) return;
      prefixes.push({
        path: c[0],
        tier: Math.max(1, Math.min(3, Math.round(Number(c[1]) || 1))),
        forms: { "м": c[2], "ж": c[3] || c[2], "с": c[4] || c[2], "мн": c[5] || c[2] }
      });
    });
    // v8.40: запрещённые предметы («Стимулятор восприятия») вырезаются из пула
    items = items.filter(function (rF40) { return !itForbiddenName(rF40.name); });
    return { items: items, prefixes: prefixes, ok: items.length > 0, sheet: "items-seeds", header: true };
  }

  var _SC_WEB_CACHE = null;
  function scLoad(force) {
    if (_SC_WEB_CACHE && !force) return _SC_WEB_CACHE;
    _SC_WEB_CACHE = scLoadWeb();
    return _SC_WEB_CACHE;
  }
  globalThis.scLoad = scLoad; // scPickPrefix (items-core) вызывает scLoad напрямую

  // Листа «Оружие» в вебе нет — профиль ищется только во встроенном каноне
  // IT_WEAPON_CANON v3 (250 профилей).
  function itWeaponSheetProfiles() { return []; }
  globalThis.itWeaponSheetProfiles = itWeaponSheetProfiles;

  // ---------- ЧИСТОЕ ЯДРО (generateItem / generateItems71 v7.9–v8.19) ----------
  var _recentNames = {};   // анти-повтор сессии (окно 25, как v8.19)

  // v10.4 (сид в находки): анти-повтор хранит память между вызовами и потому
  // ЛОМАЕТ воспроизводимость по сиду. Внутри WITH_SEED (см. seed.js,
  // __SR_SEED_DEPTH__) анти-повтор отключается — ролл становится чистой
  // функцией от сида; вне сида работает как раньше.
  function seedDepth() {
    return (typeof globalThis.__SR_SEED_DEPTH__ === "number") ? globalThis.__SR_SEED_DEPTH__ : 0;
  }

  function rememberName(name) {
    if (seedDepth() > 0) return; // под сидом — без примесей
    var key = String(name || "").trim().toLowerCase();
    _recentNames[key] = 1;
    var keys = Object.keys(_recentNames);
    if (keys.length > 60) { delete _recentNames[keys[0]]; }
  }

  function rollItemsWeb(opts) {
    var o = opts || {};
    var data = scLoad();
    var pool = data.items.slice();

    // фильтр ПУТЬ (как в generateItems71, шаг 4)
    var pathTxt = String(o.path || "").trim();
    if (/^(любой|любый|все|всё|нет|-|—|случайн\S*|рандом)$/i.test(pathTxt)) pathTxt = "";
    var pathCan = pathTxt ? itParsePath(pathTxt) : "";
    if (pathTxt && !pathCan) {
      var hits = itUniqPaths(data.items).filter(function (pp) { return slotMatch(pp, pathTxt); });
      if (hits.length === 1) pathCan = hits[0];
    }
    if (pathCan) pool = pool.filter(function (r) { return r.path === pathCan; });

    // фильтр ТИП
    var typeTxt = String(o.type || "").trim();
    if (/^(любой|любый|все|всё|нет|-|—|случайн\S*|рандом)$/i.test(typeTxt)) typeTxt = "";
    var typeCan = typeTxt ? itParseType(typeTxt, data.items) : "";
    if (typeCan) pool = pool.filter(function (r) { return r.type === typeCan; });

    // фильтр СЛОТ (с синонимами NPC-названий)
    var slotTxt = String(o.slot || "").trim();
    if (/^(любой|любый|все|всё|нет|-|—|случайн\S*|рандом)$/i.test(slotTxt)) slotTxt = "";
    var slotCan = slotTxt ? itFindSlot(slotTxt, data.items) : "";
    if (slotTxt) pool = pool.filter(function (r) { return itMatchSlot(r.slot, slotTxt); });

    // v7.9: пусто по фильтру? СИНТЕЗИРУЕМ заготовки, а не отказываем
    var synthNote = "";
    if (!pool.length) {
      pool = itSynthPool(pathCan || pathTxt, typeCan || typeTxt, slotTxt);
      synthNote = "в «Справочнике» нет строк под эти параметры — использованы встроенные заготовки (" + pool.length + ")";
    }

    // редкость: forced или случайная по весам 45/25/15/10/5
    var rForce = -1;
    if (o.rarity && !/случай|люб|рандом/i.test(String(o.rarity))) {
      rForce = itParseRarity(o.rarity);
      if (rForce < 0) rForce = -1;
    }

    // сколько (1–50, дефолт 10 — как в generateItems71)
    var count = Math.max(1, Math.min(50, Math.round(Number(o.count) || 10)));

    // v8.19: анти-повтор — окно 25 имён + учёт дублей ВНУТРИ партии
    var items = [], usedLocal = {};
    for (var i = 0; i < count; i++) {
      var row = pool[Math.floor(Math.random() * pool.length)];
      for (var t = 0; t < 8; t++) {
        var key = String(row.name).trim().toLowerCase();
        if (!usedLocal[key] && !(seedDepth() === 0 && _recentNames[key] && pool.length > 3)) break;
        row = pool[Math.floor(Math.random() * pool.length)];
      }
      usedLocal[String(row.name).trim().toLowerCase()] = true;
      var rIdx = (rForce >= 0) ? rForce : scRarityRoll();
      var it = scBuildFromRow(row, rIdx, 1);
      rememberName(it.name);
      items.push(it);
    }

    return {
      items: items,
      synthNote: synthNote,
      poolSize: pool.length,
      pathCan: pathCan,
      typeCan: typeCan,
      slotCan: slotCan,
      srcLabel: "«Справочник»: " + data.items.length + " предметов, " + data.prefixes.length + " префиксов"
    };
  }

  // ---------- КАРТОЧКА (дизайн .icard v7.7 на классах сайта) ----------
  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  var RARITY_VARS = {
    "Обычная":     "--rarity-color:#7e7e8e;--rarity-glow:rgba(126,126,142,.2);--rarity-bg:#e4e4e9;--rarity-text-color:#4e4e5a;--card-bg-gradient:linear-gradient(135deg,#ffffff 0%,#f4f4f6 100%);",
    "Необычная":   "--rarity-color:#2e7d32;--rarity-glow:rgba(46,125,50,.2);--rarity-bg:#e8f5e9;--rarity-text-color:#1b5e20;--card-bg-gradient:linear-gradient(135deg,#ffffff 75%,#edf7ed 100%);",
    "Редкая":      "--rarity-color:#1565c0;--rarity-glow:rgba(21,101,192,.2);--rarity-bg:#e3f2fd;--rarity-text-color:#0d47a1;--card-bg-gradient:linear-gradient(135deg,#ffffff 75%,#e8f4fd 100%);",
    "Эпическая":   "--rarity-color:#7b1fa2;--rarity-glow:rgba(123,31,162,.25);--rarity-bg:#f3e5f5;--rarity-text-color:#4a148c;--card-bg-gradient:linear-gradient(135deg,#ffffff 70%,#f3e8fd 100%);",
    "Легендарная": "--rarity-color:#e65100;--rarity-glow:rgba(230,81,0,.3);--rarity-bg:#fff3e0;--rarity-text-color:#e65100;--card-bg-gradient:linear-gradient(135deg,#ffffff 65%,#fef3e0 100%);",
    "Уникальная":  "--rarity-color:#ff8f00;--rarity-glow:rgba(255,143,0,.3);--rarity-bg:#fff8e1;--rarity-text-color:#ff6f00;--card-bg-gradient:linear-gradient(135deg,#ffffff 65%,#fff8e1 100%);"
  };
  // v9.6: палитра доступна карточкам NPC (единый стиль предметов на всех вкладках)
  globalThis.ITEM_RARITY_VARS = RARITY_VARS;

  function renderItemCard(it) {
    var vars = RARITY_VARS[String(it.rarity || "").trim()] || RARITY_VARS["Обычная"];

    var parts = [];
    if (it.path) parts.push(/путь/i.test(it.path) ? it.path : (it.path + " путь"));
    if (it.type) parts.push(it.type);
    if (it.slot && it.slot !== "—") parts.push(it.slot);
    var sub = parts.join(" • ");

    // v7.7: из «Эффект»-колонки выделяется механика расходника
    var spl = itSplitEffect(it.note);
    var d = String(spl.desc || "").trim().replace(/[—\-\s]+$/, "");

    // v8.29: ЭФФЕКТ — золотой строкой: it.eff + эффект из описания
    var effLines = [];
    if (String(it.eff || "").trim()) effLines.push(String(it.eff).trim());
    if (String(spl.eff || "").trim() && effLines.indexOf(String(spl.eff).trim()) === -1) effLines.push(String(spl.eff).trim());

    // v7.10/v7.12: урон, под ним статы и ресурс
    var h = "";
    h += '<div class="zcard" style="' + vars + '">';
    h += '<div class="ic-rar">' + escHtml(String(it.rarity || "Обычная")) + '</div>';
    h += '<div class="zname">' + escHtml(it.name) + '</div>';
    h += '<div class="ic-level">Уровень ' + escHtml(it.level || 1) + '</div>';
    if (sub) h += '<div class="zsub">' + escHtml(sub) + '</div>';
    h += '<div class="ic-div"></div>';
    if (d) h += '<div class="ic-desc">"' + escHtml(d) + '"</div>';
    if (it.dmg) {
      h += '<div class="ic-combat">⚔️ Урон: ' + escHtml(it.dmg) + '</div>';
      if (it.stats) h += '<div class="ic-stats">📊 ' + escHtml(it.stats) + '</div>';
      if (it.res) h += '<div class="ic-stats">' + escHtml(it.res) + '</div>';
    }
    if (it.pz) h += '<div class="ic-combat">🛡️ Защита (ПЗ): ' + escHtml(it.pz) + '</div>';
    // v10.2: строки-«способности» на карточке предмета больше не показываются
    // (правка хозяина: у предмета — описание и бонусы к характеристикам);
    // эффектные строки остаются только у расходников — там это сама суть предмета
    if (String(it.type || "").indexOf("Расходник") !== -1) {
      for (var ei = 0; ei < effLines.length; ei++) h += '<div class="ic-combat">🧪 ' + escHtml(effLines[ei]) + '</div>';
    }
    var phrase = itBonusPhrase(it.bonuses);
    if (phrase) h += '<div class="ic-char">✨ Даёт ' + escHtml(phrase) + '.</div>';
    h += '<button class="ic-col npc2-dl-btn" type="button" title="В коллекцию">★</button><button class="ic-png" type="button">📷 PNG</button>';
    h += '</div>';
    return h;
  }

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    var elRar = document.getElementById("iRar");
    var elPath = document.getElementById("iPath");
    var elType = document.getElementById("iType");
    var elSlot = document.getElementById("iSlot");
    var elCount = document.getElementById("iCount");
    var elCard = document.getElementById("itemsCardSlot");
    var elStatus = document.getElementById("itemsStatus");
    var btnGo = document.getElementById("btnItemsGo");
    var btnPng = document.getElementById("btnItemsPng");

    // списки из самих сидов (как выпадающие списки панели таблицы)
    if (elSlot) {
      itUniqSlots(scLoad().items).forEach(function (s) {
        if (s === "—") return;
        var o = document.createElement("option");
        o.value = s; o.textContent = itDisplaySlot(s);
        elSlot.appendChild(o);
      });
    }

    function readForm() {
      return {
        rarity: elRar ? elRar.value : "Случайная",
        path: elPath ? elPath.value : "",
        type: elType ? elType.value : "",
        slot: elSlot ? elSlot.value : "",
        count: elCount ? elCount.value : 10
      };
    }

    var lastNames = [];

    function generate() {
      // v10.2: генерация с сидом из шапки (пусто = честный случайный ролл)
      var d = WITH_SEED(SEED_CURRENT(), function () { return rollItemsWeb(readForm()); });
      var html = d.items.map(renderItemCard).join("");
      elCard.innerHTML = html;
      lastNames = d.items.map(function (x) {
        return String(x.name).replace(/["'«»]/g, "");
      });
      var st = "Пул: " + d.poolSize + " · " + d.srcLabel;
      if (d.synthNote) st += " · ⚠ " + d.synthNote;
      elStatus.textContent = st;
      elCard.hidden = false;
      if (btnPng) btnPng.hidden = false;
      elCard.scrollIntoView({ behavior: "smooth", block: "start" });
      return d;
    }

    btnGo.addEventListener("click", generate);

    // PNG у каждой карточки (делегирование) + кнопка «Скачать PNG» для первой
    elCard.addEventListener("click", function (ev) {
      var btn = ev.target.closest(".ic-png");
      if (!btn) return;
      if (typeof window.html2canvas === "undefined") {
        elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
        return;
      }
      var cardEl = btn.closest(".zcard");
      if (!cardEl) return;
      var idx = Array.prototype.indexOf.call(elCard.querySelectorAll(".zcard"), cardEl);
      var fname = "Предмет_" + (lastNames[idx] || "") + ".png";
      btn.disabled = true;
      var old = btn.textContent;
      btn.textContent = "Готовим…";
      window.html2canvas(cardEl, {ignoreElements: function (el) { return el && el.tagName === "BUTTON"; },  backgroundColor: null, scale: 2, // v9.5: кнопка сохранения не попадает в PNG — удаляем её в клоне карточки
        onclone: function (doc) { var b5 = doc.querySelectorAll("button"); for (var i5 = 0; i5 < b5.length; i5++) { if (b5[i5].parentNode) b5[i5].parentNode.removeChild(b5[i5]); } } }).then(function (canvas) {
        var link = document.createElement("a");
        link.download = fname;
        link.href = canvas.toDataURL("image/png");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }).finally(function () {
        btn.disabled = false;
        btn.textContent = old;
      });
    });

    if (btnPng) {
      btnPng.addEventListener("click", function () {
        var first = elCard.querySelector(".ic-png");
        if (first) first.click();
      });
    }
  }

  globalThis.ITEMS_ROLL_WEB = rollItemsWeb;
  globalThis.ITEMS_RENDER_CARD = renderItemCard;
})();
