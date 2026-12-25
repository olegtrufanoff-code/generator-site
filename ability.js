// ability.js — вкладка «🔮 Умения»: генератор умений / технологий / ДНК (монолит v8.62).
// Ролл «из таблицы» — дословная адаптация tableSkillRollOne (монолит 2433–2517):
// фильтры редкость/класс, равновероятный выбор, разрез колонки описания
// «Пояснение: … Эффект: …», сдвиг колонок при длинной «Активации» (>30 символов
// без «потребляет/требует» — как в монолите). «Из текста» — parseSkillText
// (монолит 2647–2726) дословно. Карточки и пакет — по showTableCardsBatch (v8.39):
// бейдж «🔮 Книга умения»/«🦾 Технология»/«🧬 ДНК Мутация», сабзаголовок
// «Классы»/«Спецификация модели»/«Категория вида», эффект-блок, мета-сетка
// Активация/Откат/Каст/Длительность; технологии — «фиксированный» техно-стиль
// (#607d8b), умения и ДНК — цвет редкости. Сундук — UM_CHEST (память страницы).
// Веб-особенность (сознательная): редкость фильтруется по базовому тиру —
// «Редкая (Классовое, при достижении 25 уровня)» считается «Редкой» с вехой
// (система v7.14/v8.19 так и читает метку уровня); переключатель «Вехи 25/50»
// отделяет эти строки. На карточке веха подписана «доступно с N ур.».
(function () {
  "use strict";

  function abEsc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // ---------- источники (листы) — метки карточек из showTableCardsBatch (v8.39) ----------
  var AB_SOURCES = {
    "Умения":     { badge: "🔮 Книга умения", effectLabel: "⚙️ Эффект умения:",     subLabel: "Классы",              filePrefix: "Умение",     style: "var",
                    seed: function () { return globalThis.UM_ABILITY_SEED; } },
    "Технологии": { badge: "🦾 Технология",   effectLabel: "⚙️ Эффект технологии:", subLabel: "Спецификация модели", filePrefix: "Технология", style: "fixed",
                    seed: function () { return globalThis.TECH_ABILITY_SEED; } },
    "ДНК":        { badge: "🧬 ДНК Мутация",  effectLabel: "⚙️ Эффект мутации:",    subLabel: "Категория вида",      filePrefix: "ДНК",        style: "var",
                    seed: function () { return globalThis.DNA_ABILITY_SEED; } }
  };

  // строки сидов = строки листа: Название|Редкость|Классы|Описание|Активация|Длительность|Время каста|Откат
  function abSeedRows(seed, source) {
    return String(seed || "").split("\n")
      .filter(function (l) { return l.trim(); })
      .map(function (l) {
        var c = l.split("|").map(function (x) { return String(x == null ? "" : x).trim(); });
        return {
          name: c[0] || "", rarity: c[1] || "", cls: c[2] || "", desc: c[3] || "",
          act: c[4] || "", dur: c[5] || "", cast: c[6] || "", cd: c[7] || "",
          source: source
        };
      })
      .filter(function (r) { return r.name !== ""; });
  }

  var _poolCache = {};
  function abBuildPool(sources) {
    var key = (sources || []).slice().sort().join("+");
    if (_poolCache[key]) return _poolCache[key];
    var pool = [];
    (sources || []).forEach(function (src) {
      var meta = AB_SOURCES[src];
      if (!meta) return;
      var seed = meta.seed();
      if (!seed) return;
      abSeedRows(seed, src).forEach(function (r) { pool.push(r); });
    });
    _poolCache[key] = pool;
    return pool;
  }

  // ---------- фильтры редкости/вех (веб-адаптация, см. шапку) ----------
  function abBaseRarity(s) { return String(s || "").split(" (")[0].trim(); }
  function abIsMilestone(r) { return /при достижении \d{1,3} уровня/i.test(String(r && r.rarity || "")); }
  function abLockLevel(r) {
    var raw = String(r && r.rarity || "");
    try {
      // npcParseLockLevel (v7.14) возвращает { lock: N, note: "…" } — берём число
      if (typeof npcParseLockLevel === "function") {
        var parsed = npcParseLockLevel(raw);
        if (parsed && parsed.lock) return parsed.lock;
      }
    } catch (e) { /* фолбэк ниже */ }
    var m = raw.match(/при\s+достижении\s+(?:уровн[аи]?\s*)?(\d{1,3})/i);
    return m ? parseInt(m[1], 10) : null;
  }

  // ---------- ролл одного умения (дословная адаптация tableSkillRollOne) ----------
  function abRecFromRow(row) {
    var meta = AB_SOURCES[row.source] || AB_SOURCES["Умения"];
    var name = row.name, rarity = row.rarity, cls = row.cls;
    var rawDesc = row.desc;

    // разрез описания «Пояснение: … Эффект: …» — монолит 2464–2482
    var explanation = "Кликните сюда, чтобы вписать атмосферное описание...";
    var effect = "Кликните сюда, чтобы вписать игровой эффект...";
    if (rawDesc !== "") {
      var effIdx = rawDesc.indexOf("Эффект:");
      var explIdx = rawDesc.indexOf("Пояснение:");
      if (effIdx !== -1) {
        var explPart = explIdx !== -1 ? rawDesc.substring(explIdx + 10, effIdx) : rawDesc.substring(0, effIdx);
        var effPart = rawDesc.substring(effIdx + 7);
        explanation = explPart.trim().replace(/^[:\s.]+|[:\s.]+$/g, "");
        effect = effPart.trim().replace(/^[:\s.]+|[:\s.]+$/g, "");
      } else {
        // монолит: без «Эффект:» весь текст колонки D — пояснение
        // (там же отбрасывался префикс «Путь: … пояснение:» — результат не использовался)
        explanation = rawDesc.replace(/^(Путь:[^.]+\.)?\s*пояснение:\s*/i, "").trim();
      }
    }

    // сдвиг колонок: длинная «Активация» без «потребляет/требует» — это эффект (монолит 2486–2504)
    var activation = row.act || "—";
    var duration = row.dur || "—";
    var cast = row.cast || "—";
    var cooldown = row.cd || "—";
    if (activation.length > 30 &&
        activation.toLowerCase().indexOf("потребляет") === -1 &&
        activation.toLowerCase().indexOf("требует") === -1) {
      effect = activation;
      activation = duration;
      duration = cast;
      cast = cooldown;
      cooldown = "—"; // монолит: rolledSkill[8] — колонок дальше нет
    }

    return {
      name: name, rarity: rarity, cls: cls || "—",
      explanation: explanation, effect: effect,
      activation: activation, duration: duration, cast: cast, cooldown: cooldown,
      lock: abLockLevel(row), milestone: abIsMilestone(row),
      source: row.source, meta: meta
    };
  }

  // v9.6: классы листа разбиваются на ОТДЕЛЬНЫЕ имена («Авиатор, Бомбардир,
  // Артиллерист, Сапёр» → 4 варианта) — в выпадающем списке и фильтре
  // только ОДНО название в строке. Префиксы листа («Классы:/Виды:/Модели:»,
  // «для …») срезаются, мусорные ведущие двоеточия убираются.
  function abClsTokens(raw) {
    var s = String(raw || "").replace(/[«»"“”]/g, " ");
    s = s.replace(/(^|[;,./\n])\s*(?:для\s+)?(?:классы?|виды?|модели?|спецификация)\s*:\s*/gi, "$1");
    s = s.replace(/(^|[;,./\n])\s*для\s+/gi, "$1");
    return s.split(/[,;/\n]+/).map(function (t) {
      return t.replace(/^[\s:—–-]+/, "").replace(/\s+/g, " ").trim();
    }).filter(function (t) { return t.length >= 2; });
  }

  function abRollOne(pool, filterRarity, filterClass, mileMode) {
    var filtered = pool.filter(function (r) {
      if (r.name === "") return false;
      if (filterRarity !== "Случайная" && abBaseRarity(r.rarity) !== filterRarity) return false;
      if (filterClass !== "Случайный" && filterClass !== "—" &&
          abClsTokens(r.cls).map(function (t) { return t.toLowerCase(); }).indexOf(String(filterClass).toLowerCase()) === -1) return false;
      if (filterClass === "—") {
        var c = String(r.cls || "").trim();
        if (c !== "" && c !== "—") return false;
      }
      if (mileMode === "без" && abIsMilestone(r)) return false;
      if (mileMode === "вехи" && !abIsMilestone(r)) return false;
      return true;
    });
    if (filtered.length === 0) return null;
    return abRecFromRow(filtered[Math.floor(Math.random() * filtered.length)]);
  }

  // ---------- parseSkillText — Вариант А (монолит 2647–2726 дословно) ----------
  function parseSkillText(text) {
    var lines = String(text == null ? "" : text).split("\n");
    var skill = {
      title: "Умение", itemType: "Книга умения", classLabel: "Классы",
      rarity: "Обычная", description: "", effect: "",
      activation: "—", duration: "—", cast: "—", cooldown: "—", classes: "—"
    };
    var currentKey = "";
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (line === "") continue;
      if (i === 0) {
        var lower0 = line.toLowerCase();
        if (lower0.indexOf("книга умения:") !== -1) {
          skill.itemType = "Книга умения"; skill.classLabel = "Классы";
          skill.title = line.replace(/Книга умения:/gi, "").trim().replace(/[«»]/g, "");
        } else if (lower0.indexOf("шар технологий:") !== -1) {
          skill.itemType = "Шар технологий"; skill.classLabel = "Модели";
          skill.title = line.replace(/Шар технологий:/gi, "").trim().replace(/[«»]/g, "");
        } else if (lower0.indexOf("сыворотка днк:") !== -1) {
          skill.itemType = "Сыворотка ДНК"; skill.classLabel = "Виды";
          skill.title = line.replace(/Сыворотка днк:/gi, "").trim().replace(/[«»]/g, "");
        } else {
          skill.itemType = "Книга умения"; skill.classLabel = "Классы";
          skill.title = line.replace(/[«»]/g, "");
        }
        continue;
      }
      var lower = line.toLowerCase();
      if (lower.indexOf("ранг редкости:") === 0 || lower.indexOf("редкость:") === 0) {
        skill.rarity = line.replace(/Ранг редкости:|Редкость:/gi, "").trim().replace(".", "");
        currentKey = "";
      } else if (lower.indexOf("пояснение:") === 0) {
        skill.description = line.replace(/Пояснение:/gi, "").trim();
        currentKey = "description";
      } else if (lower.indexOf("эффект:") === 0) {
        skill.effect = line.replace(/Эффект:/gi, "").trim();
        currentKey = "effect";
      } else if (lower.indexOf("активация:") === 0) {
        skill.activation = line.replace(/Активация:/gi, "").trim();
        currentKey = "activation";
      } else if (lower.indexOf("длительность действия:") === 0 || lower.indexOf("длительность:") === 0) {
        skill.duration = line.replace(/Длительность действия:|Длительность:/gi, "").trim();
        currentKey = "duration";
      } else if (lower.indexOf("время каста:") === 0) {
        skill.cast = line.replace(/Время каста:/gi, "").trim();
        currentKey = "cast";
      } else if (lower.indexOf("откат:") === 0) {
        skill.cooldown = line.replace(/Откат:/gi, "").trim();
        currentKey = "cooldown";
      } else if (lower.indexOf("классы:") === 0 || lower.indexOf("модели:") === 0 || lower.indexOf("виды:") === 0) {
        skill.classes = line.replace(/Классы:|Модели:|Виды:/gi, "").trim();
        currentKey = "classes";
      } else {
        if (currentKey === "description") skill.description += "\n" + line;
        else if (currentKey === "effect") skill.effect += "\n" + line;
        else if (currentKey === "activation") skill.activation += "\n" + line;
        else if (currentKey === "duration") skill.duration += "\n" + line;
        else if (currentKey === "cast") skill.cast += "\n" + line;
        else if (currentKey === "cooldown") skill.cooldown += "\n" + line;
        else if (currentKey === "classes") skill.classes += "\n" + line;
      }
    }
    return skill;
  }

  // ---------- палитра карточек ----------
  function abVarColorsFor(rec) {
    if (rec.meta && rec.meta.style === "fixed") {
      // «фиксированный» техно-стиль карточки технологий (showTableCardsBatch, styleMode fixed)
      return "--rarity-color:#607d8b;--rarity-glow:rgba(96,125,139,.3);--rarity-bg:#eceff1;--rarity-text-color:#37474f;" +
             "--card-bg-gradient:linear-gradient(135deg,#ffffff 0%,#eceff1 100%);";
    }
    var rarity = rec.rarity.split(" (")[0].trim();
    var v = "--rarity-color: #d84315; --rarity-glow: rgba(216,67,21,.3); --rarity-bg: #fbe9e7; --rarity-text-color: #bf360c; --card-bg-gradient: linear-gradient(135deg,#ffffff 65%,#fbe9e7 100%);";
    if (rarity === "Обычная")          v = "--rarity-color: #7e7e8e; --rarity-glow: rgba(126,126,142,.2); --rarity-bg: #e4e4e9; --rarity-text-color: #4e4e5a; --card-bg-gradient: linear-gradient(135deg,#ffffff 0%,#f4f4f6 100%);";
    else if (rarity === "Необычная")   v = "--rarity-color: #2e7d32; --rarity-glow: rgba(46,125,50,.2); --rarity-bg: #e8f5e9; --rarity-text-color: #1b5e20; --card-bg-gradient: linear-gradient(135deg,#ffffff 75%,#edf7ed 100%);";
    else if (rarity === "Редкая")      v = "--rarity-color: #0288d1; --rarity-glow: rgba(2,136,209,.2); --rarity-bg: #e1f5fe; --rarity-text-color: #01579b; --card-bg-gradient: linear-gradient(135deg,#ffffff 75%,#e1f5fe 100%);";
    else if (rarity === "Эпическая")   v = "--rarity-color: #8e24aa; --rarity-glow: rgba(142,36,170,.25); --rarity-bg: #f3e5f5; --rarity-text-color: #4a148c; --card-bg-gradient: linear-gradient(135deg,#ffffff 70%,#f3e8fd 100%);";
    else if (rarity === "Легендарная") v = "--rarity-color: #e65100; --rarity-glow: rgba(230,81,0,.3); --rarity-bg: #fff3e0; --rarity-text-color: #e65100; --card-bg-gradient: linear-gradient(135deg,#ffffff 65%,#fff3e0 100%);";
    else if (rarity === "Уникальная")  v = "--rarity-color: #c62828; --rarity-glow: rgba(198,40,40,.35); --rarity-bg: #ffe3e0; --rarity-text-color: #8e0000; --card-bg-gradient: linear-gradient(135deg,#ffffff 60%,#ffe3e0 100%);";
    return v;
  }

  // ---------- CSS карточки (эффект-блок и мета — как в карточке таблицы) ----------
  var AB_CARD_CSS = [
    '.abcard .ab-block { background: rgba(0,0,0,.02); border-left: 3px solid var(--rarity-color); padding: 8px 10px; border-radius: 0 6px 6px 0; margin: 10px 0; font-size: 13.5px; }',
    '.abcard .ab-block-lbl { font-weight: bold; color: #5e5e6e; font-size: 11px; text-transform: uppercase; margin-bottom: 4px; }',
    '.abcard .ab-block-val { color: #1c1c1f; font-weight: 500; line-height: 1.4; }',
    '.abcard .ab-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; font-size: 13px; }',
    '.abcard .ab-meta > div { background: rgba(255,255,255,.4); border: 1px solid rgba(0,0,0,.05); padding: 6px; border-radius: 6px; }',
    '.abcard .ab-meta span { display: block; font-weight: bold; color: #5e5e6e; font-size: 10.5px; text-transform: uppercase; margin-bottom: 2px; }',
    '.abcard .ab-lock { color: #b58900; font-size: 11.5px; font-weight: bold; }'
  ].join("\n");

  function ensureAbStyle() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("ab-card-style")) return;
    var st = document.createElement("style");
    st.id = "ab-card-style";
    st.textContent = AB_CARD_CSS;
    document.head.appendChild(st);
  }

  // ---------- карточка умения (структура showTableCardsBatch / таблицы) ----------
  function abRenderCard(rec) {
    ensureAbStyle();
    var h = '<div class="zcard abcard" style="' + abVarColorsFor(rec) + '">';
    h += '<div class="ic-rar">' + abEsc(rec.meta.badge) + ' • ' + abEsc(rec.rarity) + '</div>';
    h += '<div class="zname">' + abEsc(rec.name) + '</div>';
    h += '<div class="zsub">' + abEsc(rec.meta.subLabel) + ': ' + abEsc(rec.cls) +
         (rec.milestone && rec.lock ? ' • <span class="ab-lock">веха: доступно с ' + rec.lock + ' ур.</span>' : '') + '</div>';
    h += '<div class="ic-div"></div>';
    var expl = (rec.explanation && rec.explanation.indexOf("Кликните сюда") !== 0) ? rec.explanation : "";
    h += '<div class="ic-desc">«' + abEsc(expl || "—") + '»</div>';
    var eff = (rec.effect && rec.effect.indexOf("Кликните сюда") !== 0) ? rec.effect : "";
    if (eff) {
      h += '<div class="ab-block"><div class="ab-block-lbl">' + abEsc(rec.meta.effectLabel) + '</div>' +
           '<div class="ab-block-val">' + abEsc(eff) + '</div></div>';
    }
    h += '<div class="ab-meta">';
    h += '<div><span>⚡ Активация</span>' + abEsc(rec.activation || "—") + '</div>';
    h += '<div><span>⏳ Откат</span>' + abEsc(rec.cooldown || "—") + '</div>';
    h += '<div><span>🎯 Каст</span>' + abEsc(rec.cast || "—") + '</div>';
    h += '<div><span>🔄 Длительность</span>' + abEsc(rec.duration || "—") + '</div>';
    h += '</div>';
    h += '<button class="ic-png" type="button">📷 PNG</button>';
    h += '</div>';
    return h;
  }

  // ---------- экспорты для Node-тестов ----------
  globalThis.ABILITY_SOURCES = AB_SOURCES;
  globalThis.ABILITY_BUILD_POOL = abBuildPool;
  globalThis.ABILITY_ROLL_ONE = abRollOne;
  globalThis.ABILITY_REC_FROM_ROW = abRecFromRow;
  globalThis.ABILITY_PARSE_TEXT = parseSkillText;
  globalThis.ABILITY_RENDER_CARD = abRenderCard;
  globalThis.ABILITY_CLS_TOKENS = abClsTokens;

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    var elSource = document.getElementById("abSource");
    var elRar = document.getElementById("abRar");
    var elCls = document.getElementById("abCls");
    var elMile = document.getElementById("abMile");
    var elCount = document.getElementById("abCount");
    var elCard = document.getElementById("abCardSlot");
    var elStatus = document.getElementById("abStatus");
    var elChest = document.getElementById("abChestList");
    var btnGo = document.getElementById("btnAbGo");
    var elText = document.getElementById("abTextIn");
    var btnText = document.getElementById("btnAbText");

    var AB_CHEST = [];

    function selectedSources() {
      var v = elSource.value;
      return v === "все" ? ["Умения", "Технологии", "ДНК"] : [v];
    }

    function fillClasses() {
      if (!elCls) return;
      var pool = abBuildPool(selectedSources());
      var seen = {}, names = [], hasDash = false;
      pool.forEach(function (r) {
        var c = String(r.cls || "").trim();
        if (!c || c === "—") { if (c === "—") hasDash = true; return; }
        var toks = abClsTokens(c);
        for (var i = 0; i < toks.length; i++) {
          var k = toks[i].toLowerCase();
          if (seen[k]) continue;
          seen[k] = 1; names.push(toks[i]);
        }
      });
      if (hasDash) names.push("—");
      names.sort(function (a, b) { return a.localeCompare(b, "ru"); });
      elCls.innerHTML = '<option value="Случайный">Случайный</option>';
      names.forEach(function (c) {
        var o = document.createElement("option");
        o.value = c; o.textContent = c;
        elCls.appendChild(o);
      });
    }

    function whenReady(cb) {
      var ready = globalThis.ABILITY_SEEDS_READY || Promise.resolve();
      ready.then(function () {
        if (globalThis.ABILITY_SEEDS_ERROR) {
          elStatus.textContent = "Ошибка распаковки листов способностей: " + globalThis.ABILITY_SEEDS_ERROR;
          return;
        }
        if (!globalThis.UM_ABILITY_SEED || !globalThis.TECH_ABILITY_SEED || !globalThis.DNA_ABILITY_SEED) {
          elStatus.textContent = "Листы способностей (ability-*.js) не загрузились — обнови страницу.";
          return;
        }
        cb();
      });
    }

    // классы — после распаковки сидов и при смене источника
    if (elSource) {
      (globalThis.ABILITY_SEEDS_READY || Promise.resolve()).then(fillClasses);
      elSource.addEventListener("change", fillClasses);
    }

    function renderChest() {
      if (!elChest) return;
      var ch = "";
      for (var c = AB_CHEST.length - 1; c >= Math.max(0, AB_CHEST.length - 30); c--) {
        ch += '<li><b>' + abEsc(AB_CHEST[c].name) + '</b> — ' + abEsc(AB_CHEST[c].line) + '</li>';
      }
      elChest.innerHTML = ch || '<li>— пока пусто —</li>';
    }

    function wirePngButtons(made) {
      var btns = elCard.querySelectorAll(".ic-png");
      for (var bi = 0; bi < btns.length; bi++) {
        (function (btn, idx) {
          btn.addEventListener("click", function () {
            if (typeof window.html2canvas === "undefined") {
              elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
              return;
            }
            var cardEl = btn.closest(".zcard");
            if (!cardEl) return;
            btn.disabled = true;
            var old = btn.textContent;
            btn.textContent = "Готовим PNG…";
            window.html2canvas(cardEl, { backgroundColor: null, scale: 2, // v9.5: кнопка сохранения не попадает в PNG — удаляем её в клоне карточки
              onclone: function (doc) { var b5 = doc.querySelectorAll("button.ic-png, button.npc2-dl-btn"); for (var i5 = 0; i5 < b5.length; i5++) { var w5 = b5[i5].closest(".npc2-btns") || b5[i5]; if (w5 && w5.parentNode) w5.parentNode.removeChild(w5); } } }).then(function (canvas) {
              var link = document.createElement("a");
              link.download = (made[idx].meta.filePrefix + "_" + String(made[idx].name).replace(/["'«»]/g, "")) + ".png";
              link.href = canvas.toDataURL("image/png");
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }).finally(function () {
              btn.disabled = false;
              btn.textContent = old;
            });
          });
        })(btns[bi], bi);
      }
    }

    function showCards(made) {
      var h = "";
      for (var k = 0; k < made.length; k++) h += abRenderCard(made[k]);
      elCard.innerHTML = h;
      elCard.hidden = false;
      wirePngButtons(made);
    }

    function pushChest(rec) {
      AB_CHEST.push({
        name: rec.name,
        line: rec.ts + " • " + rec.meta.badge + ": «" + rec.name + "» • " + rec.rarity +
              " • " + rec.meta.subLabel + ": " + rec.cls + (rec.source ? " • лист: " + rec.source : "")
      });
    }

    if (btnGo) btnGo.addEventListener("click", function () {
      whenReady(function () {
        var rar = elRar.value, cls = elCls ? elCls.value : "Случайный", mile = elMile.value;
        var count = parseInt(elCount.value, 10) || 1;
        count = Math.max(1, Math.min(10, count));
        var pool = abBuildPool(selectedSources());
        var made = [], missing = 0;
        for (var i = 0; i < count; i++) {
          var rec = abRollOne(pool, rar, cls, mile);
          if (!rec) { missing++; continue; }
          rec.ts = new Date().toISOString().slice(0, 16).replace("T", " ");
          made.push(rec);
          pushChest(rec);
        }
        if (made.length === 0) {
          elStatus.textContent = "Не найдено умений по выбранным фильтрам (редкость «" + rar +
            (cls !== "Случайный" ? "», класс «" + cls : "") + (mile === "вехи" ? "», только вехи" : "") +
            "). Ослабь фильтры — например, «Случайная» редкость или «Случайный» класс.";
          return;
        }
        showCards(made);
        renderChest();
        var poolLabel = elSource.value === "все" ? "все листы" : "лист «" + elSource.value + "»";
        elStatus.textContent = "Готово: " + made.length + " умение" + (made.length === 1 ? "" : (made.length < 5 ? "я" : "й")) +
          " • пул: " + pool.length + " строк (" + poolLabel + ")" +
          (missing > 0 ? " • строк без результата: " + missing : "");
        elCard.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    // Вариант А: умение из вставленного текста (parseSkillText дословно)
    if (btnText) btnText.addEventListener("click", function () {
      whenReady(function () {
        var raw = String(elText.value || "").trim();
        if (raw === "") {
          elStatus.textContent = "Поле текста пустое — вставь текст умения (первая строка — название).";
          return;
        }
        var skill = parseSkillText(raw);
        var rec = {
          name: skill.title || "Умение", rarity: skill.rarity || "Обычная",
          cls: skill.classes || "—", explanation: skill.description, effect: skill.effect,
          activation: skill.activation, duration: skill.duration, cast: skill.cast, cooldown: skill.cooldown,
          lock: null, milestone: false, source: "",
          meta: {
            badge: skill.itemType, effectLabel: "⚙️ Эффект:",
            subLabel: skill.classLabel, filePrefix: "Умение", style: "var"
          },
          ts: new Date().toISOString().slice(0, 16).replace("T", " ")
        };
        showCards([rec]);
        pushChest(rec);
        renderChest();
        elStatus.textContent = "Готово из текста: «" + rec.name + "» • " + rec.rarity +
          " • " + rec.meta.badge.toLowerCase();
        elCard.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }
})();
