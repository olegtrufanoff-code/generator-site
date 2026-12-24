// app.js — веб-порт ядра зомби-генератора v8.62 (базовый тип, буквенный код).
// Чистая логика повторяет zombieRollOne из монолита «Система Развития»:
// вместо листов Google — аргументы {level, rarity, code}; бестиарий и карточки
// Google заменены рендером на странице.
(function () {
  "use strict";

  // ---------- ЧИСТОЕ ЯДРО ----------
  function rollWeb(opts) {
    const levelVal = Math.max(1, Math.min(100, Math.floor(Number(opts && opts.level) || 1)));
    const forcedRarity = (opts && opts.rarity) || "Случайная";
    const manualRaw = (opts && opts.code) || "";

    const subGroup = "Базовый";
    const pathLabel = "Тип зомби";
    const resourceInfinitive = "Некроэнергия";
    const resourceGenitive = "Некроэнергии";

    // --- Буквенный код (v8.59: буквы тянутся С ВОЗВРАЩЕНИЕМ) ---
    let typeCode = String(manualRaw).trim();
    let leadLetters = [];
    let supportLetter = "";
    const codeWasManual = typeCode !== "" && typeCode !== "—";

    function countOccurrences(str, charToCount) {
      let count = 0;
      for (let i = 0; i < str.length; i++) if (str[i] === charToCount) count++;
      return count;
    }

    if (!codeWasManual) {
      let length = 1;
      if (forcedRarity && forcedRarity !== "Случайная") {
        if (forcedRarity === "Обычный") length = 1;
        else if (forcedRarity === "Необычный") length = 2;
        else if (forcedRarity === "Редкий") length = 3;
        else if (forcedRarity === "Эпический") length = 5;
        else if (forcedRarity === "Легендарный") length = 8;
      } else {
        const rarityRoll = Math.random() * 100;
        if (rarityRoll < 1.0) length = 8;
        else if (rarityRoll < 5.0) length = 5;
        else if (rarityRoll < 25.0) length = 3;
        else if (rarityRoll < 50.0) length = 2;
      }
      const drawLetter = function () {
        return ZOMBIE_LETTERS_LIST[Math.floor(Math.random() * ZOMBIE_LETTERS_LIST.length)];
      };
      if (length === 1) {
        leadLetters = [drawLetter()];
        typeCode = leadLetters[0];
      } else if (length === 2) {
        leadLetters = [drawLetter()];
        supportLetter = drawLetter().toLowerCase();
        typeCode = leadLetters[0] + supportLetter;
      } else if (length === 3) {
        leadLetters = [drawLetter(), drawLetter()];
        supportLetter = drawLetter().toLowerCase();
        typeCode = leadLetters.join("") + supportLetter;
      } else if (length === 5) {
        leadLetters = [drawLetter(), drawLetter(), drawLetter(), drawLetter(), drawLetter()];
        typeCode = leadLetters.join("");
      } else if (length >= 8) {
        leadLetters = [drawLetter(), drawLetter(), drawLetter(), drawLetter(), drawLetter(), drawLetter(), drawLetter()];
        supportLetter = drawLetter().toLowerCase();
        typeCode = leadLetters.join("") + supportLetter;
      }
    } else {
      for (let char of typeCode) {
        if (char === char.toUpperCase() && char.match(/[A-Z]/i)) leadLetters.push(char);
        else if (char === char.toLowerCase() && char.match(/[a-z]/i)) supportLetter = char;
      }
    }

    const occCapital = {};
    const occLower = {};
    for (let l of ZOMBIE_LETTERS_LIST) {
      occCapital[l] = countOccurrences(typeCode, l.toUpperCase());
      occLower[l] = countOccurrences(typeCode, l.toLowerCase());
    }

    // --- Редкость по длине кода ---
    const codeLength = typeCode.length;
    let rarity = "Обычный";
    let rarityCoeff = "×1";
    let rarityMultiplier = 1.0;

    if (codeLength <= 1) { rarity = "Обычный"; rarityCoeff = "×1"; rarityMultiplier = 1.0; }
    else if (codeLength === 2) { rarity = "Необычный"; rarityCoeff = "×1,5"; rarityMultiplier = 1.5; }
    else if (codeLength === 3 || codeLength === 4) { rarity = "Редкий"; rarityCoeff = "×2,5"; rarityMultiplier = 2.5; }
    else if (codeLength >= 5 && codeLength <= 7) { rarity = "Эпический"; rarityCoeff = "×5"; rarityMultiplier = 5.0; }
    else if (codeLength >= 8) { rarity = "Легендарный"; rarityCoeff = "×7,5"; rarityMultiplier = 7.5; }

    if (forcedRarity && forcedRarity !== "Случайная") {
      rarity = forcedRarity;
      if (rarity === "Обычный") { rarityCoeff = "×1"; rarityMultiplier = 1.0; }
      else if (rarity === "Необычный") { rarityCoeff = "×1,5"; rarityMultiplier = 1.5; }
      else if (rarity === "Редкий") { rarityCoeff = "×2,5"; rarityMultiplier = 2.5; }
      else if (rarity === "Эпический") { rarityCoeff = "×5"; rarityMultiplier = 5.0; }
      else if (rarity === "Легендарный") { rarityCoeff = "×7,5"; rarityMultiplier = 7.5; }
    }

    // --- Характеристики: «сырая» база 10 у всех; множитель буквы (I ×0,2,
    //     E ×1,8) применяется ко ВСЕЙ сумме один раз в конце (v8.59/v8.61) ---
    const stats = {};
    for (let l of ZOMBIE_LETTERS_LIST) stats[l] = 10;

    const weights = {};
    let totalWeight = 0;
    for (let l of ZOMBIE_LETTERS_LIST) {
      let w;
      if (l === "I") w = occCapital[l] > 0 ? occCapital[l] * 6 : (occLower[l] > 0 ? occLower[l] * 4 : 3);
      else if (l === "E") w = occCapital[l] > 0 ? occCapital[l] * 6 : (occLower[l] > 0 ? occLower[l] * 4 : 2);
      else w = occCapital[l] > 0 ? occCapital[l] * 10 : (occLower[l] > 0 ? occLower[l] * 5 : 1);
      weights[l] = w;
      totalWeight += w;
    }

    const effectiveLvl = Math.min(levelVal, 10);
    // v8.60: множитель редкости В ПУЛЕ ОЧКОВ РОСТА
    const totalGained = (effectiveLvl - 1) * 2 * rarityMultiplier;

    const rawGains = {};
    let allocatedGains = 0;
    for (let l of ZOMBIE_LETTERS_LIST) {
      const gain = totalWeight > 0 ? totalGained * (weights[l] / totalWeight) : 0;
      rawGains[l] = Math.round(gain);
      allocatedGains += rawGains[l];
    }

    let diff = Math.round(totalGained) - allocatedGains;
    if (diff !== 0) {
      let maxL = "P", maxW = 0;
      for (let l of ZOMBIE_LETTERS_LIST) if (weights[l] > maxW) { maxW = weights[l]; maxL = l; }
      rawGains[maxL] += diff;
    }

    for (let l of ZOMBIE_LETTERS_LIST) stats[l] += rawGains[l];

    if (levelVal > 10) {
      const addedLevels = levelVal - 10;
      for (let l of ZOMBIE_LETTERS_LIST) {
        if (occCapital[l] > 0) stats[l] += addedLevels * occCapital[l];
        else if (occLower[l] > 0) stats[l] += Math.round(addedLevels * 0.5);
        else stats[l] += (l === "I" ? Math.round(addedLevels * 0.2) : Math.round(addedLevels * 0.1));
      }
    }

    // v8.56: +10 за каждую заглавную; v8.58: +5 за каждую строчную
    for (let l of ZOMBIE_LETTERS_LIST) if (occCapital[l] > 0) stats[l] += 10 * occCapital[l];
    for (let l of ZOMBIE_LETTERS_LIST) if (occLower[l] > 0) stats[l] += 5 * occLower[l];

    // v8.61: множитель бьёт ВСЁ, что входит в характеристику
    for (let l of ZOMBIE_LETTERS_LIST) stats[l] = Math.round(stats[l] * ZOMBIE_STAT_MULT[l]);

    // v9.7: Мудрость (W) и Харизма (C) — вне буквенного кода: уровнем и буквами
    // НЕ качаются, значения всегда низкие (3–5, мод. −2…−1). Мертвец глуп и
    // неприятен независимо от того, насколько сильна его рука.
    stats.W = 3 + Math.floor(Math.random() * 3);
    stats.C = 3 + Math.floor(Math.random() * 3);

    function getMod(val) { return Math.floor((val - 10) / 5); }
    const modP = getMod(stats.P), modD = getMod(stats.D), modI = getMod(stats.I);
    const modH = getMod(stats.H), modS = getMod(stats.S), modV = getMod(stats.V);
    const modE = getMod(stats.E), modN = getMod(stats.N);
    const modW = getMod(stats.W), modC = getMod(stats.C);

    const hp = stats.V + levelVal;
    const pz = 18 + modH;
    const speed = 5 + modD;
    // v8.62: инициатива = 1d10 + мод. НАИБОЛЬШЕЙ из Ловкости, Интеллекта и
    // Восприятия (гл. 4.5/8.1; сумма мод.Восприятия+мод.Интеллекта v8.61
    // откатлена — та же формула, что у NPC и животных)
    const initiative = "1d10 + " + Math.max(modD, modI, modS);

    const statNamesMap = { P: "Сила", D: "Ловкость", I: "Интеллект", H: "Стойкость", S: "Восприятие", V: "Живучесть", N: resourceInfinitive, E: "Выносливость", W: "Мудрость", C: "Харизма" };
    const leadNames = [];
    for (let l of ZOMBIE_LETTERS_LIST) if (occCapital[l] > 0) leadNames.push(statNamesMap[l]);
    const leadingStatsText = leadNames.length > 0 ? leadNames.join(" и ") : "Отсутствуют";

    // v8.61: навыки зомби — по принципу NPC
    const zombieSkills = buildZombieSkills(occCapital, levelVal, rarity);
    const zombieSkillsStr = zombieSkillsText(zombieSkills);

    const zombieName = "Зомби Тип " + typeCode;
    const displayTypeValue = typeCode;

    // --- ⭐ Комбинированные умения (v8.61: редкость сокращает откат) ---
    const uniqueAbilities = buildZombieUniqueAbility(typeCode, rarity);
    const flavor = getZombieDescription(subGroup, typeCode);

    // --- v8.58: «🧬 Плоть» — один блок в начале карточки ---
    const mutParts = [];
    for (let l of ZOMBIE_LETTERS_LIST) {
      if (occCapital[l] > 0) mutParts.push(ZOMBIE_SINGLE_ABILITY[l].mut);
    }
    uniqueAbilities.forEach(function (u) { if (u.mut) mutParts.push(u.mut); });
    const mutBlockHtml = mutParts.length > 0
      ? '<div class="mut-box" contenteditable="true"><b>🧬 Плоть:</b> ' + mutParts.join(" ") + '</div>'
      : "";
    const mutRaw = mutParts.length > 0 ? "🧬 Плоть: " + mutParts.join(" ") : "";

    // --- Способности: минимум 4, порядок хозяина ---
    const abilities = [];

    abilities.push("<strong>Стойкость нежити (Пассивная):</strong> Если зомби получает урон, уменьшающий его хиты до 0, он проходит проверку Живучести ТН 18 + полученный урон, если только это не был урон излучением, урон от критического попадания или попадание в голову. При успехе хиты зомби опускаются всего лишь до 1.");

    const statVerb = { P: "увеличена", D: "увеличена", I: "увеличен", H: "увеличена", S: "увеличено", V: "увеличена", N: "увеличена", E: "увеличена" };
    for (let l of ZOMBIE_LETTERS_LIST) {
      if (occCapital[l] > 0) {
        const pts = Math.round(10 * ZOMBIE_STAT_MULT[l]) * occCapital[l];
        abilities.push("<strong>Пассивное увеличение:</strong> " + statNamesMap[l] + " " + statVerb[l] + " на " + pts + " " + pluralRu(pts, "пункт", "пункта", "пунктов") + " меткой «" + l + "».");
      }
      if (occLower[l] > 0) {
        const pts = Math.round(5 * ZOMBIE_STAT_MULT[l]) * occLower[l];
        abilities.push("<strong>Пассивное увеличение:</strong> " + statNamesMap[l] + " " + statVerb[l] + " на " + pts + " " + pluralRu(pts, "пункт", "пункта", "пунктов") + " меткой «" + l.toLowerCase() + "».");
      }
    }

    abilities.push("<strong>Природа нежити (Пассивная):</strong> Зомби не нуждается в воздухе, еде, питье и сне.");

    for (let l of ZOMBIE_LETTERS_LIST) {
      if (occCapital[l] > 0) {
        const ab = ZOMBIE_SINGLE_ABILITY[l];
        abilities.push("<strong>" + ab.name + " (" + ab.kind + "):</strong> " + ab.effect);
      }
    }

    const infectionSS = 18 + modN;
    abilities.push("<strong>Заражение:</strong> TN " + infectionSS + " (18 " + (modN >= 0 ? "+" : "−") + " " + Math.abs(modN) + " мод. Некроэнергии).");

    // v9.7: строка «Е — очки Выносливости…» убрана — пулы вынесены в шкалы-трекеры
    const abilitiesTextHtml = abilities.map(function (a) { return "• " + a; }).join("<br><br>");
    const abilitiesTextRaw = abilities.map(function (a) { return "• " + a.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[^>]+(>|$)/g, ""); }).join("\n");
    const uniqueRaw = uniqueAbilities.length > 0
      ? uniqueAbilities.map(function (u) { return "⭐ Комбинированное умение «" + u.name + "» (стоимость: " + u.cost + " " + resourceGenitive + " • откат: " + u.cooldown + " мин): " + u.effect; }).join("\n")
      : "—";

    // --- Награда: опыт × множитель; Жемчуг: ОР = Уровень × Коэффициент (гл. 15.3) ---
    const baseXp = Math.round((50 * levelVal * (1 + (levelVal - 1) / 25)) / 10) * 10;
    const xpReward = Math.round((baseXp * rarityMultiplier) / 10) * 10;
    const hasPearl = levelVal >= 10;
    const pearlDP = calcZombiePearlDP(levelVal, rarityMultiplier);
    const pearlStr = formatDP(pearlDP);

    // v9.7: шкалы-трекеры ресурсов — отмечать траты кликом
    const stamPool = Math.max(1, modE);   // Е: пул = мод. Выносливости (минимум 1)
    const necroPool = stats.N;            // Н: пул = значение Некроэнергии

    const resultRows = [
      ["Имя:", zombieName],
      ["Тип:", pathLabel + ": " + displayTypeValue],
      ["Буквенный код:", typeCode],
      ["Редкость:", rarity + " (опыт и ОР: " + rarityCoeff + ")"],
      ["Уровень:", levelVal],
      ["Ведущие характеристики:", leadingStatsText],
      ["Хиты (Живучесть+Ур.):", hp],
      ["ПЗ (18+мод.Стойк.):", pz],
      ["Скорость (м/с):", speed],
      ["Инициатива:", initiative],
      ["Иммунитеты:", "урон ядом; состояние «отравление»"],
      ["Заражение (TN):", infectionSS + " (18 + мод. Некроэнергии)"],
      ["Мудрость:", stats.W + " (мод. " + modW + ") — не качается"],
      ["Харизма:", stats.C + " (мод. " + modC + ") — не качается"],
      ["Пул Некроэнергии (Н):", necroPool],
      ["Пул Выносливости (Е):", stamPool],
      ["Навыки:", zombieSkillsStr],
      ["Комбинированное умение:", uniqueAbilities.length > 0 ? "«" + uniqueAbilities[0].name + "»" : "—"],
      ["Некро-способности:", "— (базовый тип)"],
      ["Награда:", "~" + xpReward + " опыта (" + rarityCoeff + ")"],
      ["Жемчуг Развития (ОР):", hasPearl ? pearlStr + " ОР (" + levelVal + " × " + rarityCoeff + ")" : "— (до 10 ур.)"]
    ];

    // --- Стиль карточки по редкости ---
    let styleVars = "--rarity-color: #7e7e8e; --rarity-glow: rgba(126, 126, 142, 0.2); --rarity-bg: #e4e4e9; --rarity-text-color: #4e4e5a; --card-bg-gradient: linear-gradient(135deg, #ffffff 0%, #f4f4f6 100%);";
    if (rarity === "Необычный") styleVars = "--rarity-color: #2e7d32; --rarity-glow: rgba(46, 125, 50, 0.2); --rarity-bg: #e8f5e9; --rarity-text-color: #1b5e20; --card-bg-gradient: linear-gradient(135deg, #ffffff 75%, #edf7ed 100%);";
    else if (rarity === "Редкий") styleVars = "--rarity-color: #1565c0; --rarity-glow: rgba(21, 101, 192, 0.2); --rarity-bg: #e3f2fd; --rarity-text-color: #0d47a1; --card-bg-gradient: linear-gradient(135deg, #ffffff 75%, #e8f4fd 100%);";
    else if (rarity === "Эпический") styleVars = "--rarity-color: #7b1fa2; --rarity-glow: rgba(123, 31, 162, 0.25); --rarity-bg: #f3e5f5; --rarity-text-color: #4a148c; --card-bg-gradient: linear-gradient(135deg, #ffffff 70%, #f3e8fd 100%);";
    else if (rarity === "Легендарный") styleVars = "--rarity-color: #e65100; --rarity-glow: rgba(230, 81, 0, 0.3); --rarity-bg: #fff3e0; --rarity-text-color: #e65100; --card-bg-gradient: linear-gradient(135deg, #ffffff 65%, #fef3e0 100%);";

    let codeChips = "";
    for (let l of ZOMBIE_LETTERS_LIST) {
      if (occCapital[l] > 0) codeChips += '<span class="chip lead" title="Ведущая: ' + statNamesMap[l] + '">' + l + '</span>';
      if (occLower[l] > 0) codeChips += '<span class="chip supp" title="Поддержка: ' + statNamesMap[l] + '">' + l.toLowerCase() + '</span>';
    }

    const uniqueCardHtml = uniqueAbilities.length > 0
      ? '<div class="unique-box" contenteditable="true">' + uniqueAbilities.map(function (u) {
          return '<div class="u-title">⭐ Комбинированное умение «' + u.name + '»</div><div class="u-text">стоимость: ' + u.cost + ' ' + resourceGenitive + ' • откат: ' + u.cooldown + ' мин<br>' + u.effect + '</div>';
        }).join('<div style="height:6px"></div>') + '</div>'
      : '<div class="unique-box empty">Комбинированных умений нет — обычный зомби из одной буквы (4 базовые способности выше).</div>';

    const pearlCardStr = hasPearl
      ? " • 💠 Жемчуг Развития: " + pearlStr + " ОР (" + levelVal + " × " + rarityCoeff + ")"
      : " • без Жемчуга (до 10 ур.)";

    return {
      rarity: rarity, rarityCoeff: rarityCoeff, zombieName: zombieName,
      pathLabel: pathLabel, displayTypeValue: displayTypeValue, levelVal: levelVal,
      flavor: flavor, codeChips: codeChips, typeCode: typeCode, leadingStatsText: leadingStatsText,
      skillsText: zombieSkillsStr, skills: zombieSkills,
      stats: stats, modP: modP, modD: modD, modI: modI, modH: modH, modS: modS, modV: modV, modE: modE, modN: modN,
      modW: modW, modC: modC, stamPool: stamPool, necroPool: necroPool,
      hp: hp, pz: pz, speed: speed, initiative: initiative, infectionSS: infectionSS,
      uniqueCardHtml: uniqueCardHtml, mutBlockHtml: mutBlockHtml,
      abilitiesTextHtml: abilitiesTextHtml, abilitiesTextRaw: abilitiesTextRaw, uniqueRaw: uniqueRaw,
      xpReward: xpReward, pearlCardStr: pearlCardStr, hasPearl: hasPearl, pearlStr: pearlStr,
      styleVars: styleVars, resultRows: resultRows, mutRaw: mutRaw
    };
  }

  // ---------- РЕНДЕР КАРТОЧКИ ----------
  // v9.7: шкала-трекер ресурса — клик по клетке отмечает трату (и снимает её)
  function resTrackHtml(label, pool) {
    const max = Math.max(1, Math.floor(Number(pool) || 0));
    let cells = "";
    for (let i = 1; i <= max; i++) cells += '<span class="rt-cell" data-rt="1">' + i + '</span>';
    return '<div class="res-track"><span class="rt-lbl">' + label + ':</span>' + cells + '</div>';
  }

  function renderCard(d) {
    const STAT_ORDER = [
      ["P", "Сила"], ["D", "Ловкость"], ["I", "Интеллект"], ["H", "Стойкость"],
      ["S", "Восприятие"], ["V", "Живучесть"], ["E", "Выносливость"], ["N", "Некроэнергия"],
      ["W", "Мудрость"], ["C", "Харизма"]
    ];
    let statCells = "";
    for (const s of STAT_ORDER) {
      // v9.6: модификатор — КРУПНО, сырые очки — мелко под ним
      const mod = d.stats[s[0]] !== undefined ? Math.floor((d.stats[s[0]] - 10) / 5) : 0;
      const modTxt = (mod >= 0 ? "+" : "−") + Math.abs(mod);
      statCells += '<div class="stat"><div class="stat-name">' + s[1] + '</div><div class="stat-val">' + modTxt + '</div><div class="stat-mod">' + d.stats[s[0]] + '</div></div>';
    }

    // v9.6: строка «Таблица результатов» с карточки убрана (лишняя)

    return '' +
      '<div class="zcard" style="' + d.styleVars + '">' +
        '<div class="zhead">' +
          '<div class="zname">' + d.zombieName + '</div>' +
          '<div class="zrare">' + d.rarity + ' · опыт и ОР ' + d.rarityCoeff + '</div>' +
        '</div>' +
        '<div class="zsub">' + d.pathLabel + ': ' + d.displayTypeValue + ' · Уровень ' + d.levelVal + '</div>' +
        '<div class="chips">' + d.codeChips + '</div>' +
        '<div class="flavor">' + d.flavor + '</div>' +
        '<div class="vitals">' +
          '<div class="vital"><span class="v-label">Хиты</span><span class="v-val">' + d.hp + '</span></div>' +
          '<div class="vital"><span class="v-label">ПЗ</span><span class="v-val">' + d.pz + '</span></div>' +
          '<div class="vital"><span class="v-label">Скорость</span><span class="v-val">' + d.speed + ' м/с</span></div>' +
          '<div class="vital"><span class="v-label">Инициатива</span><span class="v-val">' + d.initiative + '</span></div>' +
        '</div>' +
        '<div class="statgrid">' + statCells + '</div>' +
        resTrackHtml('⚡ Некроэнергия (Н)', d.necroPool) +
        resTrackHtml('🔥 Выносливость (Е)', d.stamPool) +
        '<div class="immunity-line"><b>Иммунитеты:</b> урон ядом; состояние «отравление»</div>' +
        d.mutBlockHtml +
        d.uniqueCardHtml +
        '<div class="section-title">☠ Способности</div>' +
        '<div class="abilities" contenteditable="true">' + d.abilitiesTextHtml + '</div>' +
        '<div class="skills-line" contenteditable="true"><b>Навыки:</b> ' + d.skillsText + '</div>' +
        '<div class="reward-line"><b>Награда:</b> ~' + d.xpReward + ' опыта (' + d.rarityCoeff + ')' + d.pearlCardStr + '</div>' +
      '</div>';
  }

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    const elLevel = document.getElementById("lvl");
    const elCode = document.getElementById("code");
    const elRarity = document.getElementById("rar");
    const elCard = document.getElementById("cardSlot");
    const elStatus = document.getElementById("status");
    const btnGo = document.getElementById("btnGo");
    const btnReroll = document.getElementById("btnReroll");
    const btnPng = document.getElementById("btnPng");

    function readForm() {
      return {
        level: elLevel.value,
        rarity: elRarity.value,
        code: elCode.value
      };
    }

    function generate() {
      const d = rollWeb(readForm());
      elCard.innerHTML = renderCard(d);
      elCard.dataset.zname = d.zombieName.replace(/["'«»]/g, "");
      elStatus.textContent = "";
      elCard.hidden = false;
      btnPng.hidden = false;
      elCard.scrollIntoView({ behavior: "smooth", block: "start" });
      return d;
    }

    btnGo.addEventListener("click", generate);
    btnReroll.addEventListener("click", function () { elCode.value = ""; generate(); });
    elCode.addEventListener("keydown", function (e) { if (e.key === "Enter") generate(); });

    btnPng.addEventListener("click", function () {
      if (typeof window.html2canvas === "undefined") {
        elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
        return;
      }
      const cardEl = elCard.querySelector(".zcard");
      if (!cardEl) return;
      btnPng.disabled = true;
      const old = btnPng.textContent;
      btnPng.textContent = "Готовим PNG…";
      window.html2canvas(cardEl, { backgroundColor: null, scale: 2, // v9.5: кнопка сохранения не попадает в PNG — удаляем её в клоне карточки
        onclone: function (doc) { var b5 = doc.querySelectorAll("button.ic-png, button.npc2-dl-btn"); for (var i5 = 0; i5 < b5.length; i5++) { var w5 = b5[i5].closest(".npc2-btns") || b5[i5]; if (w5 && w5.parentNode) w5.parentNode.removeChild(w5); } } }).then(function (canvas) {
        const link = document.createElement("a");
        link.download = (elCard.dataset.zname || "зомби") + ".png";
        link.href = canvas.toDataURL("image/png");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }).finally(function () {
        btnPng.disabled = false;
        btnPng.textContent = old;
      });
    });
  }

  globalThis.ZOMBIE_ROLL_WEB = rollWeb;
  globalThis.ZOMBIE_RENDER_CARD = renderCard;
})();