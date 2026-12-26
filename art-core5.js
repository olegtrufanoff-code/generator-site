// art-core5.js — дословные вырезки из монолита v8.62 (Код_gs_исправленный.txt):
// генератор артефактов _readAbilityRows, _abilityFromRow, _chooseAbilityFromRows, _pickThematicPair, _bestThematicPairFromRows, _pickAbilityForArtifact, _artifactCardInnerHtml, _synKey, _synergyForAbility, _findBaseByName, _synAssignPairs (монолит 16451–16778, 17265–17269, 17296–17304, 17305–17391 дословно).
// Листовое UI (SpreadsheetApp, панель, сундук) вырезано; чтение листов
// «Справочник»/«Умения»/«Технологии»/«ДНК»/«Синергия» в вебе выполняет art-web.js.

// ═══ монолит v8.62, строки 16451–16778 ═══
function _readAbilityRows(path) {
  var meta = ART_PATH_META[path] || ART_PATH_META["Магический"];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(meta.sheet);
  if (!sh || sh.getLastRow() < 3) return null;

  var numCols = Math.min(sh.getLastColumn(), 10);
  var data = sh.getRange(3, 1, sh.getLastRow() - 2, numCols).getValues();

  var rows = [];
  for (var i = 0; i < data.length; i++) {
    if (data[i][0] && String(data[i][0]).trim() !== "") rows.push(data[i]);
  }
  // v8.19: ВЕХИ 25/50/100 (классовые умения с меткой уровня) в артефакты
  // НЕ вкладываются и на лист «Синергия» не попадают — просеиваем здесь
  var flt = [];
  for (var f = 0; f < rows.length; f++) {
    var hay = String(rows[f][0] || "") + " " + String(rows[f][1] || "") + " " + String(rows[f][3] || "");
    if (/(классовое|при достижении \d{1,3} уровня|доступно с \d{1,3} уровня|открывается с \d{1,3} уровня)/i.test(hay)) continue;
    flt.push(rows[f]);
  }
  return flt.length ? flt : null;
}

// ── v8.9: сборка объекта способности из строки листа (вынесено без изменений) ──
function _abilityFromRow(row, meta) {
  var name = String(row[0]).trim();
  var rawDesc = String(row[3] || "").trim();
  var lowDesc = rawDesc.toLowerCase();

  var explanation = "", effect = "";
  var effIdx = lowDesc.indexOf("эффект:");
  var explIdx = lowDesc.indexOf("пояснение:");
  if (effIdx !== -1) {
    explanation = (explIdx !== -1 ? rawDesc.substring(explIdx + 10, effIdx) : rawDesc.substring(0, effIdx)).trim();
    effect = rawDesc.substring(effIdx + 7).trim();
  } else if (explIdx !== -1) {
    explanation = rawDesc.substring(explIdx + 10).trim();
  } else {
    explanation = rawDesc;
  }

  var activation = String(row[4] || "").trim() || "—";
  var duration   = String(row[5] || "").trim() || "—";
  var cast       = String(row[6] || "").trim() || "—";
  var cooldown   = String(row[7] || "").trim() || "—";

  // Если в колонке «Активация» на самом деле длинный текст эффекта — сдвигаем колонки
  if (activation.length > 30 &&
      activation.toLowerCase().indexOf("потребляет") === -1 &&
      activation.toLowerCase().indexOf("требует") === -1) {
    effect = effect || activation;
    activation = duration; duration = cast; cast = cooldown;
    cooldown = String(row[8] || "—").trim() || "—";
  }

  if (!effect) effect = explanation || "—";

  return {
    found: true,
    title: meta.title,
    effectLabel: meta.effectLabel,
    itemType: meta.itemType,
    name: name,
    rarity: String(row[1]).trim() || "—",
    classLabel: meta.classLabel,
    classValue: String(row[2]).trim() || "—",
    explanation: explanation,
    effect: effect,
    activation: activation,
    duration: duration,
    cast: cast,
    cooldown: cooldown,
    panelLine: "Вложено: «" + name + "» (" + (String(row[1]).trim() || "—") + ")",
    chestLine: "«" + name + "»: " + effect +
               " (Активация: " + activation + " • Откат: " + cooldown +
               " • Каст: " + cast + " • Длительность: " + duration + ")"
  };
}

// ── v9.7: ДОМЕННОЕ ВЕТО — «серьга даёт удар крылом» больше не собирается ──
// Способность размечается доменами по тексту (имя+пояснение+эффект+активация),
// база — списком ЗАПРЕЩЁННЫХ доменов (украшения не бьют крылом, сапоги не
// лечат, сумки не стреляют, оптика не отравляет). Конфликт = пересечение.
// Оружие, перчатки, броня, щит — без запретов. Форсированная синергией база
// (выбор хозяина листа «Синергия») вето не проходит — выбор хозяина нерушим.
var ART_ABILITY_DOMAIN_RES = [
  ["strike",  "удар|укус|клинк|рассеч|руб|пронз|порез|колющ|режущ|дробящ|ближн|швыр|метает|метательн|таран|сокруш|крушит|пробив|рассек|втык|распор|сечет|сечёт|нападает"],
  ["shot",    "выстрел|стреля|стрельб|плевок|плюет|плюёт|снаряд|залп|очеред|артиллер|ракет|бомб|пул[еи]"],
  ["flight",  "крыл|полет|полёт|летает|летит|парит|левита|взмах|оперени|птичь|парящ"],
  ["move",    "прыжок|рывок|скорост|перемещ|телепорт|плаван|плавает|ныря|бегает|марш|перенос"],
  ["heal",    "леч|исцеля|восстанавл|регенера|заживл|оздоров|антидот|противояд|оживля"],
  ["defense", "щит|защит|бронь|броня|барьер|сопротивл|стойкость|отражает|поглощ|уклонен|невидим|маскировк|скрытн|укрыт"],
  ["sense",   "зрение|видит|виден|слух|слышит|обоня|восприят|обнаруж|сканир|сонар|эхолок|радар|детектор|чутье|чутьё|осмотр|развед|выслеж"],
  ["mind",    "разум|психик|телепат|гипноз|страх|иллюз|чар|убежда|внушен|знани|память|мышлен|мысл|эмоци|мораль|воодушев|приказ|галлюц|кошмар|безум"],
  ["comm",    "связ|переда|переговор|сигнал|радиру|радио|трансля|перевод|язык|сообщен|маяк|координат|навига|картограф|отметк"],
  ["poison",  "яд|токсин|отрав|зараж|инфект|паразит|гнил|разложен|черв"]
];
var ART_BASE_DOMAIN_BANS_RES = [
  ["серьг|наушник|слух", "strike|shot|flight|heal"],
  ["очк|визор|монокл|линз|зрение", "strike|shot|flight|poison"],
  ["кольц|амулет|ожерель|подвеск|медальон|браслет|кулон|талисман|оберег|палец", "strike|shot|flight|poison"],
  ["корона|диадем|венец|тиара|шапк|шляп|капюшон|разум", "strike|shot"],
  ["плащ|накидк|манти|мантия|шуб|куртк", "shot|poison"],
  ["сапог|ботинк|обув|ноги", "shot|heal|comm|mind"],
  ["сумк|подсумок|ремн|кобур|чехол|кошел|рюкзак|пояс", "strike|shot|flight|heal"]
];

function _abilityDomainsOf(text) {
  var t = String(text || "").toLowerCase();
  if (!t) return [];
  var out = [];
  for (var i = 0; i < ART_ABILITY_DOMAIN_RES.length; i++) {
    if (new RegExp(ART_ABILITY_DOMAIN_RES[i][1]).test(t)) out.push(ART_ABILITY_DOMAIN_RES[i][0]);
  }
  return out;
}

function _baseDomainBans(base) {
  var key = String((base && base.slot) || "") + " " + String((base && base.name) || "") + " " + String((base && base.region) || "");
  key = key.toLowerCase();
  var bans = [];
  for (var i = 0; i < ART_BASE_DOMAIN_BANS_RES.length; i++) {
    if (new RegExp(ART_BASE_DOMAIN_BANS_RES[i][0]).test(key)) {
      bans = bans.concat(ART_BASE_DOMAIN_BANS_RES[i][1].split("|"));
    }
  }
  return bans;
}

// Конфликт базы со способностью: общий текст → домены; пересечение с запретами базы
function _domainConflict(base, text) {
  var bans = _baseDomainBans(base);
  if (!bans.length) return false;
  var doms = _abilityDomainsOf(text);
  for (var i = 0; i < doms.length; i++) {
    if (bans.indexOf(doms[i]) !== -1) return true;
  }
  return false;
}

function _abilityConflictText(ab) {
  return String(ab && ab.name || "") + " " + String(ab && ab.explanation || "") + " " +
         String(ab && ab.effect || "") + " " + String(ab && ab.activation || "");
}

// ── v8.9: лучшая ТЕМАТИЧЕСКАЯ способность под стемы (только проходы 1–2:
//    тема в приоритетной редкости → тема в любой). Возвращает { row, score }
//    или null, если тематических способностей нет вообще. ──
function _chooseAbilityFromRows(rows, artifactRarity, themes) {
  if (!rows || !rows.length || !themes || !themes.length) return null;
  var order = ART_ABILITY_RARITY_ORDER[artifactRarity] || [];

  // Тематические очки каждой строки (по названию, описанию и активации)
  var scored = [];
  for (var s = 0; s < rows.length; s++) {
    var sc = _abilityThemeScore(rows[s], themes);
    if (sc > 0) scored.push({ row: rows[s], score: sc });
  }
  if (!scored.length) return null;

  // 1) Лучшая тема внутри приоритетной редкости
  var best = [], bestScore = 0;
  for (var j = 0; j < order.length && best.length === 0; j++) {
    for (var a1 = 0; a1 < scored.length; a1++) {
      if (String(scored[a1].row[1]).trim() !== order[j]) continue;
      if (scored[a1].score > bestScore) { bestScore = scored[a1].score; best = [scored[a1].row]; }
      else if (scored[a1].score === bestScore) best.push(scored[a1].row);
    }
  }

  // 2) Лучшая тема в любой редкости (смысл важнее редкости)
  if (!best.length) {
    for (var a2 = 0; a2 < scored.length; a2++) {
      if (scored[a2].score > bestScore) { bestScore = scored[a2].score; best = [scored[a2].row]; }
      else if (scored[a2].score === bestScore) best.push(scored[a2].row);
    }
  }

  return best.length ? { row: best[Math.floor(Math.random() * best.length)], score: bestScore } : null;
}

// ── v8.9/v8.10: ИНВЕРСИЯ ПОДБОРА — способность подбирается ПОД предмет.
//    Вызывается, когда прямой подбор дал слабый матч (в названии способности
//    нет ни одного ключа базы). Перебираем базы пути (в случайном порядке),
//    для каждой ищем способность с МАКСИМАЛЬНОЙ смысловой связкой; редкость
//    здесь — тайбрейк при равных очках, а не фильтр: смысл важнее баланса
//    (иначе случайное слово нужной редкости победит настоящую тему).
//    v8.12: exactOnly — редкость закреплена пользователем. Пара ищется
//    ТОЛЬКО среди строк этого тира (сдвиги редкости выключены — выбор
//    пользователя нерушим). Нет пары в этом тире — null: остаётся
//    исходная способность того же тира.
//    Возврат: { base, ability, score } или null (лист пуст / тем нет / сбой). ──
function _pickThematicPair(path, rarity, cands, exactOnly) {
  try {
    if (!cands || !cands.length) return null;
    var meta = ART_PATH_META[path] || ART_PATH_META["Магический"];
    var rows = _readAbilityRows(path);
    if (!rows) return null;
    var order = ART_ABILITY_RARITY_ORDER[rarity] || [];

    // ── v8.12: закреплённая редкость НЕНАРУШИМА ──
    // Пара ищется ТОЛЬКО среди строк этого тира. Раньше слабая точная пара
    // уступала сильной глобальной — и редкость артефакта уезжала за ней
    // («выбор нужной редкости перестал работать»). Теперь если пары в этом
    // тире нет — возвращаем null: остаётся исходная способность того же
    // тира (подобрана строгим режимом _pickAbilityForArtifact).
    if (exactOnly) {
      var exactRows = [];
      for (var e = 0; e < rows.length; e++) {
        if (_canonicalAbilityRarity(rows[e][1]) === rarity) exactRows.push(rows[e]);
      }
      if (exactRows.length) {
        var exactPair = _bestThematicPairFromRows(exactRows, order, cands, meta);
        if (exactPair && exactPair.score > 0) return exactPair;
      }
      return null;
    }

    return _bestThematicPairFromRows(rows, order, cands, meta);
  } catch (e) {
    try { Logger.log("Артефакты " + ART_V8 + ": инверсия подбора не удалась — " + e); } catch (e2) {}
    return null;
  }
}

// Ядро инверсии (v8.9): лучшая пара база×способность по связности тем.
// v8.12: окно разнообразия — при близких очках (max−1 при максимуме ≥ 2)
// пара выбирается случайно среди лидеров, а не одним глобальным чемпионом.
function _bestThematicPairFromRows(rows, order, cands, meta) {
  var pool = cands.slice();
  for (var i = pool.length - 1; i > 0; i--) {       // случайный порядок баз
    var r = Math.floor(Math.random() * (i + 1));
    var tmp = pool[i]; pool[i] = pool[r]; pool[r] = tmp;
  }

  // v9.7: текст строки кэшируется один раз — доменное вето против абсурдных пар
  var rowTxt = [];
  for (var t0 = 0; t0 < rows.length; t0++) {
    rowTxt.push(String(rows[t0][0] || "") + " " + String(rows[t0][3] || "") + " " + String(rows[t0][4] || ""));
  }

  var allPairs = [];
  for (var b = 0; b < pool.length; b++) {
    var themes = pool[b].theme || [];
    if (!themes.length) continue;
    var bansB = _baseDomainBans(pool[b]);           // v9.7: запреты доменов базы
    var bBest = null, bScore = 0, bRank = 99;
    for (var s = 0; s < rows.length; s++) {
      var sc = _abilityThemeScore(rows[s], themes);
      if (sc <= 0) continue;
      var rIdx = order.indexOf(String(rows[s][1]).trim());
      var rank = rIdx === -1 ? 99 : rIdx;
      if (bansB.length && _domainConflict(pool[b], rowTxt[s])) continue;  // v9.7
      if (sc > bScore || (sc === bScore && rank < bRank) ||
          (sc === bScore && rank === bRank && Math.random() < 0.5)) {
        bScore = sc; bRank = rank; bBest = rows[s];
      }
    }
    if (bBest) allPairs.push({ base: pool[b], row: bBest, score: bScore });
  }
  if (!allPairs.length) return null;

  var bestScore = 0;
  for (var p1 = 0; p1 < allPairs.length; p1++) {
    if (allPairs[p1].score > bestScore) bestScore = allPairs[p1].score;
  }
  var thr = bestScore >= 2 ? bestScore - 1 : bestScore;
  var win = [];
  for (var p2 = 0; p2 < allPairs.length; p2++) {
    if (allPairs[p2].score >= thr) {
      win.push({ base: allPairs[p2].base, ability: _abilityFromRow(allPairs[p2].row, meta), score: allPairs[p2].score });
    }
  }
  return win[Math.floor(Math.random() * win.length)];
}

function _pickAbilityForArtifact(path, artifactRarity, themes, exactOnly, baseInfo) {
  if (!themes) themes = [];
  var meta = ART_PATH_META[path] || ART_PATH_META["Магический"];
  var fallback = {
    found: false, title: meta.title, effectLabel: meta.effectLabel, itemType: meta.itemType,
    name: "", rarity: "—", classLabel: meta.classLabel, classValue: "—",
    explanation: "", effect: "—",
    activation: "—", duration: "—", cast: "—", cooldown: "—",
    panelLine: "", chestLine: ""
  };

  try {
    var rows = _readAbilityRows(path);
    if (!rows) return fallback;

    // v9.7: доменное вето по базе (если передана) — строка-конфликт отсекается
    var bansInfo = baseInfo ? _baseDomainBans(baseInfo) : [];
    // v10.2: украшения не «бьют в ближнем бою» (правка хозяина: браслет с
    // «Круговым ударом» нелогичен) — у Амулетов/Браслетов/Колец/Серёг
    // оружейные боевые атаки заменяются иными строками листа
    var jewelSlot = !!(baseInfo && /амулет|браслет|кольц|серьг/i.test(String(baseInfo.slot || "")));
    var meleeRe = /атаку ближнего боя|ближнего боя|клетки для меч|клетки для копий|клетки для дротик|урон всем противникам в радиусе (?:его|своего)|круговой удар/i;
    function rowOk(idx) {
      var t = String(rows[idx][0] || "") + " " + String(rows[idx][3] || "") + " " + String(rows[idx][4] || "");
      if (jewelSlot && meleeRe.test(t)) return false;
      if (!bansInfo.length) return true;
      return !_domainConflict(baseInfo, t);
    }

    // ── v8.10: закреплённая редкость — СТРОГИЙ режим ──
    // Способность берётся только из строк РОВНО этой редкости (сначала
    // тематические, потом любые). v8.12: если строк такого тира на листе
    // нет вовсе — берём ближайший по общему порядку и ПЕРЕМАРКИРУЕМ
    // закреплённой редкостью (см. конец функции): «выбрал редкость —
    // получил редкость» работает всегда, сдвигов больше нет.
    if (exactOnly) {
      var exactRows = [];
      for (var e2 = 0; e2 < rows.length; e2++) {
        if (_canonicalAbilityRarity(rows[e2][1]) === artifactRarity) exactRows.push(rows[e2]);
      }
      // v9.7: сначала без конфликтов домена, при пустоте — весь тир
      // v10.2: и всегда без оружейных атак у украшений
      var exactOk = [];
      for (var e3 = 0; e3 < exactRows.length; e3++) {
        var t3 = String(exactRows[e3][0] || "") + " " + String(exactRows[e3][3] || "") + " " + String(exactRows[e3][4] || "");
        if (jewelSlot && meleeRe.test(t3)) continue;
        if (bansInfo.length && _domainConflict(baseInfo, t3)) continue;
        exactOk.push(exactRows[e3]);
      }
      if (exactOk.length) {
        var poolEx = [];
        if (themes.length) {
          var chosenEx = _chooseAbilityFromRows(exactOk, artifactRarity, themes);
          if (chosenEx) poolEx = [chosenEx.row];
        }
        if (!poolEx.length) poolEx = exactOk;
        return _abilityFromRow(poolEx[Math.floor(Math.random() * poolEx.length)], meta);
      }
    }

    // ── Выбор кандидата: 1) тема+редкость → 2) тема (любая редкость) → 3) редкость → 4) любые ──
    var order = ART_ABILITY_RARITY_ORDER[artifactRarity] || [];
    var pool = [];

    if (themes.length) {
      // 1) Лучшая тема внутри приоритетной редкости → 2) лучшая тема в любой (смысл важнее баланса)
      var chosen = _chooseAbilityFromRows(rows, artifactRarity, themes);
      if (chosen && rowOk(rows.indexOf(chosen.row))) pool = [chosen.row];
    }

    // 3) Совпадение редкости без темы
    if (!pool.length) {
      for (var j2 = 0; j2 < order.length && pool.length === 0; j2++) {
        for (var k2 = 0; k2 < rows.length; k2++) {
          if (String(rows[k2][1]).trim() === order[j2] && rowOk(k2)) pool.push(rows[k2]);
        }
      }
    }

    // 4) Совсем любые строки (последний fallback) — v9.7: без конфликтов домена
    if (!pool.length) {
      for (var k3 = 0; k3 < rows.length; k3++) if (rowOk(k3)) pool.push(rows[k3]);
      if (!pool.length) pool = rows;
    }

    var ab = _abilityFromRow(pool[Math.floor(Math.random() * pool.length)], meta);
    // ── v8.12: пермаркировка при закреплённой редкости ──
    // Строк выбранного тира на листах нет: вложенная способность берётся
    // ближайшего тира, а пара получает ВЫБРАННУЮ редкость (выбор
    // пользователя главнее подсказки листа; в панели покажется тост).
    if (exactOnly) {
      var canAb = _canonicalAbilityRarity(ab.rarity);
      if (canAb !== artifactRarity) {
        ab.relabelledFrom = ab.rarity || "—";
        ab.rarity = artifactRarity;
        ab.panelLine = "Вложено: «" + ab.name + "» (" + artifactRarity + ")";
      }
    }
    return ab;
  } catch (e) {
    try { Logger.log("Артефакты " + ART_V8 + ": способность не прочитана — " + e); } catch (e2) {}
    return fallback;
  }
}

// ══════════════════════════════════════════════════════════════════
//  6. КАРТОЧКА АРТЕФАКТА (HTML + PNG)
// ══════════════════════════════════════════════════════════════════

// ── v8.39: содержимое карточки артефакта (общее для одиночного окна
// _showArtifactCard и пакета _showArtifactCardsBatch) ──
function _artifactCardInnerHtml(art) {
  var characteristicsHtml = art.characteristics && art.characteristics !== "—"
    ? '<div class="characteristics" contenteditable="true">✨ Свойства: ' + artEsc(art.characteristics) + '</div>' : "";

  var damageHtml = art.damage
    ? '<div class="combat" contenteditable="true">⚔️ Урон: ' + artEsc(art.damage) + '</div>' : "";
  var wstatsHtml = (art.damage && art.weaponStats)
    ? '<div class="wstats">📊 ' + artEsc(art.weaponStats) + '</div>' : "";

  var abilityHtml = "";
  if (art.ability && art.ability.found) {
    abilityHtml =
      '<div class="embedded-effect" contenteditable="true">💡 <strong>' + artEsc(art.ability.title) + ' «' + artEsc(art.ability.name) + '»</strong>' +
      (art.ability.rarity && art.ability.rarity !== "—" ? ' <span style="opacity:.65">(' + artEsc(art.ability.rarity) + ')</span>' : '') +
      '<br>' + artEsc(art.ability.effect) + '</div>' +
      '<div class="meta-grid">' +
      '<div class="meta-item"><div class="meta-label">⚡ Активация</div><div class="meta-value" contenteditable="true">' + artEsc(art.ability.activation) + '</div></div>' +
      '<div class="meta-item"><div class="meta-label">⏳ Откат</div><div class="meta-value" contenteditable="true">' + artEsc(art.ability.cooldown) + '</div></div>' +
      '<div class="meta-item"><div class="meta-label">🎯 Каст</div><div class="meta-value" contenteditable="true">' + artEsc(art.ability.cast) + '</div></div>' +
      '<div class="meta-item"><div class="meta-label">🔄 Длительность</div><div class="meta-value" contenteditable="true">' + artEsc(art.ability.duration) + '</div></div>' +
      '</div>';
  } else if (art.ability && art.ability.effect && art.ability.effect !== "—") {
    abilityHtml = '<div class="embedded-effect" contenteditable="true">💡 <strong>' + artEsc(art.effectLabel) + ':</strong> ' + artEsc(art.ability.effect) + '</div>';
  }

  return '<div class="rarity-badge">Артефакт • ' + artEsc(art.rarity) + '</div>' +
    '<div class="item-name" contenteditable="true">' + artEsc(art.name) + '</div>' +
    '<div class="sub-header" contenteditable="true">' + artEsc(art.path) + ' путь • Слот: ' + artEsc(art.slot) + '</div>' +
    '<div class="divider"></div>' +
    '<div class="description" contenteditable="true">«' + artEsc(art.description) + '»</div>' +
    abilityHtml +
    '<div class="divider"></div>' +
    damageHtml +
    wstatsHtml +
    characteristicsHtml;
}

// ── v8.39: пакетное окно артефактов — все карточки в одном диалоге; PNG
// каждой автоматически сохраняется в «Сундук Артефактов» (колонка «Картинка»,
// J — той же saveArtifactImageToChestCell, что и у одиночной карточки) ──

// ═══ монолит v8.62, строки 17265–17269 ═══
function _synKey(s) {
  return String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
}

// Кэш-карта листа «Синергия»: { byPath: {путь: {ключ: предмет}}, any: {ключ: предмет} }

// ═══ монолит v8.62, строки 17296–17304 ═══
function _synergyForAbility(abilityName, path) {
  var map = _synergyMap(false);
  var k = _synKey(abilityName);
  if (!k) return "";
  if (path && map.byPath[path] && map.byPath[path][k]) return map.byPath[path][k];
  if (map.any[k]) return map.any[k];
  return "";
}


// ═══ монолит v8.62, строки 17305–17391 ═══
// База по имени (точное совпадение → включение в обе стороны от 4+ букв)
function _findBaseByName(itemName, path) {
  var want = _synKey(itemName);
  if (!want) return null;
  var all = _getArtifactBases();
  var inPath = [];
  for (var i = 0; i < all.length; i++) {
    if (path && all[i].path === path) inPath.push(all[i]);
  }
  var pools = inPath.length ? [inPath, all] : [all];
  for (var p = 0; p < pools.length; p++) {
    for (var j = 0; j < pools[p].length; j++) {
      var nm = _synKey(pools[p][j].name);
      if (nm === want) return pools[p][j];
    }
  }
  // нечёткое: одно имя содержит другое (с 4+ букв, чтобы «Молот» нашёл «Костяной молот»)
  for (var p2 = 0; p2 < pools.length; p2++) {
    for (var j2 = 0; j2 < pools[p2].length; j2++) {
      var nm2 = _synKey(pools[p2][j2].name);
      if (nm2.length >= 4 && want.length >= 4 && (nm2.indexOf(want) !== -1 || want.indexOf(nm2) !== -1)) {
        return pools[p2][j2];
      }
    }
  }
  return null;
}

// ── v8.37: ГЛОБАЛЬНОЕ РАСПРЕДЕЛЕНИЕ СИНЕРГИЙ (вместо строгого фильтра v8.29) ──
// Каждая способность получает предмет: лучшая тема (стемы + темы-синонимы),
// базы противоположной темы («огонь↔холод», «свет↔тьма», «яд↔исцеление»)
// исключены (_themeConflicts). Повтор базы — ТОЛЬКО когда все базы пути заняты
// (берётся наименее использованная): «Костяной молот всему подряд» невозможен,
// но и пустых строк «подберите предмет вручную» больше не остаётся.
// items: [{ name, text }]; bases: [{ name, theme }]; claimed: { ключ базы: 1 } —
// предметы уже занятых (своих) пар. Возвращает МАССИВ по порядку items:
// { item, note, sc } (sc=-1 — пары нет: все базы пути конфликтуют с темой).
function _synAssignPairs(items, bases, claimed) {
  var use = {};                                    // ключ базы → сколько раз выдана
  var k, i, j;
  for (k in (claimed || {})) if (claimed[k]) use[k] = (use[k] || 0) + 1;
  var scored = [];
  for (i = 0; i < items.length; i++) {
    var it = items[i], scores = [], best = -1;
    for (j = 0; j < bases.length; j++) {
      var th = bases[j].theme || [];
      var sc = _themeConflicts(it.text, th) ? -1 : _themeScoreTextExt(it.text, th);
      scores.push(sc);
      if (sc > best) best = sc;
    }
    scored.push({ idx: i, scores: scores, best: best });
  }
  // Сильные темы разбирают свои базы первыми (сортировка стабильна — детерминировано)
  scored.sort(function (a, b) { return b.best - a.best; });
  var byIdx = [];
  for (i = 0; i < scored.length; i++) {
    var row = scored[i], pick = -1, pickSc = -1;
    for (j = 0; j < bases.length; j++) {           // 1) лучшая СВОБОДНАЯ база без конфликта
      if (row.scores[j] < 0) continue;
      if (use[_synKey(bases[j].name)]) continue;
      if (row.scores[j] > pickSc) { pickSc = row.scores[j]; pick = j; }
    }
    var reused = false;
    if (pick === -1) {                             // 2) все заняты — наименее использованная
      var minU = -1;
      for (j = 0; j < bases.length; j++) {
        if (row.scores[j] < 0) continue;
        var u = use[_synKey(bases[j].name)] || 0;
        if (minU === -1 || u < minU) { minU = u; pick = j; pickSc = row.scores[j]; reused = true; }
      }
    }
    if (pick === -1) {                             // все базы пути конфликтуют с текстом
      byIdx[row.idx] = { item: "", note: "автоподбор " + ART_V8 + ": предметы пути противоречат теме — впишите свой в колонку B", sc: -1 };
      continue;
    }
    var base = bases[pick];
    use[_synKey(base.name)] = (use[_synKey(base.name)] || 0) + 1;
    var note = pickSc >= 2 ? "автоподбор " + ART_V8 + ": сильное совпадение по темам (" + pickSc + " очк.)"
             : pickSc === 1 ? "автоподбор " + ART_V8 + ": совпадение по теме (1 очк.)"
             : "автоподбор " + ART_V8 + ": явной темы нет — из остатка";
    if (reused) note += "; предмет повторно — можно заменить своим в колонке B";
    byIdx[row.idx] = { item: base.name, note: note, sc: pickSc };
  }
  return byIdx;
}

// ── СОЗДАТЬ/НАПОЛНИТЬ лист «Синергия» (меню → «Синергия: лист …») ──
