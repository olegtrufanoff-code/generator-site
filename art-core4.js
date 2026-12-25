// art-core4.js — дословные вырезки из монолита v8.62 (Код_gs_исправленный.txt):
// генератор артефактов _pickBase, _rollArtifactCore, _rollArtifact, ART_PATH_META, ART_ABILITY_RARITY_ORDER, _themeScoreText, ART_THEME_GROUPS, _synHitKeys, _themeScoreTextExt, _synFreqMap, _synAllFrequent, _synPickItem, ART_OPPOSE_THEMES, _themeConflicts (монолит 15898–16450 дословно).
// Листовое UI (SpreadsheetApp, панель, сундук) вырезано; чтение листов
// «Справочник»/«Умения»/«Технологии»/«ДНК»/«Синергия» в вебе выполняет art-web.js.

// ═══ монолит v8.62, строки 15898–16450 ═══
function _pickBase(path, slot, abilityText, detected, abilityName) {
  var all = _getArtifactBases();              // v8.8: встроенные + строки «Справочника»
  var cands = [];
  for (var i = 0; i < all.length; i++) {
    if (all[i].path === path) cands.push(all[i]);
  }
  if (!cands.length) cands = all.slice();

  var relaxed = false;
  if (slot) {
    var withSlot = [];
    for (var j = 0; j < cands.length; j++) {
      if (cands[j].slot === slot) withSlot.push(cands[j]);
    }
    if (withSlot.length) cands = withSlot;
    else relaxed = true;                          // у пути нет такого слота — игнорируем выбор
  }
  // v8.18: «НЕПОДХОДЯЩЕЕ СОЧЕТАНИЕ» — в слоте «Руки (Оружие)» база обязана
  // распознаваться как ОРУЖИЕ по названию (профиль ART_WEAPON_CANON).
  // Мутации/симбиозы без оружия в названии («Доминантные Котги мутанта»…)
  // больше не получают слот-оружие и строку урона; нет оружия по названию —
  // работаем как раньше.
  if (_isWeaponSlot(slot)) {
    var wpnOnly = [];
    for (var wi = 0; wi < cands.length; wi++) {
      if (_weaponProfile(cands[wi].name)) wpnOnly.push(cands[wi]);
    }
    if (wpnOnly.length) cands = wpnOnly;
  }

  var text = String(abilityText || "").trim();
  var nameLow = String(abilityName || "").trim().toLowerCase();
  if (text) {
    var regId = detected && detected.id ? detected.id : "";
    var regStrong = !!(detected && detected.score >= 2);
    var recent = _recentArtifactNames();          // v8.13: анти-повтор последних генераций (v8.16: 20)
    var scored = [], bestScore = -1e9;
    for (var k = 0; k < cands.length; k++) {
      var c = cands[k];
      var tCnt = _themeScoreText(text, c.theme || []);
      var nCnt = nameLow ? _themeScoreText(nameLow, c.theme || []) : 0;
      var sc = 2 * tCnt;
      if (nCnt) sc += 3 * nCnt;
      if (regId && c.region && c.region === regId) sc += 3 + (detected.score || 0);
      else if (regId && c.region && regStrong) sc -= 4;   // v8.16: чужая зона при сильном матче — штраф (было −1)
      if (c.fromSheet) sc += 2;                   // v8.13: строки «Справочника» приоритетнее встроенных
      if (recent[String(c.name).trim().toLowerCase()]) sc -= 3; // v8.13: недавно выпадавшее — вниз
      // v8.16: ПРОТИВОСТОЯЩИЕ ТЕМЫ — «предмет и способность про другое».
      // Огненная способность не должна получать ледяной предмет и наоборот:
      // если в тексте звучит тема-оппонент базы, а своих тем базы в тексте
      // нет — штраф −2 (пары: огонь↔холод, свет↔тьма, яд↔исцеление).
      if (sc > 0 && _themeConflicts(text, c.theme || [])) sc -= 2;
      scored.push({ c: c, sc: sc, n: nCnt });
      if (sc > bestScore) bestScore = sc;
    }
    // ── v8.12: ОКНО РАЗНООБРАЗИЯ (v8.16 расширено) ──
    // Победителями считаются ВСЕ базы в очке max−1 (при максимуме ≥ 2) или
    // max−2 (при максимуме ≥ 4) — длинные списки тем («молот») больше не
    // отрываются на 2+ очка от альтернатив и не забирают все броски.
    var thr = bestScore >= 4 ? bestScore - 2 : (bestScore >= 2 ? bestScore - 1 : bestScore);
    var winners = [], bestNameMax = 0;
    for (var m = 0; m < scored.length; m++) {
      if (scored[m].sc >= thr && scored[m].sc > 0) {
        winners.push(scored[m]);
        if (scored[m].n > bestNameMax) bestNameMax = scored[m].n;
      }
    }
    // ── v8.16: ЖЁСТКИЙ ЯКОРЬ ЗОНЫ ──
    // Зона способности выражена уверенно (score ≥ 2) и среди связных
    // кандидатов есть базы ТОЙ ЖЕ зоны — выбираем только из них («Щитовой
    // купол» не надевается как оружие, а «огненный вихрь» не становится
    // маской для сна). Если связных баз нужной зоны нет — работаем как раньше.
    if (regStrong && regId && winners.length) {
      var regionWinners = [];
      for (var rw = 0; rw < winners.length; rw++) {
        if (winners[rw].c.region === regId) regionWinners.push(winners[rw]);
      }
      if (regionWinners.length) winners = regionWinners;
    }
    // ── v8.17: АНТИ-ПОВТОР СРЕДИ ПОБЕДИТЕЛЕЙ ──
    // Штраф −3 в очках не всегда спасал от «опять Костяного молота»: при
    // большом отрыве по темам штраф не выводил базу из окна победителей.
    // Шаг 1: среди победителей предпочитаем те, что НЕ выпадали в последних
    // 20 генерациях; к недавним обращаемся только если свежих нет.
    // Шаг 2 («второй шанс»): если выбранный победитель недавний, а среди
    // связных кандидатов (sc > 0) вне окна есть свежие — берём одного из
    // трёх лучших свежих. Так гегемон по темам не выдаётся дважды подряд,
    // а чистый рандом не появляется (свежий кандидат всё равно тематический).
    if (winners.length) {
      var freshW = [], repW = [];
      for (var wf = 0; wf < winners.length; wf++) {
        var nmW = String(winners[wf].c.name).trim().toLowerCase();
        if (recent[nmW]) repW.push(winners[wf]); else freshW.push(winners[wf]);
      }
      var poolW = freshW.length ? freshW : winners;   // само-баланс: выпавший становится «недавним» на след. раз
      var win2 = poolW[Math.floor(Math.random() * poolW.length)];
      if (recent[String(win2.c.name).trim().toLowerCase()]) {
        var freshAny = [];
        for (var fa = 0; fa < scored.length; fa++) {
          if (scored[fa].sc > 0 && !recent[String(scored[fa].c.name).trim().toLowerCase()]) freshAny.push(scored[fa]);
        }
        if (freshAny.length) {
          freshAny.sort(function (a, b) { return b.sc - a.sc; });
          var topN = freshAny.slice(0, Math.min(3, freshAny.length));
          win2 = topN[Math.floor(Math.random() * topN.length)];
        }
      }
      return {
        base: win2.c,
        relaxed: relaxed,
        weakMatch: nameLow ? (bestNameMax === 0) : false,
        best: bestScore,                         // v8.13: лучший связный балл — для инверсии при 0
        cands: cands
      };
    }
    // ── v8.13: связных кандидатов нет (все очки ≤ 0) — если у способности
    // распознана зона тела, берём базу той же зоны (семантический якорь
    // вместо чистого рандома: «предмет и способность про одно и то же»)
    if (regId) {
      var byRegion = [];
      for (var r2 = 0; r2 < cands.length; r2++) {
        if (cands[r2].region === regId) byRegion.push(cands[r2]);
      }
      if (byRegion.length) return { base: byRegion[Math.floor(Math.random() * byRegion.length)], relaxed: relaxed, weakMatch: true, best: 0, cands: cands };
    }
    return { base: cands[Math.floor(Math.random() * cands.length)], relaxed: relaxed, weakMatch: nameLow ? true : false, best: 0, cands: cands };
  }
  return { base: cands[Math.floor(Math.random() * cands.length)], relaxed: relaxed,
           weakMatch: false, best: -1, cands: cands };
}

function _rollArtifactCore(inputs, ability, forcedBase) {
  var rarity = inputs.rarity;
  // Защитный разбор пути/слота (идемпотентно; реальный поток передаёт уже разобранные _resolveGenerationInputs)
  var ps = _resolvePathAndSlot(inputs.path, inputs.slot);
  var path = ps.path;
  var slotWish = ps.slot;
  var rIdx = ART_RARITIES.indexOf(rarity);

  // ── v8.10: РЕДКОСТЬ ПАРЫ — редкость артефакта = редкость способности ──
  //     Способность первична (v8.3): её редкость задаёт редкость артефакта,
  //     а от неё считаются тир префикса, статы и бонус урона оружия.
  //     «Уникальная» остаётся «Уникальной» (свой тир с v8.11);
  //     мусор/«—» → синхронизации нет.
  //     v8.12: при ЗАКРЕПЛЁННОЙ редкости сдвиг невозможен — строгий подбор
  //     + пермаркировка уже дают способность этого тира (см. выше).
  var pinned = inputs.rarityPinned === true;
  if (ability && ability.found && !pinned) {
    var canR0 = _canonicalAbilityRarity(ability.rarity);
    if (canR0 && canR0 !== rarity) { rarity = canR0; rIdx = ART_RARITIES.indexOf(rarity); }
  }

  // Текст способности для тематического подбора базы (имя + пояснение + эффект + активация)
  var abilityName = "", abilityText = "";
  if (ability && ability.found) {
    abilityName = String(ability.name || "").trim();
    abilityText = String(ability.name || "") + " " + String(ability.explanation || "") + " " +
                  String(ability.effect || "") + " " + String(ability.activation || "");
  }

  // ── ЗОНА ТЕЛА: определяем по тексту способности, база обязана совпасть слотом ──
  var detected = _detectRegion(abilityText, abilityName);

  var picked = _pickBase(path, slotWish, abilityText, detected, abilityName);
  var base = picked.base;

  // ── v8.16: СИНЕРГИЯ — форсированная база из листа «Синергия» ──
  //     Если у способности есть запись «способность → предмет» и предмет —
  //     известная база, ставим ЕЁ (выбор хозяина в листе важнее ролла).
  //     Инверсия при этом выключается — иначе пару могло бы «перевести».
  if (forcedBase && forcedBase.name) {
    // v8.19: выбор СЛОТА хозяином ВАЖНЕЕ синергии — форс применяем только если
    // предмет синергии лежит В ВЫБРАННОМ слоте (слот не выбран — как раньше).
    // Раньше форсированная база обходила фильтр слота — настройка E3 «не работала».
    if (!slotWish || String(forcedBase.slot || "") === slotWish) {
      base = forcedBase;
      picked.weakMatch = false;
      picked.best = Math.max(picked.best, 1);
    }
  }

  // ── v8.9: СЛАБЫЙ МАТЧ — переворачиваем подбор ──
  //     Ни один ключ базы не прозвучал в НАЗВАНИИ способности: совпадение
  //     случайно («Острый клюв» ↔ «Костяной клинок» из-за слова «клинком»
  //     в описании). Тогда база становится первичной: перебираем базы пути
  //     и ищем способность с самой крепкой смысловой связкой. Не нашли
  //     тематическую пару (лист пуст / тем нет) — остаётся как было.
  //     v8.12: при закреплённой редкости пара ищется только в этом тире;
  //     редкость пары в любом случае равна выбранной пользователем.
  var abilitySwap = null;
  // v8.13: инверсия не только при «в названии нет ключей базы», но и при
  // ПОЛНОМ отсутствии связности (лучший балл 0 — способность про другое).
  // v8.16: при форсированной базе синергии инверсия НЕ срабатывает —
  // способность уже согласована с предметом листом «Синергия».
  if (!forcedBase && ability && ability.found && (picked.weakMatch || picked.best === 0)) {
    var pair = _pickThematicPair(path, rarity, picked.cands, pinned);
    if (pair) {
      base = pair.base;
      ability = pair.ability;
      abilitySwap = pair.ability;
      // v8.10: редкость следует за способностью из пары
      // v8.12: кроме закреплённой редкости — пара уже ровно этого тира
      if (!pinned) {
        var canR1 = _canonicalAbilityRarity(ability.rarity);
        if (canR1 && canR1 !== rarity) { rarity = canR1; rIdx = ART_RARITIES.indexOf(rarity); }
      }
      abilityName = String(ability.name || "").trim();
      abilityText = abilityName + " " + String(ability.explanation || "") + " " +
                    String(ability.effect || "") + " " + String(ability.activation || "");
      detected = _detectRegion(abilityText, abilityName);
    }
  }

  var slot = base.slot || "—";

  // ── v9.7: ДОМЕННОЕ ВЕТО — «серьга даёт удар крылом» не собирается ──
  //     Если база конфликтует с доменом способности (украшение + физический
  //     удар и т.п.), способность перебирается под базу (темы + вето,
  //     редкость соблюдается). Форсированная синергией база не проверяется —
  //     выбор хозяина листа нерушим. Пара инверсии уже проветирована
  //     (_bestThematicPairFromRows), здесь страхуем случайный первичный ролл.
  if (!forcedBase && ability && ability.found && _domainConflict(base, _abilityConflictText(ability))) {
    var fixAb7 = _pickAbilityForArtifact(path, rarity, base.theme || [], pinned, base);
    if (fixAb7 && fixAb7.found && !_domainConflict(base, _abilityConflictText(fixAb7))) {
      ability = fixAb7;
      abilitySwap = fixAb7;
      abilityName = String(fixAb7.name || "").trim();
      abilityText = abilityName + " " + String(fixAb7.explanation || "") + " " +
                    String(fixAb7.effect || "") + " " + String(fixAb7.activation || "");
      detected = _detectRegion(abilityText, abilityName);
    }
  }

  // ── v9.5: РЕДКОСТЬ ОРУЖИЯ-АРТЕФАКТА — НЕ НИЖЕ minRar ПРОФИЛЯ (перенос
  //     v7.16 из генератора предметов по просьбе хозяина «редкость обычная,
  //     а винтовка сильная» — теперь и на вкладке «Артефакты»). Канон оружия
  //     хозяина (гл. 9.2): пистолет/винтовка — Обычный ранг; штурмовое/
  //     снайперское/пулемётное/лазерное/плазменное — НЕобычный и выше
  //     (25 профилей IT_WEAPON_CANON с minRar). Артефактная база
  //     «Лазерная винтовка» ловилась общим профилем «винтовк» без порога —
  //     и Обычная лазерная винтовка била 1к10. Порог берётся как max из
  //     порогов артефактного профиля и профиля предметов; редкость
  //     ПОДНИМАЕТСЯ до тира профиля — даже закреплённая (в предметах v7.16
  //     так же: «сила предмета соответствует её тиру»). Способность
  //     перебирается под новый тир (строгий режим, темы базы) — редкость
  //     пары остаётся синхронной (v8.10).
  if (_isWeaponSlot(slot)) {
    var profA5 = _weaponProfile(base.name);
    var profB5 = (typeof itWeaponProfile === "function") ? itWeaponProfile(base.name) : null;
    var minR5 = Math.max((profA5 && profA5.minRar) || 0, (profB5 && profB5.minRar) || 0);
    if (minR5 > 0 && rIdx < minR5) {
      rarity = ART_RARITIES[Math.min(minR5, ART_RARITIES.length - 1)];
      rIdx = ART_RARITIES.indexOf(rarity);
      var reAb5 = _pickAbilityForArtifact(path, rarity, base.theme || [], true, base);
      if (reAb5 && reAb5.found) {
        ability = reAb5;
        abilitySwap = reAb5;
        abilityName = String(reAb5.name || "").trim();
        abilityText = abilityName + " " + String(reAb5.explanation || "") + " " +
                      String(reAb5.effect || "") + " " + String(reAb5.activation || "");
        detected = _detectRegion(abilityText, abilityName);
      }
    }
  }

  // ── Тир по редкости ──
  var tier = 1;
  if (rarity === "Необычная")  tier = Math.random() < 0.5 ? 1 : 2;
  else if (rarity === "Редкая") tier = 2;
  else if (rarity === "Эпическая") tier = Math.random() < 0.5 ? 2 : 3;
  else if (rarity === "Легендарная") tier = 3;
  else if (rarity === "Уникальная") tier = 3;   // v8.11: префиксы легендарного тира

  // ── Префикс (форма по роду базы) ──
  var genderKey = { "м": "m", "ж": "f", "с": "n", "мн": "p" }[base.gender] || "m";
  var prefix = "";
  var pathPrefs = ARTIFACT_PREFIXES[path] || {};
  var pPool = pathPrefs[tier] || [];
  if (!pPool.length) {
    var allTiers = [];
    for (var t = 1; t <= 3; t++) if (pathPrefs[t]) allTiers = allTiers.concat(pathPrefs[t]);
    pPool = allTiers;
  }
  if (pPool.length) {
    // Не даём префиксу дублировать первое слово базы («Тактический Тактический визор»)
    var firstWord = String(base.name).split(" ")[0].toLowerCase();
    var noDup = pPool.filter(function (pf) { return String(pf[genderKey] || pf.m || "").toLowerCase() !== firstWord; });
    var pickPool = noDup.length ? noDup : pPool;
    var p = pickPool[Math.floor(Math.random() * pickPool.length)];
    prefix = p[genderKey] || p.m || "";
  }

  var name = (prefix ? prefix + " " : "") + base.name;

  // ── ХАРАКТЕРИСТИКИ или УРОН (v8.6) ──
  //     Слот «Руки (Оружие)» характеристик НЕ получает: вместо них
  //     считается урон как в генераторе предметов («1к10+3 • двуручное»).
  //     Остальные слоты работают по-старому — статы по редкости.
  var characteristics = "";
  var damage = "";
  if (_isWeaponSlot(slot)) {
    damage = _weaponDamageString(base, rIdx);
  } else {
    var statVal = 0;
    if (rarity === "Обычная")          statVal = 1 + Math.floor(Math.random() * 10);   // 1–10
    else if (rarity === "Необычная")   statVal = 11 + Math.floor(Math.random() * 5);   // 11–15
    else if (rarity === "Редкая")      statVal = 16 + Math.floor(Math.random() * 10);  // 16–25
    else if (rarity === "Эпическая")   statVal = 26 + Math.floor(Math.random() * 25);  // 26–50
    else if (rarity === "Уникальная")  statVal = 30 + Math.floor(Math.random() * 41);  // 30–70 (v8.11)
    else                               statVal = 51 + Math.floor(Math.random() * 25);  // 51–75

    var pool = ARTIFACT_STAT_POOL[path] || ARTIFACT_STAT_POOL["Магический"];
    var primary = (base.stat && base.stat !== "—") ? base.stat
                : pool[Math.floor(Math.random() * pool.length)];
    var second = "";
    if (rIdx >= 1) {
      var filtered = pool.filter(function (s) { return s !== primary; });
      if (filtered.length) second = filtered[Math.floor(Math.random() * filtered.length)];
    }

    var DAT = ARTIFACT_STAT_DATIVE;
    if (second) {
      var pv = Math.max(1, Math.round(statVal * 0.65));
      var sv = Math.max(1, statVal - pv);
      characteristics = _tplFill(ART_CHAR_TPL2[Math.floor(Math.random() * ART_CHAR_TPL2.length)],
        { pv: pv, sv: sv, P: (DAT[primary] || primary), S: (DAT[second] || second) });
    } else {
      characteristics = _tplFill(ART_CHAR_TPL1[Math.floor(Math.random() * ART_CHAR_TPL1.length)],
        { v: statVal, P: (DAT[primary] || primary) });
    }
  }

  // ── Описание: база + ФОРМА ПО ЗОНЕ + атмосфера + КАЧЕСТВО + ПРИВЯЗКА К СПОСОБНОСТИ ──
  //    Итого 4–5 предложений; форма выбирается по зоне СПОСОБНОСТИ,
  //    когда она совпала с зоной базы, иначе — просто по зоне БАЗЫ
  //    (описывает сам предмет, поэтому всегда корректно).
  var description = String(base.desc || "");
  var formArr = (detected && detected.id && base.region === detected.id)
    ? (ART_REGION_FORM[detected.id] || [])
    : (ART_REGION_FORM[base.region] || []);
  if (formArr.length) description += " " + formArr[Math.floor(Math.random() * formArr.length)];
  var atmosArr = ARTIFACT_ATMOS[path] || [];
  var atmos = atmosArr.length ? atmosArr[Math.floor(Math.random() * atmosArr.length)] : "";
  if (atmos) description += " " + atmos;
  var qualArr = ART_QUALITY[path] || [];
  var qual = qualArr.length ? qualArr[Math.floor(Math.random() * qualArr.length)] : "";
  if (qual) description += " " + qual;
  if (abilityName) {
    var tieArr = ART_ABILITY_TIEIN[path] || [];
    if (tieArr.length) {
      description = (description + " " +
        tieArr[Math.floor(Math.random() * tieArr.length)].replace("%s", abilityName)).trim();
    }
  }
  if (!description) description = "Артефакт неизвестного происхождения, источающий слабую энергию.";

  var effectLabel = path === "Магический" ? "Магическое умение"
                  : path === "Технологический" ? "Технология"
                  : "ДНК-способность";

  return {
    name: name,
    baseName: base.name,
    themes: base.theme || [],
    region: base.region || "",
    path: path,
    slot: slot,
    slotRelaxed: !!(slotWish && picked.relaxed),
    rarity: rarity,
    description: description,
    effectLabel: effectLabel,
    effect: base.uni || "—",
    characteristics: characteristics,
    damage: damage,
    weaponStats: damage ? _weaponStatsRarity(base, rIdx) : "",   // v8.16: статы оружия (огнестрел/фокус) — под уроном; v8.43: + фокус-свойства по редкости
    isWeapon: !!damage,
    hands: (base && base.hands === 2) ? 2 : 1,
    synergyForced: !!(forcedBase && forcedBase.name),    // v8.16: база назначена листом «Синергия»
    abilitySwap: abilitySwap          // v8.9: способность, подобранная под базу (если была инверсия)
  };
}

// Обратная совместимость со старыми вызовами/тестами
function _rollArtifact(requestedRarity) {
  var inputs = _resolveGenerationInputs(requestedRarity, "", "");
  return _rollArtifactCore(inputs, null);
}

// ══════════════════════════════════════════════════════════════════
//  5.5 ВЛОЖЕННАЯ СПОСОБНОСТЬ — чтение с листов «Умения»/«Технологии»/«ДНК»
//  Структура листов (данные с 3-й строки, как в генераторах умений):
//  A=Название, B=Редкость, C=Классы/Виды/Модели, D=Описание
//  (внутри может быть склейка «Пояснение: ... Эффект: ...»),
//  E=Активация, F=Длительность, G=Время каста, H=Откат
// ══════════════════════════════════════════════════════════════════
var ART_PATH_META = {
  "Магический":      { sheet: "Умения",     itemType: "Книга умения",   classLabel: "Классы",
                       title: "Вложенное умение",    effectLabel: "Магическое умение" },
  "Технологический": { sheet: "Технологии", itemType: "Шар технологий", classLabel: "Модели",
                       title: "Вложенная технология", effectLabel: "Технология" },
  "Генетический":    { sheet: "ДНК",        itemType: "Сыворотка ДНК",  classLabel: "Виды",
                       title: "Вложенная ДНК-способность", effectLabel: "ДНК-способность" }
};

// Приоритет редкостей способности под редкость артефакта
var ART_ABILITY_RARITY_ORDER = {
  "Обычная":     ["Обычная", "Необычная", "Редкая", "Эпическая"],
  "Необычная":   ["Необычная", "Обычная", "Редкая", "Эпическая"],
  "Редкая":      ["Редкая", "Необычная", "Эпическая", "Обычная"],
  "Эпическая":   ["Эпическая", "Редкая", "Легендарная", "Уникальная"],
  "Легендарная": ["Легендарная", "Уникальная", "Эпическая", "Редкая"],
  "Уникальная":  ["Уникальная", "Легендарная", "Эпическая", "Редкая"]   // v8.11
};

// Очки тематического соответствия: сколько стемов темы встречается в тексте.
// v8.12: вложенные стемы дают ОДНО очко («сокруш» уже покрыл «круш» в том
// же слове, «выстрел» покрыл «стрел») — раньше базы с вложенными стемами
// собирали фиктивные очки и вытесняли остальные предметы («4 из 5 — молот»).
function _themeScoreText(text, themes) {
  if (!themes || !themes.length) return 0;
  var hay = String(text || "").toLowerCase();
  if (!hay) return 0;
  var hits = [];
  for (var i = 0; i < themes.length; i++) {
    var t = String(themes[i] || "").toLowerCase();
    if (t && hay.indexOf(t) !== -1 && hits.indexOf(t) === -1) hits.push(t);
  }
  if (!hits.length) return 0;
  hits.sort(function (a, b) { return b.length - a.length; });   // длинные вперёд
  var score = 0;
  for (var j = 0; j < hits.length; j++) {
    var nested = false;
    for (var k = 0; k < j; k++) {
      if (hits[k].indexOf(hits[j]) !== -1) { nested = true; break; }
    }
    if (!nested) score++;
  }
  return score;
}

// ── v8.29: ГРУППЫ ТЕМ-СИНОНИМОВ ДЛЯ АВТОПОДБОРА СИНЕРГИЙ ──
// Способность редко повторяет стем темы базы дословно («пламенный» против
// темы «огн»). Группа связывает синонимы: если у базы есть тема из группы,
// а в тексте способности звучит ЛЮБОЙ стем той же группы — это 1 очко темы.
var ART_THEME_GROUPS = [
  ["огн", "пламен", "пламя", "жар", "пыл", "горя", "горит", "горен", "выжиг", "вспышк", "пепел", "искр", "ожог", "жгуч"],
  ["льд", "лёд", "ледян", "мороз", "стуж", "холод", "замерз", "обледен", "инея", "иней", "мерзл", "промерз", "сков"],
  ["молни", "гром", "разряд", "электр", "статик", "зарниц", "гроз", "шторм", "буря", "бурь", "ураган", "вихр", "ветер", "ветр", "воздух", "порыв", "циклон"],
  ["свет", "светл", "луч", "сиян", "блеск", "свечен", "заря", "зарев", "солнц", "слепящ", "ослепл"],
  ["тьм", "темн", "мрак", "тень", "тени", "тенью", "ночн", "чёрн", "черн", "сумер", "бездн", "пустот", "шёпот", "шепот"],
  ["яд", "ядов", "токсин", "токсич", "кислот", "отрав", "разъед", "разлаг", "гнил", "спор", "плесен", "гриб", "мицел"],
  ["кров", "кровав", "кровь", "алый", "алая", "алы"],
  ["кост", "кость", "костей", "позвонк", "хребт", "хитин", "панцир", "рогов", "рогат", "клык", "когт", "жвал", "зуб"],
  ["звер", "хищн", "дик", "стад", "охот", "лап", "пасть", "морда", "шип"],
  ["псих", "разум", "мысл", "псиони", "телепат", "сон", "сновид", "галлюц", "иллюз", "страх", "ужас", "безум", "мозг"],
  ["техн", "механ", "робот", "дрон", "кибер", "серво", "энерг", "реактор", "батаре", "конденс", "схем", "плат", "имплан", "чип"],
  ["взрыв", "детонац", "фугас", "осколоч", "шрапнел", "гранат", "бомб"],
  ["леч", "исцел", "регенер", "зажив", "оздор", "бинт", "жизн"],
  ["щит", "защит", "барьер", "блок", "отраж", "стен"],
  ["скорост", "рывок", "ускор", "бег", "ловк", "уклон", "уворот", "прыж", "скач"],
  ["невидим", "скрыт", "стелс", "маскир", "затаил", "тишин", "бесшум", "тих"],
  ["крик", "звук", "визг", "вой", "рев", "эхо", "рык", "гул", "гуд"],
  ["земл", "камен", "камн", "скал", "грунт", "песок", "песч", "пыль"],
  ["вод", "волн", "прилив", "поток", "ливен", "дожд", "туман", "влаг", "влаж", "льющ"],
  ["гиган", "исполин", "титан", "колосс", "велик", "тяжёл", "тяжел", "тяж"],
  ["страж", "охран", "хран", "дозор", "сторож"],
  ["маги", "магическ", "чар", "заклин", "заклят", "рун", "рунич", "аркан", "мана", "астрал"]
];

// Хиты темы базы в тексте способности: прямые стемы ("s:стем") + группы ("g:N")
function _synHitKeys(text, themes) {
  var hay = String(text || "").toLowerCase();
  if (!hay) return [];
  var keys = [];
  var th = themes || [];
  var i, j;
  for (i = 0; i < th.length; i++) {
    var t = String(th[i] || "").toLowerCase();
    if (t && hay.indexOf(t) !== -1) keys.push("s:" + t);
  }
  for (var g = 0; g < ART_THEME_GROUPS.length; g++) {
    var grp = ART_THEME_GROUPS[g], baseHas = false;
    for (i = 0; i < th.length && !baseHas; i++) {
      var t2 = String(th[i] || "").toLowerCase();
      if (!t2) continue;
      for (j = 0; j < grp.length; j++) if (t2.indexOf(grp[j]) !== -1) { baseHas = true; break; }
    }
    if (!baseHas) continue;
    for (j = 0; j < grp.length; j++) if (hay.indexOf(grp[j]) !== -1) { keys.push("g:" + g); break; }
  }
  return keys;
}

// Расширенный счёт темы: прямые стемы (v8.17) + группы-синонимы
function _themeScoreTextExt(text, themes) {
  var score = _themeScoreText(text, themes);
  var hay = String(text || "").toLowerCase();
  if (!hay) return 0;
  var th = themes || [];
  var i, j;
  for (var g = 0; g < ART_THEME_GROUPS.length; g++) {
    var grp = ART_THEME_GROUPS[g], baseHas = false, textHas = false;
    for (i = 0; i < th.length && !baseHas; i++) {
      var t = String(th[i] || "").toLowerCase();
      if (!t) continue;
      for (j = 0; j < grp.length; j++) if (t.indexOf(grp[j]) !== -1) { baseHas = true; break; }
    }
    if (!baseHas) continue;
    for (j = 0; j < grp.length && !textHas; j++) if (hay.indexOf(grp[j]) !== -1) textHas = true;
    if (textHas) score++;
  }
  return score;
}

// Частоты стемов/групп среди способностей пути: {"s:стем"|"g:N": сколько способностей бьёт}
function _synFreqMap(abilityRows, bases) {
  var freq = {};
  var themesList = [];
  for (var b = 0; b < bases.length; b++) themesList.push(bases[b].theme || []);
  for (var i = 0; i < abilityRows.length; i++) {
    var hay = (String(abilityRows[i][0] || "") + " " + String(abilityRows[i][3] || "")).toLowerCase();
    if (!hay.trim()) continue;
    for (var t = 0; t < themesList.length; t++) {
      var th = themesList[t];
      for (var k = 0; k < th.length; k++) {
        var st = String(th[k] || "").toLowerCase();
        if (st && hay.indexOf(st) !== -1) freq["s:" + st] = (freq["s:" + st] || 0) + 1;
      }
    }
    for (var g = 0; g < ART_THEME_GROUPS.length; g++) {
      var grp = ART_THEME_GROUPS[g];
      for (var gi = 0; gi < grp.length; gi++) {
        if (hay.indexOf(grp[gi]) !== -1) { freq["g:" + g] = (freq["g:" + g] || 0) + 1; break; }
      }
    }
  }
  return freq;
}

// Все хиты частотные (каждый бьёт в 3+ способностей пути)? Частотные стемы
// («кост» у генетиков) пары не назначают — защита от «Костяной молот всему подряд».
function _synAllFrequent(hits, freq) {
  if (!hits || !hits.length) return true;
  for (var i = 0; i < hits.length; i++) {
    if (((freq || {})[hits[i]] || 0) < 3) return false;
  }
  return true;
}

// Подбор предмета-синергии для текста способности (v8.29). Возвращает
// { name, sc, ties, hits }: name пуст, если условия не сошлись —
// уникальный лидер с 1+ очками темы, среди хитов есть хоть один РЕДКИЙ.
function _synPickItem(text, bases, freq) {
  var best = null, bestSc = 0, ties = 0, bestHits = null;
  for (var b = 0; b < bases.length; b++) {
    var sc = _themeScoreTextExt(text, bases[b].theme || []);
    if (sc > bestSc) { bestSc = sc; best = bases[b]; ties = 1; bestHits = _synHitKeys(text, bases[b].theme || []); }
    else if (best && sc === bestSc) ties++;
  }
  var name = (best && ties === 1 && bestSc >= 1 && !_synAllFrequent(bestHits, freq)) ? best.name : "";
  return { name: name, sc: bestSc, ties: ties, hits: bestHits || [] };
}

// Очки совпадения строки способности (A=имя, D=описание, E=активация) с темами
function _abilityThemeScore(row, themes) {
  return _themeScoreText(String(row[0] || "") + " " + String(row[3] || "") + " " + String(row[4] || ""), themes);
}

// ── v8.16: ПРОТИВОСТОЯЩИЕ ТЕМЫ («нелогичные выдачи») ──
// Возвращает true, если в тексте способности звучит тема-оппонент базы,
// а собственных тем-оппонентов у базы в тексте НЕТ. Пары: огонь↔холод,
// свет↔тьма, яд/кислота↔исцеление. Так «Огненный вихрь» больше не
// сочетается с «Секирой инея», а «Кислотный плевок» — с «Живым бинтом».
var ART_OPPOSE_THEMES = [
  { a: ["огн", "пламен", "пламя", "жар", "пожар", "горя", "горит", "горен", "вспышк", "пепел", "жгуч", "ожог", "выжига", "выжиг"], b: ["льд", "лёд", "ледян", "мороз", "стуж", "холод", "замерз", "обледен", "инея", "иней", "промерз"] },
  { a: ["свет", "светл", "лучезарн", "сиян", "блеск", "свечен", "заря", "зарев", "солнц"], b: ["тьм", "темн", "мрак", "тень", "тени", "тенью", "ночн", "чёрн", "черн", "сумер", "бездн"] },
  { a: ["яд", "ядов", "токсин", "кислот", "отрав", "разъед", "разлаг", "гнил"], b: ["исцел", "лечен", "регенер", "зажив", "оздор"] }
];
function _themeConflicts(text, themes) {
  var hay = String(text || "").toLowerCase();
  if (!hay || !themes || !themes.length) return false;
  for (var p = 0; p < ART_OPPOSE_THEMES.length; p++) {
    var pair = ART_OPPOSE_THEMES[p];
    var own = false, opp = false;
    for (var i = 0; i < themes.length; i++) {
      var t = String(themes[i] || "").toLowerCase();
      if (!t) continue;
      for (var ia = 0; ia < pair.a.length; ia++) if (t.indexOf(pair.a[ia]) !== -1) { own = true; break; }
      for (var ib = 0; ib < pair.b.length; ib++) if (t.indexOf(pair.b[ib]) !== -1) { opp = true; break; }
    }
    if (!own && !opp) continue;
    var textA = false, textB = false;
    for (var xa = 0; xa < pair.a.length; xa++) if (hay.indexOf(pair.a[xa]) !== -1) { textA = true; break; }
    for (var xb = 0; xb < pair.b.length; xb++) if (hay.indexOf(pair.b[xb]) !== -1) { textB = true; break; }
    // база «стороны B», а способность про сторону A (или наоборот) — конфликт
    if (opp && textA && !textB) return true;
    if (own && textB && !textA) return true;
  }
  return false;
}

// ── v8.9: чтение строк листа способностей пути (вынесено из _pickAbilityForArtifact,
//    чтобы инверсия читала лист РОВНО ОДИН раз за подбор пары) ──
