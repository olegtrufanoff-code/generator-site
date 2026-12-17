// art.js — вкладка «✨ Артефакты»: веб-UI генератора артефактов v8.62.
// Ядро — дословные вырезки монолита (art-core*.js) + веб-адаптация листов
// (art-web.js). Поток генерации — дословно _generateArtifactV8 (монолит
// 14645–14760): способность → синергия → база → карточка → сундук.
(function () {
  "use strict";

  function esc(s) { return artEsc(String(s == null ? "" : s)); }

  // ---------- генерация одного артефакта (дословный поток монолита) ----------
  function generateOne(reqRarity, reqPath, reqSlot) {
    var inputs = _resolveGenerationInputs(reqRarity, reqPath, reqSlot);

    // ШАГ 1: бросаем СПОСОБНОСТЬ (при закреплённой редкости — строго этот тир)
    var ability = _pickAbilityForArtifact(inputs.path, inputs.rarity, [], inputs.rarityPinned === true);

    // ШАГ 1.5 (v8.16): СИНЕРГИЯ — «способность → предмет» ставит базу принудительно
    var forcedBase = null;
    try {
      var synPre = ability.found ? _synergyForAbility(ability.name, inputs.path) : "";
      if (synPre) forcedBase = _findBaseByName(synPre, inputs.path);
    } catch (eSynPre) { forcedBase = null; }

    // ШАГ 2: под способность подбираем базу (ядро v8.62 дословно)
    var art = _rollArtifactCore(inputs, ability, forcedBase);
    if (art.abilitySwap) ability = art.abilitySwap;
    if (!ability.found) {
      ability.effect = art.effect;
      ability.panelLine = art.effectLabel;
      ability.chestLine = art.effectLabel + ": " + art.effect;
    }
    art.ability = ability;

    // СИНЕРГИЯ на карточке/в сундуке — финальной способности (v8.16)
    try {
      var synFinal = ability.found ? _synergyForAbility(ability.name, art.path) : "";
      if (synFinal) art.synergyItem = synFinal;
      else if (art.synergyForced) art.synergyItem = forcedBase ? forcedBase.name : "";
    } catch (eSynFin) {}

    return art;
  }

  function chestLine(art) {
    return "«" + art.name + "»: " + art.path + " путь • " + art.slot +
           " • " + art.rarity +
           (art.synergyItem ? " • Синергия: " + art.synergyItem : "");
  }

  function varColorsFor(rarity) {
    var v = "--rarity-color: #d84315; --rarity-glow: rgba(216,67,21,.3); --rarity-bg: #fbe9e7; --rarity-text-color: #bf360c; --card-bg-gradient: linear-gradient(135deg,#ffffff 65%,#fbe9e7 100%);";
    if (rarity === "Обычная")          v = "--rarity-color: #7e7e8e; --rarity-glow: rgba(126,126,142,.2); --rarity-bg: #e4e4e9; --rarity-text-color: #4e4e5a; --card-bg-gradient: linear-gradient(135deg,#ffffff 0%,#f4f4f6 100%);";
    else if (rarity === "Необычная")   v = "--rarity-color: #2e7d32; --rarity-glow: rgba(46,125,50,.2); --rarity-bg: #e8f5e9; --rarity-text-color: #1b5e20; --card-bg-gradient: linear-gradient(135deg,#ffffff 75%,#edf7ed 100%);";
    else if (rarity === "Редкая")      v = "--rarity-color: #0288d1; --rarity-glow: rgba(2,136,209,.2); --rarity-bg: #e1f5fe; --rarity-text-color: #01579b; --card-bg-gradient: linear-gradient(135deg,#ffffff 75%,#e1f5fe 100%);";
    else if (rarity === "Эпическая")   v = "--rarity-color: #8e24aa; --rarity-glow: rgba(142,36,170,.25); --rarity-bg: #f3e5f5; --rarity-text-color: #4a148c; --card-bg-gradient: linear-gradient(135deg,#ffffff 70%,#f3e8fd 100%);";
    else if (rarity === "Легендарная") v = "--rarity-color: #e65100; --rarity-glow: rgba(230,81,0,.3); --rarity-bg: #fff3e0; --rarity-text-color: #e65100; --card-bg-gradient: linear-gradient(135deg,#ffffff 65%,#fff3e0 100%);";
    else if (rarity === "Уникальная")  v = "--rarity-color: #c62828; --rarity-glow: rgba(198,40,40,.35); --rarity-bg: #ffe3e0; --rarity-text-color: #8e0000; --card-bg-gradient: linear-gradient(135deg,#ffffff 60%,#ffe3e0 100%);";
    return v;
  }

  function renderCard(art) {
    var h = '<div class="zcard artcard" style="' + varColorsFor(art.rarity) + '">';
    h += '<div class="ic-rar" style="color:var(--rarity-text-color);background:var(--rarity-bg)">Артефакт • ' + esc(art.rarity) + '</div>';
    h += '<div class="zname">' + esc(art.name) + '</div>';
    h += '<div class="zsub">' + esc(art.path) + ' путь • Слот: ' + esc(art.slot) + '</div>';
    h += '<div class="ic-div"></div>';
    h += '<div class="ic-desc">«' + esc(art.description) + '»</div>';
    var ab = art.ability;
    if (ab && ab.found) {
      h += '<div class="ic-ab">💡 <b>' + esc(ab.title) + ' «' + esc(ab.name) + '»</b>' +
           (ab.rarity && ab.rarity !== "—" ? ' <span class="ic-ab-rar">(' + esc(ab.rarity) + ')</span>' : '') +
           '<br>' + esc(ab.effect) + '</div>';
      h += '<div class="ic-meta">';
      h += '<div><span>⚡ Активация</span>' + esc(ab.activation) + '</div>';
      h += '<div><span>⏳ Откат</span>' + esc(ab.cooldown) + '</div>';
      h += '<div><span>🎯 Каст</span>' + esc(ab.cast) + '</div>';
      h += '<div><span>🔄 Длительность</span>' + esc(ab.duration) + '</div>';
      h += '</div>';
    } else if (ab && ab.effect && ab.effect !== "—") {
      h += '<div class="ic-ab">💡 <b>' + esc(art.effectLabel) + ':</b> ' + esc(ab.effect) + '</div>';
    }
    if (art.damage) {
      h += '<div class="ic-combat">⚔️ Урон: ' + esc(art.damage) + '</div>';
      if (art.weaponStats) h += '<div class="ic-stats">📊 ' + esc(art.weaponStats) + '</div>';
    } else if (art.characteristics && art.characteristics !== "—") {
      h += '<div class="ic-char">✨ Свойства: ' + esc(art.characteristics) + '</div>';
    }
    if (art.synergyItem) h += '<div class="ic-stats">🔗 Синергия: ' + esc(art.synergyItem) + '</div>';
    h += '<button class="ic-png" type="button">📷 PNG</button>';
    h += '</div>';
    return h;
  }

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    var elRar = document.getElementById("aRar");
    var elPath = document.getElementById("aPath");
    var elSlot = document.getElementById("aSlot");
    var elCount = document.getElementById("aCount");
    var elCard = document.getElementById("artCardSlot");
    var elStatus = document.getElementById("artStatus");
    var elChest = document.getElementById("artChestList");
    var btnGo = document.getElementById("btnArtGo");

    // слоты — из самих баз (как список панели таблицы)
    if (elSlot) {
      try {
        var bases = ART_WEB.getArtifactBases();
        var slots = [];
        for (var i = 0; i < bases.length; i++) {
          var s = bases[i].slot;
          if (s && s !== "—" && slots.indexOf(s) === -1) slots.push(s);
        }
        slots.sort(function (a, b) { return a.localeCompare(b, "ru"); });
        for (var j = 0; j < slots.length; j++) {
          var opt = document.createElement("option");
          opt.value = slots[j]; opt.textContent = slots[j];
          elSlot.appendChild(opt);
        }
      } catch (eSlots) {}
    }

    function generate() {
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
        generateNow();
      });
    }

    function generateNow() {
      var rar = elRar.value, path = elPath.value, slot = elSlot.value;
      var count = parseInt(elCount.value, 10) || 1;
      count = Math.max(1, Math.min(10, count));
      var made = [];
      for (var i = 0; i < count; i++) {
        var art = generateOne(count === 1 ? rar : "Любая", path, slot);
        made.push(art);
        ART_CHEST.push({ name: art.name, path: art.path, slot: art.slot, rarity: art.rarity,
                         text: chestLine(art), ts: new Date().toISOString().slice(0, 16).replace("T", " ") });
      }
      var h = "";
      for (var k = 0; k < made.length; k++) h += renderCard(made[k]);
      elCard.innerHTML = h;
      elCard.hidden = false;
      // PNG у каждой карточки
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
            window.html2canvas(cardEl, { backgroundColor: null, scale: 2 }).then(function (canvas) {
              var link = document.createElement("a");
              link.download = (made[idx].name || "артефакт").replace(/["'«»]/g, "") + ".png";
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
      // сундук (последние записи сверху, как лист)
      var ch = "";
      for (var c = ART_CHEST.length - 1; c >= Math.max(0, ART_CHEST.length - 30); c--) {
        ch += '<li><b>' + esc(ART_CHEST[c].name) + '</b> — ' + esc(ART_CHEST[c].text) + '</li>';
      }
      if (elChest) elChest.innerHTML = ch;
      elStatus.textContent = "Готово: " + made.length + " артефакт" + (made.length === 1 ? "" : "ов") +
                             " • баз в пуле: " + ART_WEB.getArtifactBases().length;
      elCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    if (btnGo) btnGo.addEventListener("click", generate);
  }

  globalThis.ART_GENERATE_ONE = generateOne;
})();
