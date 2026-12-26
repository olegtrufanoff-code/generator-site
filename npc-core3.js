// npc-core3.js — дословные вырезки из монолита v8.62 (Код_gs_исправленный.txt):
// полный генератор NPC — специализации и характеристики: extractSpecializationsFromSheet, getSpecRarity, getSpecMaxRarityMap, getSpecRarityFromSheet, pickRandomSpec, buildNPCStats, npcThresholdAbilities, classAbilityCount(Ms), npcIsSlotOffValue, npcMilestoneSetting, npcSpecTokens, npcSpecMatch, npcParseLockLevel, npcRecentAbilityNames, npcSortAwayRecent, loadNPCAbilityPools, rollNPCAbilitySlots, rollNPCClassAbilities, npcMilestoneAbilities, getNPCAbilities, normAbilityKey, findAbilityInPools, buildManualAbilitySlots, buildManualClassAbilities, rarestAbilityIdx, getSpecTierIdx, pickSpecOfRarity, getNPCDescription (монолит 6411–7215 дословно).
// Листовое UI (панель «Генератор NPC», сундуки, карточки HtmlService) вырезано;
// чтение листов в вебе выполняет npc-web.js (моки листов над сидами).

// ═══ монолит v8.62, строки 6411–7215 ═══
function extractSpecializationsFromSheet(sheet) {
  const list = [];
  if (!sheet || sheet.getLastRow() < 2) return list;
  const colC = sheet.getRange(2, 3, sheet.getLastRow() - 1, 1).getValues();
  const blacklist = ["классы", "класс", "модели", "модель", "виды", "вид", "классы / модели", "классы/модели"];
  colC.forEach(function(r) {
    const val = r[0] ? r[0].toString().trim() : "";
    if (val === "") return;
    val.split(/[,;/]+/).forEach(function(part) {
      // v7.8: префиксы «Классы:/Вид:/Модель:» и «для …» срезаются — иначе
      // имя класса на карточке выходило с мусорным префиксом
      const p = part.trim().replace(/^(?:для\s+)?(?:классы?|виды?|модели?|специализация)\s*:\s*/i, "").replace(/^для\s+/i, "").trim();
      if (p === "" || p.length < 2) return;
      if (blacklist.indexOf(p.toLowerCase()) !== -1) return;
      if (list.indexOf(p) === -1) list.push(p);
    });
  });
  return list;
}

function getSpecRarity(path, specName) {
  if (!specName) return null;
  const target = specName.toString().trim().toLowerCase();
  const tiers = NPC_SPEC_RARITY[path];
  if (!tiers) return null;
  const order = ["Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная", "Уникальная"];
  for (let i = 0; i < order.length; i++) {
    const list = tiers[order[i]] || [];
    for (let j = 0; j < list.length; j++) {
      if (list[j].toLowerCase() === target) return order[i];
    }
  }
  return null;
}

function getSpecMaxRarityMap(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
  const blacklist = ["классы","класс","модели","модель","виды","вид","классы / модели","классы/модели"];
  data.forEach(function(r) {
    const name = r[0] ? r[0].toString().trim() : "";
    if (!name) return;
    const rarity = r[1] ? r[1].toString().trim() : "";
    const idx = NPC_RARITY_NAMES.indexOf(rarity);
    if (idx === -1) return;
    const specField = r[2] ? r[2].toString().trim() : "";
    if (!specField) return;
    // v7.8: токены через npcSpecTokens (префиксы листа срезаются, ключи чище)
    npcSpecTokens(specField).forEach(function(low) {
      if (low.length < 2) return;
      if (blacklist.indexOf(low) !== -1) return;
      if (map[low] === undefined || idx > map[low]) map[low] = idx;
    });
  });
  return map;
}

function getSpecRarityFromSheet(sheet, specName) {
  if (!specName) return null;
  const map = getSpecMaxRarityMap(sheet);
  const idx = map[specName.toString().trim().toLowerCase()];
  return idx === undefined ? null : NPC_RARITY_NAMES[idx];
}

function pickRandomSpec(candidates, level, path, sheet) {
  if (!candidates || candidates.length === 0) return null;
  const rarMap = getSpecMaxRarityMap(sheet);
  let maxTier = 4;
  if (level < 20) maxTier = 1; else if (level < 40) maxTier = 2; else if (level < 60) maxTier = 3;
  const eff = function(name) {
    const m = rarMap[name.toLowerCase()];
    if (m !== undefined) return m;
    const reg = getSpecRarity(path, name);
    return reg !== null ? NPC_RARITY_NAMES.indexOf(reg) : 0;
  };
  const allowed = candidates.filter(function(n) { return eff(n) <= maxTier; });
  const pool = allowed.length > 0 ? allowed : candidates;
  let best = -1;
  pool.forEach(function(n) { const e = eff(n); if (e > best) best = e; });
  const top = pool.filter(function(n) { return eff(n) === best; });
  return top[Math.floor(Math.random() * top.length)];
}

// ---------- Характеристики ----------
function buildNPCStats(level, path, specRarity, preferredStat) {
  const resourceStat = path === "Магический" ? "Дух" : (path === "Технологический" ? "Энергия" : "Биоэнергия");
  // v8.50: Харизма и Мудрость убраны — их нет в системе (8 атрибутов:
  // Сила/Ловкость/Выносливость/Живучесть/Стойкость/Интеллект/Восприятие + ресурс пути)
  const order = ["Сила", "Ловкость", "Выносливость", "Живучесть", "Стойкость", "Интеллект", "Восприятие", resourceStat];

  const primaryByPath = { "Магический": "Интеллект", "Технологический": "Ловкость", "Генетический": "Сила" };
  const poolByPath = {
    "Магический": ["Дух", "Восприятие", "Живучесть", "Стойкость"],
    "Технологический": ["Энергия", "Интеллект", "Стойкость", "Восприятие"],
    "Генетический": ["Биоэнергия", "Живучесть", "Выносливость", "Стойкость"]
  };
  // v8.50: приоритетная характеристика из панели (B25); «Случайная» — по пути
  let primary = primaryByPath[path] || "Сила";
  if (preferredStat && order.indexOf(preferredStat) !== -1) primary = preferredStat;
  const pool = (poolByPath[path] || []).slice();
  // если приоритетная характеристика была в пуле — убираем, чтобы не дублироваться
  const pi = pool.indexOf(primary);
  if (pi !== -1) pool.splice(pi, 1);
  const secondary = pool.splice(Math.floor(Math.random() * pool.length), 1)[0] || "Восприятие";
  const tertiary  = pool.splice(Math.floor(Math.random() * pool.length), 1)[0] || "Живучесть";

  const pointsPerLevel = NPC_RARITY_STAT_POINTS[specRarity] || 2;
  let points = (Math.min(level, 10) - 1) * 2;
  if (level > 10) points += (level - 10) * pointsPerLevel;

  const stats = {};
  order.forEach(function(s) { stats[s] = 10; });
  const pPrimary = Math.round(points * 0.45);
  const pSecondary = Math.round(points * 0.30);
  const pTertiary = points - pPrimary - pSecondary;
  stats[primary] += pPrimary;
  stats[secondary] += pSecondary;
  stats[tertiary] += pTertiary;

  return { order: order, stats: stats, resourceStat: resourceStat, pointsTotal: points, pointsPerLevel: pointsPerLevel };
}

// ═══ v8.38: ПОРОГОВЫЕ ОСОБЕННОСТИ 50/100 (по таблице хозяина) ═══
// При достижении характеристикой значения 50 NPC получает особенность
// первого порога; при 100 особенность второго порога ДОПОЛНЯЕТ первую
// (v8.42, уточнение хозяина: «при 100 второй тир дополняет первый, а не
// заменяет») — выдаются ОБЕ способности. Исключения — там, где правила
// говорят прямо (флаг replaces: true у t100): «Твердыня» заменяет
// «Каменную кожу», «Абсолютный контур» не суммируется с «Чистым
// контуром» (берётся лучший показатель).
// «Ресурс Пути» — ресурсная характеристика пути NPC (Дух/Энергия/Биоэнергия).
// v8.41 (хозяин прислал ОФИЦИАЛЬНУЮ таблицу порога 50 — все 8 формулировок
// дословно): Ловкость 50 — «Двойной удар» (вместо предложенного в v8.40
// «Рывка»), Восприятие 50 — «Хищный рефлекс» (вместо «Бдительности»);
// «Волна жизни» и «Резонанс» выровнены дословно по таблице. Тексты
// правятся кликом на карточке ◈ или здесь, в NPC_THRESHOLD_DEFS.
var NPC_THRESHOLD_DEFS = [
  { stat: "Сила",
    t50:  { name: "Сокрушение", kind: "Актив", text: "Активация: часть атаки, 1 Выносливости. Одна атака ближнего боя совершается как обычно (1 действие), но кости её урона удваиваются — модификатор Силы прибавляется один раз. Совместимо с «Двойным ударом»: применяется к любой из двух атак, цены складываются (1 + 1 Вын.)." },
    t100: { name: "Кулак колосса", kind: "Актив", text: "Активация: часть атаки, 2 Выносливости. Одна атака ближнего боя совершается как обычно (1 действие), но кости её урона утраиваются — модификатор Силы прибавляется один раз." } },
  { stat: "Ловкость",
    t50:  { name: "Двойной удар", kind: "Актив", text: "Активация: часть атаки, 1 Выносливости. Совершаешь две атаки за одно действие." },
    t100: { name: "Ускорение", kind: "Актив", text: "Активация: свободное действие, 2 Выносливости. В текущем ходу у тебя 4 действия вместо 3." } },
  { stat: "Выносливость",
    t50:  { name: "Адреналин", kind: "Актив", text: "Активация: 1 действие, 1 раз за день. Мгновенно восстановить половину пула Выносливости (округление вверх) и снять с себя один статус Истощения." },
    t100: { name: "Второе дыхание", kind: "Актив", text: "Активация: 1 действие, 1 раз за день. Полностью восстановить пул Выносливости и снять с себя все статусы Истощения." } },
  { stat: "Живучесть",
    t50:  { name: "Волна жизни", kind: "Актив", text: "Активация: автоматически, 5 Выносливости, 1 раз за день. Действия и реакции не тратятся. Триггер: урон должен опустить твои хиты до 0 или ниже. Вместо потери сознания хиты становятся равными модификатору Живучести (+8 при значении 50), и снимается одно кровотечение. Если Выносливости меньше 5 — способность не срабатывает. От одномоментной смерти через Порог смерти не спасает." },
    t100: { name: "Кровь феникса", kind: "Актив", text: "Активация: 1 действие, 10 Выносливости, 1 раз за день. Мгновенная регенерация: восстановить хиты, равные половине Живучести (50 при значении 100), и снять все кровотечения." } },
  { stat: "Стойкость",
    t50:  { name: "Каменная кожа", kind: "Пассив", text: "Постоянное снижение на 25 от каждой физической атаки (колющий, рубящий, дробящий). Применяется после финального расчёта урона, без активаций и условий." },
    t100: { name: "Твердыня", kind: "Пассив", replaces: true, text: "Весь входящий физический урон (колющий, рубящий, дробящий) делится пополам — округление вниз, минимум 1 урон всегда проходит. Заменяет «Каменную кожу», эффекты не суммируются." } },
  { stat: "Интеллект",
    t50:  { name: "Чистый контур", kind: "Пассив", text: "Все умения, тратящие Ресурс Пути (Дух / Энергия / Биоэнергия), стоят на 25% меньше (округление вниз, минимум 1 пункт)." },
    t100: { name: "Абсолютный контур", kind: "Пассив", replaces: true, text: "Траты Ресурса Пути (Дух / Энергия / Биоэнергия) снижаются на 50% (округление вниз, минимум 1 пункт). С «Чистым контуром» не суммируется — берётся лучший показатель." } },
  { stat: "Восприятие",
    t50:  { name: "Хищный рефлекс", kind: "Пассив", text: "Ты получаешь одну дополнительную Реакцию в раунде. Обычная Реакция тратит неиспользованное действие с прошлого хода (базовое правило 8.1); дополнительная вместо этого стоит 1 Выносливости — действие не тратится. Тратится на: Уклонение, Парирование, Блок щитом, Прицеливание (+3 к следующей атаке до конца раунда), Провоцированную атаку (враг выходит из ближнего боя с тобой — бесплатная атака по нему), Осмотреться." },
    t100: { name: "Соколиный глаз", kind: "Пассив", text: "Штрафы за прицельные (направленные) атаки снижаются вдвое с округлением в большую сторону: Голова / Лицо (×3 урона) −8 → −4; Шея (×2 урона) −7 → −4; Рука −6 → −3; Пах −5 → −3; Нога −4 → −2." } },
  { stat: "Ресурс Пути",
    t50:  { name: "Резонанс", kind: "Актив", text: "Активация: 1 действие, 1 раз за день. Мгновенно восстановить половину пула Ресурса Пути (округление вверх) и снять с себя статус Ментального Истощения." },
    t100: { name: "Сверхновая", kind: "Актив", text: "Активация: 1 действие, 1 раз за день. Полностью восстановить пул Ресурса Пути (Дух / Энергия / Биоэнергия) и снять с себя все ментальные статусы." } }
];
function npcThresholdAbilities(totalStats, resourceStat) {
  const out = [];
  NPC_THRESHOLD_DEFS.forEach(function (d) {
    const val = (d.stat === "Ресурс Пути") ? (totalStats[resourceStat] || 0) : (totalStats[d.stat] || 0);
    if (val >= 100) {
      // v8.42 (хозяин): при 100 второй тир ДОПОЛНЯЕТ первый — выдаются ОБЕ
      // способности. Исключение — t100 с флагом replaces (правила говорят
      // прямо): «Твердыня» заменяет «Каменную кожу», «Абсолютный контур»
      // не суммируется с «Чистым контуром» (берётся лучший показатель).
      if (d.t50 && !d.t100.replaces) out.push({ stat: d.stat, thr: 50, name: d.t50.name, kind: d.t50.kind, text: d.t50.text });
      out.push({ stat: d.stat, thr: 100, name: d.t100.name, kind: d.t100.kind, text: d.t100.text });
    }
    else if (val >= 50 && d.t50) out.push({ stat: d.stat, thr: 50, name: d.t50.name, kind: d.t50.kind, text: d.t50.text }); // v8.41: t50 задан у всех 8 характеристик (guard оставлен на будущее)
  });
  return out;
}

// ---------- Способности (v7.1: ролл в два этапа — пулы → слоты ДО выбора класса) ----------
// Класс/Модель/Вид выбирается по самой редкой слотовой способности, поэтому
// способности роллятся ДО выбора класса: loadNPCAbilityPools читает лист один раз,
// rollNPCAbilitySlots разыгрывает 3 слота, rollNPCClassAbilities добирает классовые
// уже после того, как класс определён.
function classAbilityCount(level) {
  if (level < NPC_RULES.SPEC_LEVEL) return 0;
  let n = 1;
  if (level >= 25) n++;
  if (level >= 50) n++;
  if (level >= 100) n++;
  return n;
}

// ── v7.9: значение «слот/веха не используется» ──
// Пользователь помечает слот (B13:B17) или веху (B19:B21) как неиспользуемые:
// «Не используется», «не используется», «пусто», «нет», «—», «не будет использован».
function npcIsSlotOffValue(raw) {
  const s = String(raw || "").toLowerCase().replace(/[!.\s]+$/g, "").trim();
  if (!s) return false;
  if (s === "пусто" || s === "нет" || s === "—") return true;
  return s.indexOf("не использ") === 0 || s.indexOf("не будет") === 0;
}

// ── v7.9: настройка вехи из строки панели (B19/B20/B21) ──
// «Случайно»/пусто → { mode:"auto" } (авто-выдача как в v7.7), «Не используется»
// → { mode:"off" } (веха подавлена), имена через «;»/перенос (до 5) → { mode:"names" }.
function npcMilestoneSetting(raw) {
  const s = String(raw || "").trim();
  // v8.19 (просьба хозяина: «способности на 25 и 50 уровня не должны
  // добавляться»): «Случайно»/пусто/«Не используется» — веха НЕ выдаётся.
  // Веха выдаётся ТОЛЬКО при явном перечислении имён через «;» (до 5).
  if (s === "" || s.toLowerCase() === "случайно" || npcIsSlotOffValue(s)) return { mode: "off" };
  const names = s.split(/[;\n]+/).map(function(x) { return x.trim(); })
    .filter(function(x) { return x !== "" && x.toLowerCase() !== "случайно" && !npcIsSlotOffValue(x); })
    .slice(0, 5);
  if (names.length === 0) return { mode: "off" };
  return { mode: "names", names: names };
}

// ── v7.9: количество классовых слотов с учётом ПОДАВЛЕННЫХ вех ──
// «Не используется» на пороге убирает и веху, и её слот из лимита
// (ур. 25 с подавленной вехой → 1 классовая способность вместо 2).
function classAbilityCountMs(level, msSettings) {
  const base = classAbilityCount(level);
  if (!msSettings) return base;
  let n = level >= NPC_RULES.SPEC_LEVEL ? 1 : 0;
  if (level >= 25 && !(msSettings[25] && msSettings[25].mode === "off")) n++;
  if (level >= 50 && !(msSettings[50] && msSettings[50].mode === "off")) n++;
  if (level >= 100 && !(msSettings[100] && msSettings[100].mode === "off")) n++;
  return n;
}

// ── v7.8: ТОКЕНЫ КЛАССА из колонки C листа способностей ──
// Лист хозяина часто хранит класс с префиксом («Классы: Пустотный», «Вид: Костяной»,
// «для Пустотных») или во множественном числе — старое сравнение "точное вхождение
// токена" не находило способности, из-за чего вехи 25/50 «не добавлялись», а пул
// классовых сжимался до одной способности (тот самый «Костяной молот» у генетиков).
// Префиксы «Классы:/Класс:/Вид:/Виды:/Модель:/Модели:/Специализация:» и «для …»
// срезаются, кавычки убираются, регистр не важен.
function npcSpecTokens(specField) {
  let s = String(specField || "").toLowerCase().replace(/[«»"“”]/g, " ");
  s = s.replace(/(^|[;,./\n])\s*(?:для\s+)?(?:классы?|виды?|модели?|специализация)\s*:\s*/g, "$1");
  s = s.replace(/(^|[;,./\n])\s*для\s+/g, "$1");
  return s.split(/[,;./\n]+/).map(function(t) { return t.replace(/\s+/g, " ").trim(); })
    .filter(function(t) { return t !== "" && t.length >= 2; });
}

// v7.8: сопоставление класса способности с классом NPC — точное совпадение,
// общий префикс (4+ буквы) или стемы. v8.32: стемы считаются ПО-СЛОВНО
// (первые 5 букв КАЖДОГО слова, дефис — граница слова, все слова обязаны
// совпасть). Раньше стем брался от ВСЕЙ строки целиком, и «Владыка огня»
// ловил способности «Владыки земли» («влады» == «влады»), «Повелитель
// клинков» — «Повелителя демонов» («повел»), «Маг воды» — «Мага воздуха»
// («маг в»), «Техно-Барин» — «Техно-скорпиона» («техно»). Теперь
// «владыка огня»/«владыки огня» — совпадают, «владыка огня»/«владыка земли» —
// НЕТ. Одиночные слова работают по-старому: «пустотные»/«пустотный»,
// «генетики»/«генетик», «костяные»/«костяной».
function npcSpecMatch(tokens, target) {
  const t = String(target || "").toLowerCase().trim();
  if (!t || !tokens || !tokens.length) return false;
  const tWords = t.split(/[\s\-—–]+/);
  for (let i = 0; i < tokens.length; i++) {
    const tok = String(tokens[i] || "").trim();
    if (!tok) continue;
    if (tok === t) return true;
    if (tok.length >= 4 && t.length >= 4 && (tok.indexOf(t) === 0 || t.indexOf(tok) === 0)) return true;
    // v8.32: все слова короткого имени совпадают первыми 5 буквами
    // с соответствующими словами длинного
    const tokWords = tok.split(/[\s\-—–]+/);
    const n = Math.min(tokWords.length, tWords.length);
    if (n < 1 || tok.length < 4 || t.length < 4) continue;
    let ok = true;
    for (let w = 0; w < n; w++) {
      if (tokWords[w].slice(0, 5) !== tWords[w].slice(0, 5)) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

// v7.8: ПАРСЕР МЕТКИ ВЕХИ — «(Классовое, при достижении 25 уровня)» и ОБИХОДНЫЕ
// формулировки: «доступно с 25 уровня», «с 25-го уровня», «требуется 25 уровень»,
// «открывается с 50 уровня», «ур. 25», «уровня 25». Метка ищется в редкости,
// классах и описании; рядом с числом (±70 символов) должно стоять маркер-слово
// (классов/доступн/открыва/требу/вех) — иначе «усиливается при достижении 50
// уровня» в чужом тексте эффекта не создаёт веху. Возвращает { lock, note } или null.
function npcParseLockLevel(text) {
  const s = String(text || "");
  if (!s) return null;
  const RE = [
    /при\s+достижении\s+(?:уровн[аи]?\s*[:№]?\s*)?(\d{1,3})\s*(?:-?\s*го)?\s*уровн/i,
    /доступн[а-яё]*\s+(?:с\s+)?(\d{1,3})\s*(?:-?\s*го)?\s*уровн/i,
    /открыв[а-яё]*\s+(?:с\s+)?(\d{1,3})\s*(?:-?\s*го)?\s*уровн/i,
    /требу(?:ется|ет)\s+(\d{1,3})\s*(?:-?\s*(?:й|го))?\s*уровн/i,
    /с\s+(\d{1,3})\s*(?:-?\s*го)?\s*уровня/i,
    /уровн[аи]?\s*[:№]\s*(\d{1,3})/i,
    /ур\.?\s*[:№]?\s*(\d{1,3})/i,
    /(\d{1,3})\s*(?:-?\s*(?:й|го))?\s*уровень/i
  ];
  for (let i = 0; i < RE.length; i++) {
    const m = s.match(RE[i]);
    if (!m) continue;
    const from = Math.max(0, m.index - 70), to = Math.min(s.length, m.index + m[0].length + 70);
    const win = s.substring(from, to);
    // v7.9: ЯВНАЯ КОРОТКАЯ СКОБКА вокруг матча — «(При достижении 50 уровня)»,
    // «(доступно с 25 уровня)» — считается меткой вехи даже без маркер-слов
    // (внутри скобки нет глаголов эффекта). Это возвращает поддержку обиходного
    // формата метки в редкости, потерянную в v7.8. Длинный/эффектный текст в
    // скобках и свободный текст описания по-прежнему требуют маркер-слова.
    // v7.14: метка в короткой скобке распознаётся даже когда матч стоит не сразу
    // после «(» — «(Видовой, при достижении 25 уровня)», «(Моделевая, при
    // достижении 50 уровня)» (вехи генетического/технологического пути: между
    // «(» и числом стоит слово «Видовой/Моделевая»). Скобка должна быть короткой
    // (до матча ≤60, всего ≤90 символов), без «. » внутри и без глаголов эффекта.
    let paren = false;
    if (m.index > 0) {
      const open = s.lastIndexOf("(", m.index - 1);
      if (open !== -1 && m.index - open <= 60) {
        const close = s.indexOf(")", m.index);
        if (close !== -1 && close - open <= 90) {
          const inside = s.substring(open + 1, close);
          paren = !/эффект|урон|нанос|восстан|получа|актив|лечит|\. /i.test(inside);
        }
      }
    }
    // v7.14: маркер-слова дополнены «Видовой/Моделевая» — вехи ДНК и Технологий
    if (!paren && !/классов|классовое|классовая|классовые|видов[оаы][йея]|моделев|модельн|доступн|открыва|требу|вех/i.test(win)) continue;
    const n = parseInt(m[1], 10);
    if (!n || n < 2 || n > 1000) continue;
    // v7.14: подпись на карточке — «Классовое/Видовое/Моделевое, при достижении N уровня»
    let note;
    if (/классов|классовое|классовая|классовые/i.test(win)) note = "Классовое, при достижении ";
    else if (/видов[оаы][йея]/i.test(win)) note = "Видовое, при достижении ";
    else if (/моделев|модельн/i.test(win)) note = "Моделевое, при достижении ";
    else note = "При достижении ";
    return { lock: n, note: note + n + " уровня" };
  }
  return null;
}

// v7.8: АНТИ-ПОВТОР классовых способностей между генерациями — читаем хвост
// «Сундука NPC» (колонки Q «Слоты способностей» и R «Классовые способности»,
// последние 12 строк) и собираем уже выдававшиеся имена. Моки/отсутствие сундука
// молча дают пустую память.
function npcRecentAbilityNames() {
  const out = {};
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Сундук NPC");
    if (sh && sh.getLastRow() >= 2) {
      const from = Math.max(2, sh.getLastRow() - 11);
      const vals = sh.getRange(from, 17, sh.getLastRow() - from + 1, 2).getValues(); // Q:R
      vals.forEach(function(r) {
        [r[0], r[1]].forEach(function(cell) {
          String(cell || "").split(/[;]+/).forEach(function(part) {
            const nm = normAbilityKey(String(part).split("[")[0]);
            if (nm) out[nm] = 1;
          });
        });
      });
    }
  } catch (e) { /* сундука нет — памяти нет */ }
  return out;
}

// v7.8: уже выдававшиеся способности уходят в конец списка (когда есть чем
// заменить) — классовые ⭐ перестают повторяться из генерации в генерацию
function npcSortAwayRecent(usable, count) {
  if (!usable || usable.length <= count) return usable;
  let recent = {};
  try { recent = npcRecentAbilityNames(); } catch (e) { return usable; }
  const fresh = [], stale = [];
  usable.forEach(function(ab) { (recent[normAbilityKey(ab.name)] ? stale : fresh).push(ab); });
  return fresh.concat(stale);
}

function loadNPCAbilityPools(ss, path, level) {
  const labels = { "Магический": "Умения", "Технологический": "Технологии", "Генетический": "ДНК-способности" };
  const result = { label: labels[path] || "Способности", sheet: null, source: "", universalPool: [], classPool: [], allPool: [] };
  const sheet = findAbilitySheet(ss, path);
  if (!sheet || sheet.getLastRow() < 2) return result;
  result.sheet = sheet;
  result.source = sheet.getName();

  const numCols = Math.min(sheet.getLastColumn(), 9); // v7.6: до 9 колонок — сдвиг активации читает r[8]
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, numCols).getValues();
  const HEADER_NAMES = ["название", "имя", "умение", "технология", "сыворотка", "классы", "название умения", "виды", "модели"];

  data.forEach(function(r) {
    const name = r[0] ? r[0].toString().trim() : "";
    if (!name) return;
    if (HEADER_NAMES.indexOf(name.toLowerCase()) !== -1) return;
    let rarity = r[1] ? r[1].toString().trim() : "Обычная";
    if (rarity.toLowerCase().indexOf("редкост") !== -1) return;
    const specField = r[2] ? r[2].toString().trim() : "";
    const desc = r[3] ? r[3].toString().trim() : "";

    // v7.7: веха уровня «(Классовое, при достижении 25 уровня)» — признак
    // ГАРАНТИРОВАННОЙ классовой способности. Раньше текст метки оставался
    // в редкости (некрасиво на карточке) или в описании — сейчас вытаскиваем:
    // ab.lock = 25/50/100…, ab.lockNote = «Классовое, при достижении 25 уровня»,
    // а редкость чистится до чистого имени («Легендарная.» → «Легендарная»)
    // v7.7/v7.8: веха — ГАРАНТИРОВАННАЯ классовая способность. v7.8: парсер
    // понимает обиходные формулировки в ЛЮБОМ поле (редкость/классы/описание):
    // «при достижении 25 уровня», «доступно с 25 уровня», «с 25-го уровня»,
    // «требуется 25 уровень», «ур. 25» (npcParseLockLevel)
    const combinedForLock = rarity + " " + specField + " " + desc;
    const lockInfo = npcParseLockLevel(combinedForLock);
    const lock = lockInfo ? lockInfo.lock : 0;
    const lockNote = lockInfo ? lockInfo.note : "";
    if (lock && level < lock) return; // веха ещё не открыта — в пулы не попадает
    // чистая редкость без скобок-меток и хвостовых точек (v7.8: точка срезается всегда)
    if (lock) rarity = rarity.replace(/\s*\([^)]*\)/g, "").replace(/\.\s*$/, "").trim() || "Обычная";
    else rarity = rarity.replace(/\.\s*$/, "").trim() || "Обычная";

    // v7.7: ПОЛНЫЙ ТЕКСТ — пояснение ДО «Эффект:» и эффект ПОСЛЕ него,
    // БЕЗ обрезки (раньше 260 символов — способности приходили «не полным текстом»)
    let explanation = "", effect = "";
    const effIdx = desc.indexOf("Эффект:");
    if (effIdx !== -1) {
      explanation = desc.substring(0, effIdx).trim().replace(/^Пояснение:\s*/i, "").trim();
      effect = desc.substring(effIdx + 7).trim();
    } else {
      effect = desc;
    }

    // v7.6: детали активации — колонки E–H (Активация/Длительность/Каст/Откат)
    let activation = r[4] ? r[4].toString().trim() : "";
    let duration   = r[5] ? r[5].toString().trim() : "";
    let cast       = r[6] ? r[6].toString().trim() : "";
    let cooldown   = r[7] ? r[7].toString().trim() : "";
    // защита от сдвига колонок: в «Активации» длинный текст эффекта —
    // сдвигаем колонки, как в генераторе артефактов (_abilityFromRow)
    if (activation.length > 30 &&
        activation.toLowerCase().indexOf("потребляет") === -1 &&
        activation.toLowerCase().indexOf("требует") === -1) {
      if (!effect) effect = activation;
      activation = duration; duration = cast; cast = cooldown;
      cooldown = r[8] ? r[8].toString().trim() : "";
    }

    // v7.8: токены с очисткой префиксов («Классы: Пустотный» → «пустотный»)
    const tokens = npcSpecTokens(specField);
    const ab = {
      name: name.replace(/^(Книга умения|Шар технологий|Сыворотка ДНК|Технология)\s*:?\s*/i, "").replace(/[«»]/g, "").trim() || name,
      rawName: name, // v7.5: имя как в листе — точное совпадение при ручном выборе
      rarity: rarity, effect: effect, specTokens: tokens,
      // v7.6: сколько тратится на активацию и каковы тайминги
      activation: activation || "—", duration: duration || "—",
      cast: cast || "—", cooldown: cooldown || "—",
      // v7.7: полный текст (пояснение + эффект), классы и метка вехи
      explanation: explanation,
      classes: specField || "",
      lock: lock, lockNote: lockNote
    };
    result.allPool.push(ab);

    const isUniversal = specField === "" || specField === "—" || /универсал|все классы|любой класс/i.test(specField);
    if (isUniversal) result.universalPool.push(ab);
    else result.classPool.push(ab);
  });
  return result;
}

function rollNPCAbilitySlots(pools, count, plan) {
  const slots = [];
  // v7.9: count — сколько слотов разыграть (B12, 1–5; по умолчанию 3),
  // plan — слоты, помеченные «Не используется» ({off:true}) — остаются пустыми
  const n = (typeof count === "number" && count >= 1) ? Math.min(count, 5) : NPC_RULES.ABILITY_SLOTS;
  // v7.13 (просьба хозяина): ВЕХИ 25/50/100 В ОБЫЧНЫЕ СЛОТЫ НЕ ПОПАДАЮТ —
  // это классовые гарантированные способности: только блок классовых (⭐) и
  // только при соответствующем классе NPC. Фильтр по всем источникам слотов.
  const noMs = function (arr) { return (arr || []).filter(function (a) { return !a.lock; }); };
  let fromUniversal = noMs(pools.universalPool).length > 0;
  let slotSource = noMs(fromUniversal ? pools.universalPool : pools.allPool).slice();
  const notGiven = function(arr) { return noMs(arr).filter(function(a) { return slots.indexOf(a) === -1; }); };
  for (let i = 0; i < n; i++) {
    if (plan && plan[i] && plan[i].off) { slots.push({ _empty: true, _reserved: true }); continue; }
    // v7.9: универсальный пул кончился — добираем из общего (выданное не повторяется,
    // классовое пул чистится так же, как при старте без универсальных)
    if (slotSource.length === 0 && fromUniversal && pools.allPool.length > 0) {
      fromUniversal = false;
      slotSource = notGiven(pools.allPool);
    }
    if (slotSource.length === 0) { slots.push({ _empty: true }); continue; }
    const ab = slotSource.splice(Math.floor(Math.random() * slotSource.length), 1)[0];
    slots.push(ab);
    if (!fromUniversal) {
      // слоты брались из общего пула — убираем выбранное из классового пула, чтобы способность не задвоилась
      const ci = pools.classPool.indexOf(ab);
      if (ci !== -1) pools.classPool.splice(ci, 1);
    }
  }
  return slots;
}

// v7.4: specRarity (4-й параметр) — классовые способности не реже класса.
// v7.6: сначала — способности РОВНО тира класса (если их хватает по количеству —
// только они: на карточке редкость ⭐ всегда совпадает с редкостью класса);
// точных не хватает — добор ближайшими тирами НИЖЕ (кап v7.4 сохранён);
// способностей «не реже класса» нет вовсе — весь пул (как в v7.4)
// v7.7: 5-й параметр countOverride — сколько СЛОТОВ под классовые осталось после
// гарантированных вех 25/50/100 (ролл занимает только остаток)
function rollNPCClassAbilities(pools, specName, level, specRarity, countOverride) {
  const count = (typeof countOverride === "number" && countOverride >= 0)
    ? countOverride
    : classAbilityCount(level);
  if (count <= 0 || !specName || pools.classPool.length === 0) return [];
  // v7.8: сопоставление класса через npcSpecMatch (префиксы листа, стемы, мн. число)
  const target = specName.toString().trim().toLowerCase();
  const pool = pools.classPool.filter(function(ab) {
    return npcSpecMatch(ab.specTokens, target);
  });
  const capIdx = NPC_RARITY_NAMES.indexOf(specRarity || "");
  const shuf = function (arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  // v7.6: способности РОВНО тира класса — первыми (гарантия совпадения редкости ⭐)
  // v7.8: ДОБОР ниже капа — СЛУЧАЙНЫЙ (раньше «ближайшие ниже — первыми» были
  // детерминированными: при малом пуле каждая генерация выдавала один и тот же
  // набор — «у генетиков только костяной молот постоянно»), плюс анти-повтор
  // по хвосту «Сундука NPC»
  let exact = [], lower = [];
  if (capIdx >= 0) {
    const tierOf = function(ab) { return rarestAbilityIdx([ab]); };
    const notRarer = pool.filter(function(ab) { const t = tierOf(ab); return t >= 0 && t <= capIdx; });
    if (notRarer.length > 0) {
      exact = shuf(notRarer.filter(function(ab) { return tierOf(ab) === capIdx; }));
      lower = shuf(notRarer.filter(function(ab) { return tierOf(ab) < capIdx; }));
    } else {
      lower = shuf(pool);
    }
  } else {
    lower = shuf(pool);
  }
  const head = (exact.length > count) ? npcSortAwayRecent(exact, count) : exact;
  const rest = head.concat(npcSortAwayRecent(lower, count));
  return rest.slice(0, count); // первые count: точный тир гарантированно входит, если есть
}

// ── v7.7/v7.9: КЛАССОВЫЕ ВЕХИ 25/50/100 УРОВНЯ ──
// Способности с пометкой «(Классовое, при достижении N уровня)» (пример хозяина —
// «Пространственный якорь», Пустотный) выдаются ГАРАНТИРОВАННО при достижении
// уровня, независимо от тира класса (это правило Системы, а не ролл).
// v7.9: msSettings — ручное управление порогами (B19:B21): mode "off" — вехи
// порога НЕ выдаются, mode "names" — выдаются РОВНО выбранные (до 5, помечаются
// «✍ вручную»; ненайденные имена → warns + авто-вехи порога); usedKeys — ключи
// способностей, уже выданных в слоты (двойная выдача исключается). Без настроек
// (старый вызов с 3 аргументами) — поведение v7.7: все вехи с lock ≤ уровня.
// Возвращаются отсортированными по N (25 → 50 → 100). Способности НЕ удаляются
// из пулов здесь — удаление делает вызывающий код (generateNPC).
function npcMilestoneAbilities(pools, specName, level, msSettings, warns, usedKeys) {
  const out = [];
  if (!pools || !pools.classPool) return out;
  const set = msSettings || {};
  const target = String(specName || "").trim().toLowerCase();
  const pushOnce = function(ab, manual) {
    const k = normAbilityKey(ab.name);
    if (usedKeys && usedKeys[k]) return false;
    if (out.some(function(x) { return normAbilityKey(x.name) === k; })) return false;
    if (manual) { ab._manual = true; ab._msRow = manual; }
    out.push(ab);
    return true;
  };
  // 1) ручные пороги (mode "names") — РОВНО выбранные способности
  // v7.13 (просьба хозяина): веха выдаётся ТОЛЬКО при наличии соответствующего
  // класса у NPC (класс способности должен совпадать с классом B6). Веха без
  // класса или чужого класса НЕ выдаётся — предупреждение в сводке ручного подбора.
  const manualThresholds = {};
  [25, 50, 100].forEach(function(T) {
    if (level < T) return;
    const cfg = set[T];
    if (!cfg || cfg.mode !== "names") return;
    manualThresholds[T] = true;
    const missing = [];
    cfg.names.forEach(function(nm) {
      const ab = findAbilityInPools(pools, nm);
      if (!ab) { missing.push(nm); return; }
      if (!target || !npcSpecMatch(ab.specTokens, target)) {
        if (warns) warns.push("Веха " + T + " ур. (вручную): «" + ab.name + "» не класса «" + (specName || "—") + "» — не выдана (классовые вехи выдаются только при соответствующем классе).");
        return;
      }
      pushOnce(ab, T); // уже выданное в слоты молча пропускается
    });
    if (missing.length > 0 && warns) {
      warns.push("Веха " + T + " ур. (вручную): не найдено на листе «" + (pools.source || "—") + "»: " + missing.join("; ") + " — добавлены авто-вехи этого порога.");
      if (specName) pools.classPool.forEach(function(ab) {
        if (ab.lock !== T) return;
        if (!npcSpecMatch(ab.specTokens, target)) return;
        pushOnce(ab, 0);
      });
    }
  });
  // 2) авто-вехи: v10.1 — РОВНО ОДНА веха на отмеченный порог 25/50/100
  //    (правка хозяина: «там будет только та веха, которая подходит под класс»,
  //    без огромного списка). В листах есть пороги 25 и 50 (lock=100 в данных
  //    нет), у 54 классов пороги нестандартные (30/75) — поэтому порог
  //    сопоставляется с ОЧЕРЕДНЫМ умением-вехой класса: сначала точный lock === T,
  //    затем ближайшее не выданное lock > предыдущего, затем любое не выданное.
  //    Класс без умений-вех — порог пуст. Порог "off" подавлен, порог ручного
  //    выбора ("names") не дублируется.
  if (specName) {
    const cands = [];
    pools.classPool.forEach(function(ab) {
      if (!ab.lock || level < ab.lock) return;
      if (!npcSpecMatch(ab.specTokens, target)) return; // v7.8: стемы/префиксы листа
      if (ab.lock === 25 || ab.lock === 50 || ab.lock === 100) {
        const cfg = set[ab.lock];
        if (cfg && cfg.mode === "off") return;   // веха подавлена («Не используется»)
        if (manualThresholds[ab.lock]) return;    // порог заменён ручным выбором
      }
      cands.push(ab);
    });
    cands.sort(function(a, b) { return a.lock - b.lock; });
    let prevLock = 0;
    [25, 50, 100].forEach(function(T) {
      const cfg = set[T];
      if (cfg && cfg.mode === "off") return;      // порог не отмечен
      if (manualThresholds[T]) return;             // порог выдан вручную
      let i = cands.findIndex(function(c) { return c.lock === T && !c._msTaken; });
      if (i === -1) i = cands.findIndex(function(c) { return c.lock > prevLock && !c._msTaken; });
      if (i === -1) i = cands.findIndex(function(c) { return !c._msTaken; });
      if (i === -1) return;
      const ab = cands[i];
      ab._msTaken = 1;
      prevLock = ab.lock;
      pushOnce(ab, 0);
    });
  }
  out.sort(function(a, b) { return (a.lock || a._msRow || 0) - (b.lock || b._msRow || 0); });
  return out;
}

// Обёртка совместимости: разовый ролл «всё сразу» (поведение v6/v7.0)
function getNPCAbilities(ss, path, specName, level) {
  const pools = loadNPCAbilityPools(ss, path, level);
  const slots = rollNPCAbilitySlots(pools);
  return { label: pools.label, slots: slots, classAbilities: rollNPCClassAbilities(pools, specName, level), source: pools.source };
}

// ---------- v7.5: ручной выбор способностей (B11:B15) ----------
// Имена нормализуются: регистр, кавычки и префиксы листа («Книга умения: …») не важны
function normAbilityKey(name) {
  return String(name || "").toLowerCase()
    .replace(/[«»"“”]/g, "")
    .replace(/^(книга умения|шар технологий|сыворотка днк|технология)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Поиск способности в пулах: точное совпадение по нормализованному имени ИЛИ
// по сырому имени листа; затем частичное (запрос длиной 4+ содержится в имени)
function findAbilityInPools(pools, name) {
  const key = normAbilityKey(name);
  if (!key || !pools || !pools.allPool) return null;
  const all = pools.allPool;
  let hit = null;
  for (let i = 0; i < all.length; i++) {
    if (normAbilityKey(all[i].name) === key || normAbilityKey(all[i].rawName) === key) { hit = all[i]; break; }
  }
  if (!hit && key.length >= 4) {
    for (let i = 0; i < all.length; i++) {
      if (normAbilityKey(all[i].name).indexOf(key) !== -1 || normAbilityKey(all[i].rawName).indexOf(key) !== -1) { hit = all[i]; break; }
    }
  }
  return hit;
}

// Слоты по плану v7.9 (B13:B17 в пределах числа B12): {name} — ручная способность,
// {rnd} — случайный добор, {off} — слот НЕ используется (остаётся пустым, виден на
// карточке как «— (не используется)»). Принимаются и «сырые» строки старой панели
// (совместимость с v7.5): имя — ручная, «Случайно»/пусто — случайный добор,
// «Не используется» — пустой слот; порядок слотов соответствует строкам;
// дубли заменяются случайными; выбранное удаляется и из классового пула
// (как в rollNPCAbilitySlots с v7.1) — иначе классовые могли бы задвоить слотовую
function buildManualAbilitySlots(pools, plan, total) {
  const slots = [], missing = [], dupes = [], taken = {};
  let cells = (plan || []).map(function(c) {
    if (c && typeof c === "object") return c;
    const raw = String(c || "").trim();
    if (npcIsSlotOffValue(raw)) return { off: true };
    if (raw !== "" && raw.toLowerCase() !== "случайно") return { name: raw };
    return { rnd: true };
  });
  const count = (typeof total === "number" && total >= 1)
    ? Math.min(total, 5)
    : Math.max(NPC_RULES.ABILITY_SLOTS, Math.min(cells.length, 5)); // v7.9: без total длина плана (до 5) определяет число слотов
  while (cells.length < count) cells.push({ rnd: true });
  cells = cells.slice(0, count);
  const removeFromClassPool = function(ab) {
    if (!pools.classPool) return;
    const ci = pools.classPool.indexOf(ab);
    if (ci !== -1) pools.classPool.splice(ci, 1);
  };
  const pickRandom = function() {
    // v10.2: ВЕХИ (ab.lock) в обычные слоты НЕ попадают и здесь — так же, как
    // в rollNPCAbilitySlots (noMs): веха — гарантированная классовая
    // способность своего порога, выдаётся только блоком ⭐
    // (npcMilestoneAbilities), а не слотовым роллом.
    let base = ((pools.universalPool && pools.universalPool.length > 0) ? pools.universalPool : pools.allPool || []).filter(function(ab) {
      return !ab.lock && !taken[normAbilityKey(ab.name)];
    });
    // v7.9: универсальный пул кончился — добираем из общего (при 5 слотах иначе много пустых)
    if (base.length === 0 && pools.allPool && pools.allPool.length > 0) {
      base = pools.allPool.filter(function(ab) { return !ab.lock && !taken[normAbilityKey(ab.name)]; });
    }
    if (base.length === 0) return null;
    const ab = base.splice(Math.floor(Math.random() * base.length), 1)[0];
    taken[normAbilityKey(ab.name)] = 1;
    removeFromClassPool(ab);
    return ab;
  };
  cells.forEach(function(cell) {
    if (cell.off) { slots.push({ _empty: true, _reserved: true }); return; } // v7.9: «Не используется»
    if (cell.name) {
      const ab = findAbilityInPools(pools, cell.name);
      if (!ab) { missing.push(cell.name); const fb = pickRandom(); slots.push(fb || { _empty: true }); return; }
      const key = normAbilityKey(ab.name);
      if (taken[key]) { dupes.push(cell.name); const fb = pickRandom(); slots.push(fb || { _empty: true }); return; }
      taken[key] = 1;
      ab._manual = true;
      removeFromClassPool(ab);
      slots.push(ab);
      return;
    }
    const ab = pickRandom();
    slots.push(ab || { _empty: true }); // пул кончился — слот остаётся пустым
  });
  return { slots: slots, missing: missing, dupes: dupes };
}

// Классовые ⭐ по B18: имена через «;» (или перенос строки). Ищем во всём пуле
// (классовые + универсальные) — явный выбор пользователя не ограничен тиром
function buildManualClassAbilities(pools, raw) {
  const list = [], missing = [], taken = {};
  const parts = String(raw || "").split(/[;\n]+/).map(function(s) { return s.trim(); }).filter(function(s) { return s !== "" && s.toLowerCase() !== "случайно"; });
  parts.forEach(function(p) {
    const ab = findAbilityInPools(pools, p);
    if (!ab) { missing.push(p); return; }
    const key = normAbilityKey(ab.name);
    if (taken[key]) return;
    taken[key] = 1;
    ab._manual = true;
    list.push(ab);
  });
  return { list: list, missing: missing };
}

// v7.1: индекс самой редкой способности по NPC_RARITY_NAMES;
// пусто → -1, неизвестная редкость → Обычная (0), «Редкая » с хвостом — нормализуется
function rarestAbilityIdx(abilities) {
  let best = -1;
  (abilities || []).forEach(function(a) {
    const raw = (a && a.rarity ? a.rarity : "").toString().trim();
    let idx = NPC_RARITY_NAMES.indexOf(raw);
    if (idx === -1) {
      const low = raw.toLowerCase();
      for (let i = 0; i < NPC_RARITY_NAMES.length; i++) {
        if (low.indexOf(NPC_RARITY_NAMES[i].toLowerCase()) === 0) { idx = i; break; }
      }
    }
    if (idx === -1) idx = 0;
    if (idx > best) best = idx;
  });
  return best;
}

// v7.4: ЕДИНЫЙ источник тира класса и для подбора, и для отображения на карточке:
// карта листа (макс. редкость способностей, привязанных к классу, колонка C) → реестр.
// Раньше подбор шёл по листу, а отображение по реестру — при расхождении карточка
// показывала чужой тир. Неизвестное имя считается Обычной (0), пустое — -1.
function getSpecTierIdx(path, name, rarMap) {
  const key = (name || "").toString().trim().toLowerCase();
  if (key === "") return -1;
  const m = rarMap ? rarMap[key] : undefined;
  if (m !== undefined) return m;
  const reg = getSpecRarity(path, name);
  if (reg !== null) return NPC_RARITY_NAMES.indexOf(reg);
  return 0;
}

// v7.4: случайная специализация СТРОГО заданного тира. Ростер кандидатов =
// переданный список + весь реестр пути (лист может не покрывать все тиры,
// в реестре заполнены все шесть — строгий подбор срабатывает всегда).
// Фолбэков вверх/вниз больше НЕТ: тир класса обязан совпасть с тиром самой
// редкой способности. Совсем ничего → null (вызов уйдёт в выбор «по уровню»)
function pickSpecOfRarity(candidates, path, tierIdx, sheet) {
  if (tierIdx < 0 || tierIdx >= NPC_RARITY_NAMES.length) return null;
  const rarMap = getSpecMaxRarityMap(sheet);
  const seen = {};
  const pool = [];
  const push = function(n) {
    const k = String(n || "").trim().toLowerCase();
    if (k === "" || seen[k]) return;
    seen[k] = 1; pool.push(String(n).trim());
  };
  (candidates || []).forEach(push);
  const tiers = NPC_SPEC_RARITY[path] || {};
  Object.keys(tiers).forEach(function(r) { (tiers[r] || []).forEach(push); });
  const hit = pool.filter(function(n) { return getSpecTierIdx(path, n, rarMap) === tierIdx; });
  if (hit.length > 0) return hit[Math.floor(Math.random() * hit.length)];
  return null;
}

// ---------- Описания и имена ----------
// v10.2 (правка хозяина «убери строчку про „Фантом: шёпот древних сил…" —
// лучше вместо неё добавь внешнее описание и характер»): описание NPC
// собирается из пулов примет — телосложение, одежда, отличительная примета
// и две черты характера. Заглушек пути больше нет; у двух NPC текст
// совпадает крайне редко.
const NPC_LOOK_BUILD = [
  "высокий и худой, как жердь", "коренастый и широкий в плечах", "среднего роста, плотно сбитый",
  "длиннорукий и сутулый", "тощий, с острыми локтями", "мускулистый, с тяжёлой походкой",
  "хрупкий на вид, но собранный", "крупный и тяжёлый, как шкаф", "жилистый, в сухих тугих жилах"
];
const NPC_LOOK_CLOTH = [
  "пыльный плащ с латаными рукавами", "системная куртка с нашивкой класса", "броня с барахолки, собранная на живую нитку",
  "поношенный комбинезон с бандажами", "чёрная накидка с капюшоном", "форменная куртка без знаков различия",
  "многослойная одежда, стянутая ремнями", "кафтан с внутренними карманами-укладками", "кожаный доспех с потёртостями на сгибах"
];
const NPC_LOOK_SIGN = [
  "глаза слабо светятся в темноте цветом пути", "на шее — Метка Системы, будто выжжена",
  "левая рука покрыта старыми шрамами", "из-под воротника выглядывает татуировка-шифр",
  "ходит ссутулившись, будто несёт тяжёлый груз", "одна радужка белая, другая — тёмная",
  "голос скрипучий, с металлической хрипотцой", "улыбка не доходит до глаз",
  "движения точные, как у станка", "у виска — тонкий шов от импланта",
  "на поясе — связка трофейных жетонов", "волосы собраны в жёсткий хвост, седые на концах"
];
const NPC_CHAR_POOL = [
  "говорит мало, но каждое слово — по делу", "весёлый и шумный, пока не достаёт оружие",
  "осторожен до паранойи и проверяет всё дважды", "честен на свой лад, но торгуется до последней жемчужины",
  "холоден и расчётлив, эмоции считает слабостью", "мстителен: долги помнит годами",
  "своих защищает до конца, к чужим равнодушен", "Систему не выносит, но играет по её правилам",
  "любопытен: суёт нос туда, куда другие не сунутся", "молчалив и пугающе спокоен в бою",
  "хитёр и умеет продать одну правду тремя словами", "вспыльчив, но отходит быстро",
  "суеверен: перед боем всегда один и тот же ритуал", "дисциплинирован, команды отдаёт шёпотом"
];

function getNPCDescription(path, specName, level) {
  const spec = (level < NPC_RULES.SPEC_LEVEL || !specName) ? "Выживший без специализации" : String(specName);
  const pickOf = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  const build = pickOf(NPC_LOOK_BUILD);
  const cloth = pickOf(NPC_LOOK_CLOTH);
  const sign = pickOf(NPC_LOOK_SIGN);
  const ch1 = pickOf(NPC_CHAR_POOL);
  let ch2 = pickOf(NPC_CHAR_POOL);
  if (ch2 === ch1) ch2 = NPC_CHAR_POOL[(NPC_CHAR_POOL.indexOf(ch1) + 7) % NPC_CHAR_POOL.length];
  return "Внешность: " + spec + " — " + build + "; одежда — " + cloth + "; " + sign +
    ". Характер: " + ch1 + ", " + ch2 + ".";
}

