// app.js — веб-порт ядра зомби-генератора v8.62 (базовый тип, буквенный код).
// Чистая логика повторяет zombieRollOne из монолита «Система Развития»:
// вместо листов Google — аргументы {level, rarity, code}; бестиарий и карточки
// Google заменены рендером на странице.
(function () {
  "use strict";

  // ---------- v10.1: вехи зомби 25/50/100 — именные умения-эволюции ----------
  // Как у NPC: на каждом пороге зомби получает ИНТЕРЕСНУЮ способность с
  // описанием (а не вторую метку-комбо). Ровно одна веха на порог, без
  // повторов; tier = порог (25 → 1, 50 → 2, 100 → 3), при пустом ярусе —
  // откат к неиспользованным способностям младших ярусов. Только к6/к10.
  const ZOMBIE_MILESTONE_ABILITIES = [
    { tier: 1, name: "Отросшие когти", effect: "Когти отрастают заново и не стираются: урон Драки зомби увеличивается на 2, а захваты против самого зомби срываются (СЛ Ловкости 15).", mut: "пальцы удлинились и лопнули — из трещин вышли тёмные роговые когти, оставляющие борозды на бетоне." },
    { tier: 1, name: "Мёртвая хватка", effect: "Захват зомби не разрывается уроном: жертва тратит действие, чтобы вырваться (СЛ Стойкости, равная ТН проверок зомби), иначе остаётся схваченной.", mut: "кисти вздулись и почернели; пальцы согнулись под нечеловеческим углом и больше не разгибаются." },
    { tier: 1, name: "Некротический выброс", effect: "Тратит 2 Н — Выброс (раз в 4 раунда): волна мёртвой энергии в 5 м, 1к10 некротического урона всем, кроме нежити.", mut: "рёбра проступили сквозь кожу тусклым фосфорным узором, между ними сочится серое свечение." },
    { tier: 2, name: "Плоть-панцирь", effect: "Входящий урон снижается на 3 (не меньше 1); первый раз за бой урон, который добивает зомби, оставляет ему 5 хитов. Огонь панцирь не снижает — плоть плавится.", mut: "кожа задубела в серо-бурые пластины, швы между ними тянутся гнилыми нитями и хрустят на ходу." },
    { tier: 2, name: "Второй живот", effect: "Съеденная плоть лечит зомби: действие поедания восстанавливает 2к6 хитов; трупы на поле боя он доедает, не прерывая погоню.", mut: "живот разошёлся вертикальным швом, внутри — второй, меньший желудок с собственным пульсом." },
    { tier: 2, name: "Хор гортаней", effect: "Раз в бой тратит 3 Н — Хор (2 раунда): все живые в 15 м получают Помеху к атакам и проверкам — мёртвые голоса сбивают дыхание и прицеливание.", mut: "шея расслоилась тремя гортанными складками; в такт шагам из них доносится чужой шёпот." },
    { tier: 3, name: "Аватар некрозарядки", effect: "Тело проводит мёртвую энергию: иммунитет к некротическому урону, каждая атака зомби несёт дополнительный 1к10 некротического урона.", mut: "под кожей бегают чёрные разряды; у глазниц и рта — ровное фиолетовое свечение, не гаснущее никогда." },
    { tier: 3, name: "Повелитель павших", effect: "Нежить в 10 м не атакует зомби. Раз в бой тратит 4 Н — Подъём: поднимает до 3 трупов рядом простыми зомби на 1 час.", mut: "спина распахнулась рёберным воротником; в его тени шелестят поднятые им мертвецы." },
    { tier: 3, name: "Чумное ядро", effect: "В момент смерти зомби взрывается чумным ядром: все в 5 м получают 2к10 некротического урона и заражение (TN 18); труп взорвавшегося зомби больше не поднимается.", mut: "грудная клетка заменена пульсирующим чумным ядром — сквозь рёбра видно, как оно гонит чёрную жижу." }
  ];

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

    // --- v10.5: НЕКРООЧКИ (НО) — валюта прокачки пути зомби ----------------
    // Как у живых путей (очки умений / ДНК / технологии), у зомби СВОИ очки:
    // • пул = floor(уровень/2): +1 НО на каждом чётном уровне (2, 4, 6, …);
    // • распределение АВТОМАТИЧЕСКОЕ — по кругу по заглавным буквам кода
    //   (в порядке появления), каждая буква принимает максимум 4 НО (ранг 5);
    // • ранг способности = 1 + НО в букве (макс 5): 1 НО → ранг 2 — первое
    //   усиление способности происходит УЖЕ на 2-м уровне, дальше каждый
    //   чётный уровень поднимает ранг одной из букв до пика (5-го);
    // • избыток НО (все буквы в ранге 5) сгущается в Некроэнергию:
    //   +1 к стату Н за каждую избыточную НО (идёт в пул Н ниже);
    // • усиления каждой ступени — конкретные строки ZOMBIE_LETTER_RANKS
    //   (data.js); только к6, никаких к4/к8/к12.
    const necroPointsTotal = Math.floor(levelVal / 2);
    const necroCapitals = [];
    for (let l of ZOMBIE_LETTERS_LIST) if (occCapital[l] > 0) necroCapitals.push(l);
    const necroAlloc = {};   // буква → потрачено НО
    let necroExcess = 0;     // избыток → Некроэнергия
    if (necroCapitals.length > 0) {
      let left = necroPointsTotal, idx = 0;
      while (left > 0) {
        const l = necroCapitals[idx % necroCapitals.length];
        if ((necroAlloc[l] || 0) < 4) necroAlloc[l] = (necroAlloc[l] || 0) + 1;
        else necroExcess++;
        left--; idx++;
      }
    } else {
      necroExcess = necroPointsTotal; // код без заглавных: все НО — в Некроэнергию
    }
    const necroRanks = {};
    for (let l of necroCapitals) necroRanks[l] = zombieLetterRank(necroAlloc[l] || 0);
    if (necroExcess > 0) stats.N += necroExcess; // пул Некроэнергии растёт от избытка НО

    // v10.2 (откат по правке хозяина «верни интеллект, мудрость и харизму»):
    // Мудрость (W) и Харизма (C) — вне буквенного кода: уровнем и буквами
    // НЕ качаются, значения всегда низкие (3–5, мод. −2…−1). Интеллект (I)
    // качается буквенным кодом как раньше.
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

    // --- v10.0: параметры Атаки — как у NPC: мод. ведущей боевой
    // характеристики (Сила/Ловкость — кто выше) + навык Драка;
    // урон безоружного — 1к3 + мод. Силы; пассивное восприятие = 18 + мод. Восприятия ---
    const brawlSkill = zombieSkills.find(function (s) { return s.name === "Драка"; });
    const atkStatName = modP >= modD ? "Сила" : "Ловкость";
    const atkStatMod = Math.max(modP, modD);
    const zombieAttackMod = atkStatMod + (brawlSkill ? brawlSkill.bonus : 0);
    const zombieAttackDetail = atkStatName + (brawlSkill ? " + Драка +" + brawlSkill.bonus : " (без владения Дракой)");
    const zombieDamage = (typeof applyWeaponBonus === "function" ? applyWeaponBonus("1к3", modP) : "1к3") + " (безоружный)";
    const zombiePassivePerc = 18 + modS;

    const zombieName = "Зомби Тип " + typeCode;
    const displayTypeValue = typeCode;

    // --- ⭐ Комбинированные умения (v8.61: редкость сокращает откат) ---
    const uniqueAbilities = buildZombieUniqueAbility(typeCode, rarity);
    const flavor = getZombieDescription(subGroup, typeCode);

    // --- v10.1: вехи 25/50/100 — ИНТЕРЕСНЫЕ умения-эволюции, как у NPC:
    // именная способность с описанием из пула некро-эволюций, без повторов.
    // Ровно одна веха на порог; при пустом ярусе — младший неиспользованный. ---
    const zombieMilestones = [];
    if (levelVal >= 25) {
      const takenMs = {};
      [25, 50, 100].forEach(function (T) {
        if (levelVal < T) return;
        const tier = T === 25 ? 1 : (T === 50 ? 2 : 3);
        let pool = ZOMBIE_MILESTONE_ABILITIES.filter(function (a) { return a.tier === tier && !takenMs[a.name]; });
        if (pool.length === 0) pool = ZOMBIE_MILESTONE_ABILITIES.filter(function (a) { return a.tier < tier && !takenMs[a.name]; });
        if (pool.length === 0) return;
        const a = pool[Math.floor(Math.random() * pool.length)];
        takenMs[a.name] = 1;
        zombieMilestones.push({ threshold: T, name: a.name, effect: a.effect, mut: a.mut });
      });
    }

    // --- v8.58: «🧬 Плоть» — один блок в начале карточки ---
    const mutParts = [];
    for (let l of ZOMBIE_LETTERS_LIST) {
      if (occCapital[l] > 0) mutParts.push(ZOMBIE_SINGLE_ABILITY[l].mut);
    }
    uniqueAbilities.forEach(function (u) { if (u.mut) mutParts.push(u.mut); });
    zombieMilestones.forEach(function (m) { if (m.mut) mutParts.push(m.mut); });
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
        // v10.5: усиление от Некроочек — ОДИН блок с текущим рангом буквы
        // (строка ступени уже содержит накопленные итоги: «итого +6», «Снижение урона 5» и т.п.)
        const rNow = necroRanks[l] || 1;
        if (rNow >= 2) {
          abilities.push("<strong>▲ Некроочки — " + ab.name + " (ранг " + rNow + "):</strong> " + ZOMBIE_LETTER_RANKS[l][rNow - 2]);
        }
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

    // v9.8: шкалы-трекеры ресурсов — как у NPC: пул = ПОЛНОЕ значение стата
    // (Н = Некроэнергия, Е = Выносливость); траты отмечаются кликом
    const stamPool = Math.max(1, stats.E); // Е: полный стат Выносливости (как у NPC)
    const necroPool = stats.N;             // Н: пул = значение Некроэнергии (вкл. избыток НО)

    // v10.5: сводка распределения Некроочек — строка на карточке и в resultRows
    const necroParts = [];
    for (let l of necroCapitals) {
      if ((necroAlloc[l] || 0) > 0) necroParts.push(statNamesMap[l] + " («" + l + "») — ранг " + necroRanks[l] + " (" + necroAlloc[l] + " НО)");
    }
    let necroRowStr = "ур. " + levelVal + " → " + necroPointsTotal + " НО (по 1 за чётный уровень)";
    if (necroParts.length > 0) necroRowStr += ": " + necroParts.join(" • ");
    if (necroExcess > 0) necroRowStr += " • избыток " + necroExcess + " НО → +" + necroExcess + " Некроэнергии";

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
      ["Атака:", "+" + zombieAttackMod + " (" + zombieAttackDetail + ")"],
      ["Урон:", zombieDamage],
      ["Пассивное восприятие:", zombiePassivePerc],
      ["Иммунитеты:", "урон ядом; некротический урон; состояние «отравление»"],
      ["Заражение (TN):", infectionSS + " (18 + мод. Некроэнергии)"],
      ["Мудрость:", stats.W + " (мод. " + modW + ") — не качается"],
      ["Харизма:", stats.C + " (мод. " + modC + ") — не качается"],
      ["Пул Некроэнергии (Н):", necroPool],
      ["Пул Выносливости (Е):", stamPool],
      ["Некроочки (НО):", necroRowStr],
      ["Навыки:", zombieSkillsStr],
      ["Комбинированное умение:", uniqueAbilities.length > 0 ? "«" + uniqueAbilities[0].name + "»" : "—"],
      ["Вехи:", zombieMilestones.length > 0 ? zombieMilestones.map(function (m) { return "веха " + m.threshold + " ур.: «" + m.name + "»"; }).join("; ") : "—"],
      ["Некро-способности:", "— (базовый тип)"],
      ["Награда:", "~" + xpReward + " опыта (" + rarityCoeff + ")"],
      ["Жемчуг Развития (ОР):", hasPearl ? pearlStr + " ОР (" + levelVal + " × " + rarityCoeff + ")" : "— (до 10 ур.)"]
    ];

    // --- Стиль карточки по редкости (v9.8: переменные и акцента, и редкости —
    //     единый набор листа NPC; гамма прежняя) ---
    const RAR_THEMES = {
      "Обычный":     { c: "#7e7e8e", g: "rgba(126,126,142,.2)", b: "#e4e4e9", t: "#4e4e5a", grad: "linear-gradient(135deg,#ffffff 0%,#f4f4f6 100%)" },
      "Необычный":   { c: "#2e7d32", g: "rgba(46,125,50,.2)",   b: "#e8f5e9", t: "#1b5e20", grad: "linear-gradient(135deg,#ffffff 75%,#edf7ed 100%)" },
      "Редкий":      { c: "#1565c0", g: "rgba(21,101,192,.2)",  b: "#e3f2fd", t: "#0d47a1", grad: "linear-gradient(135deg,#ffffff 75%,#e8f4fd 100%)" },
      "Эпический":   { c: "#7b1fa2", g: "rgba(123,31,162,.25)", b: "#f3e5f5", t: "#4a148c", grad: "linear-gradient(135deg,#ffffff 70%,#f3e8fd 100%)" },
      "Легендарный": { c: "#e65100", g: "rgba(230,81,0,.3)",    b: "#fff3e0", t: "#e65100", grad: "linear-gradient(135deg,#ffffff 65%,#fef3e0 100%)" }
    };
    const th = RAR_THEMES[rarity] || RAR_THEMES["Обычный"];
    const styleVars = "--accent:" + th.c + "; --accent-glow:" + th.g + "; --accent-bg:" + th.b + "; --accent-text:" + th.t +
      "; --rarity-color:" + th.c + "; --rarity-glow:" + th.g + "; --rarity-bg:" + th.b + "; --rarity-text-color:" + th.t +
      "; --card-bg-gradient:" + th.grad + ";";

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
      attackMod: zombieAttackMod, attackDetail: zombieAttackDetail, zombieDamage: zombieDamage,
      passivePerc: zombiePassivePerc, zombieMilestones: zombieMilestones,
      stats: stats, modP: modP, modD: modD, modI: modI, modH: modH, modS: modS, modV: modV, modE: modE, modN: modN,
      modW: modW, modC: modC, stamPool: stamPool, necroPool: necroPool,
      necroPointsTotal: necroPointsTotal, necroAlloc: necroAlloc, necroRanks: necroRanks, necroExcess: necroExcess, necroRowStr: necroRowStr,
      hp: hp, pz: pz, speed: speed, initiative: initiative, infectionSS: infectionSS,
      uniqueCardHtml: uniqueCardHtml, mutBlockHtml: mutBlockHtml,
      abilitiesTextHtml: abilitiesTextHtml, abilitiesTextRaw: abilitiesTextRaw, uniqueRaw: uniqueRaw,
      abilitiesHtml: abilities, // v9.8: массив способностей — каждый в своём блоке .npc2-ab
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

  // v9.9: пул ресурса — ячейка листа NPC («Пункты выносливости / некроэнергии»):
  // подпись, белый бокс с числом (contenteditable) и полоса-трекер.
  // Клик по полосе тратит 1, Alt/Shift+клик возвращает (обработчик в index.html).
  function poolCellHtml(label, pool) {
    const max = Math.max(1, Math.floor(Number(pool) || 0));
    return '<div class="pool-cell"><span class="pool-lbl">' + label + '</span>' +
      '<div class="pool-row">' +
      '<span class="pool-val" contenteditable="true" spellcheck="false" data-max="' + max + '">' + max + '</span>' +
      '<span class="pool-track"><span class="pool-fill" style="width:100%"></span></span>' +
      '</div></div>';
  }

  function renderCard(d) {
    (globalThis.NPC_ENSURE_CARD_STYLE || function () {})(); // v9.8: CSS листа NPC
    const CE = ' contenteditable="true" spellcheck="false"';
    const STAT_ORDER = [
      ["P", "Сила"], ["D", "Ловкость"], ["I", "Интеллект"], ["H", "Стойкость"],
      ["S", "Восприятие"], ["V", "Живучесть"], ["E", "Выносливость"], ["N", "Некроэнергия"],
      ["W", "Мудрость"], ["C", "Харизма"]
    ];
    let statCells = "";
    // v9.9: раскладка листа NPC — двумя строками по 5 ячеек
    const ROW1 = [["V", "Живучесть"], ["H", "Стойкость"], ["S", "Восприятие"], ["D", "Ловкость"], ["W", "Мудрость"]];
    const ROW2 = [["P", "Сила"], ["E", "Выносливость"], ["I", "Интеллект"], ["N", "Некроэнергия"], ["C", "Харизма"]];
    function statCell(s) {
      const mod = d.stats[s[0]] !== undefined ? Math.floor((d.stats[s[0]] - 10) / 5) : 0;
      const modTxt = (mod >= 0 ? "+" : "−") + Math.abs(mod);
      return '<div class="stat"><div class="stat-name">' + s[1] + '</div><div class="stat-val"' + CE + '>' + modTxt + '</div><div class="stat-mod"' + CE + '>' + d.stats[s[0]] + '</div></div>';
    }
    ROW1.forEach(function (s) { statCells += statCell(s); });
    let statCells2 = "";
    ROW2.forEach(function (s) { statCells2 += statCell(s); });
    // v9.8: карточка в ДИЗАЙНЕ ЛИСТА NPC (npc2): бейдж над именем, пилюли
    // навыков, блоки способностей, плашка награды и PNG-кнопка — как у NPC
    const skDeg = function (b) { return b >= 15 ? "Эксперт" : (b >= 10 ? "Опытный" : "Обученный"); };
    let skillPills = "";
    d.skills.forEach(function (s) {
      skillPills += '<span class="npc2-pill"' + CE + '>' + s.name + ' <b>+' + s.bonus + '</b> <span class="npc2-deg">' + skDeg(s.bonus) + '</span></span>';
    });
    let abBlocks = "";
    d.abilitiesHtml.forEach(function (a) {
      abBlocks += '<div class="npc2-ab">' + String(a).replace(/<strong>([\s\S]*?)<\/strong>/, '<span class="npc2-ab-name">$1</span>') + '</div>';
    });

    return '' +
      '<div class="zcard npccard npc2" style="' + d.styleVars + '">' +
        '<div class="npc2-badge">🧟 Базовый тип • Уровень ' + d.levelVal + '</div>' +
        '<div class="npc2-name"' + CE + '>' + d.zombieName + '</div>' +
        '<div class="npc2-sub">Редкость: ' + d.rarity + ' • опыт и ОР ' + d.rarityCoeff + ' • буквенный код: <b>' + d.typeCode + '</b></div>' +
        '<div class="chips">' + d.codeChips + '</div>' +
        '<div class="npc2-div"></div>' +
        '<div class="npc2-desc"' + CE + '>«' + d.flavor + '»</div>' +
        // v9.9: раскладка листа NPC — vitals первой строкой, статы 5+5, пулы ячейками
        '<div class="vitals">' +
          '<div class="vital"><span class="v-label">❤️ Хиты</span><span class="v-val"' + CE + '>' + d.hp + '</span></div>' +
          '<div class="vital"><span class="v-label">🛡️ ПЗ</span><span class="v-val"' + CE + '>' + d.pz + '</span></div>' +
          '<div class="vital"><span class="v-label">🚶 Скорость</span><span class="v-val"' + CE + '>' + d.speed + ' м/с</span></div>' +
          '<div class="vital"><span class="v-label">⚡ Инициатива</span><span class="v-val"' + CE + '>' + d.initiative + '</span></div>' +
          // v10.0: пассивное восприятие — ячейкой в первой строке, как на листе NPC
          '<div class="vital"><span class="v-label">👁 Пассивное восприятие</span><span class="v-val"' + CE + '>' + d.passivePerc + '</span></div>' +
        '</div>' +
        '<div class="statgrid">' + statCells + '</div>' +
        '<div class="statgrid" style="margin-bottom:0">' + statCells2 + '</div>' +
        '<div class="pool-grid">' +
          poolCellHtml('Пункты выносливости', d.stamPool) +
          poolCellHtml('Пункты некроэнергии', d.necroPool) +
        '</div>' +
        // v10.5: сводка Некроочек — автоматическая прокачка способностей от букв
        '<div class="npc2-line"' + CE + '>▲ Некроочки: ' + d.necroRowStr + '</div>' +
        '<div class="npc2-line"' + CE + '>🗡 Атака: +' + d.attackMod + ' (' + d.attackDetail + ') • Урон: ' + d.zombieDamage + '</div>' +
        '<div class="npc2-line"' + CE + '>🧪 Иммунитеты: урон ядом; некротический урон; состояние «отравление» • ☣ Заражение: TN ' + d.infectionSS + '</div>' +
        // v10.1: навыки — пилюлями сразу ПОД строкой атаки, как на листе NPC
        '<div class="npc2-skills">' + skillPills + '</div>' +
        d.mutBlockHtml +
        d.uniqueCardHtml +
        // v10.1: вехи 25/50/100 — именные умения-эволюции, как пороговые у NPC
        (d.zombieMilestones.length > 0
          ? '<div class="section-title">◈ Вехи (пороги 25/50/100)</div>' + d.zombieMilestones.map(function (m) {
              return '<div class="npc2-ab thr-ab">◈ Веха ' + m.threshold + ' ур. — <b>«' + m.name + '»</b><br><span class="eq-detail">' + m.effect + '</span></div>';
            }).join("")
          : "") +
        '<div class="section-title">☠ Способности</div>' + abBlocks +
        '<div class="npc2-xp"' + CE + '>💎 Награда: ~' + d.xpReward + ' опыта (' + d.rarityCoeff + ')' + d.pearlCardStr + '</div>' +
        '<div class="npc2-btns"><button class="ic-col npc2-dl-btn" type="button" title="В коллекцию">★</button><button class="npc2-btn npc2-dl ic-png" type="button">📷 Скачать PNG</button></div>' +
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
      // v10.2: генерация с сидом из шапки (пусто = честный случайный ролл)
      const d = WITH_SEED(SEED_CURRENT(), function () { return rollWeb(readForm()); });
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
      window.html2canvas(cardEl, {ignoreElements: function (el) { return el && el.tagName === "BUTTON"; },  backgroundColor: null, scale: 2, // v9.5: кнопка сохранения не попадает в PNG — удаляем её в клоне карточки
        onclone: function (doc) { var b5 = doc.querySelectorAll("button"); for (var i5 = 0; i5 < b5.length; i5++) { if (b5[i5].parentNode) b5[i5].parentNode.removeChild(b5[i5]); } } }).then(function (canvas) {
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