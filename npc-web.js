// npc-web.js — веб-адаптация полного генератора NPC v8.62 (npc-core*.js — дословные
// вырезки из монолита). Чтение листов Google Таблицы заменено моками над сидами:
//   «Умения»/«Технологии»/«ДНК» -> UM/TECH/DNA_ABILITY_SEED (ability-*.js);
//   «Справочник» (предметы+префиксы) -> ITEM_SEED + ITEM_PREFIX_SEED (items-seeds*.js);
//   «Синергия» -> ART_WEB.synergyMap() (партер _synAssignPairs, как в артефактах);
//   «Сундук NPC» -> массив NPC_CHEST (память анти-повтора способностей).
// Функции объявлены ВЕРХНИМ УРОВНЕМ ПОСЛЕ npc-core*.js — перевешивают
// одноимённые монолитные. Шим SpreadsheetApp отдаёт мок «Справочника» — дословные
// rollNPCItem/npcBuildItemFromBase читают его без правок.

// ---------- моки листов ----------
// Виртуальный лист: getRange(row, col, numRows, numCols).getValues() с 1-индексацией,
// getLastRow/getLastColumn. Первая строка — заголовок (монолит читает данные со 2-й).
function _npcMockSheet(header, rows) {
  var all = [header].concat(rows || []);
  return {
    getName: function () { return header.join(" | ").slice(0, 40); },
    getLastRow: function () { return all.length; },
    getLastColumn: function () { return Math.max.apply(null, all.map(function (r) { return r.length; })); },
    getRange: function (row, col, numRows, numCols) {
      var nr = numRows || 1, nc = numCols || 1;
      var vals = [];
      for (var i = 0; i < nr; i++) {
        var src = all[(row - 1) + i] || [];
        var line = [];
        for (var j = 0; j < nc; j++) line.push(src[(col - 1) + j] !== undefined ? src[(col - 1) + j] : "");
        vals.push(line);
      }
      return { getValues: function () { return vals; } };
    }
  };
}

function _npcSeedRows(seed) {
  return String(seed || "").split("\n").filter(function (l) { return l.trim(); })
    .map(function (l) { return l.split("|").map(function (c) { return c.trim(); }); });
}

var NPC_ABILITY_HEADER = ["Название", "Редкость", "Классы", "Описание", "Активация", "Длительность", "Время каста", "Откат"];
var NPC_ABILITY_SHEET_BY_PATH = {
  "Магический":      { label: "Умения",           get: function () { return globalThis.UM_ABILITY_SEED; } },
  "Технологический": { label: "Технологии",       get: function () { return globalThis.TECH_ABILITY_SEED; } },
  "Генетический":    { label: "ДНК-способности",  get: function () { return globalThis.DNA_ABILITY_SEED; } }
};

// WEB findAbilitySheet (замена монолит 6387): мок листа пути из сидов
function findAbilitySheet(ss, path) {
  var meta = NPC_ABILITY_SHEET_BY_PATH[path];
  if (!meta) return null;
  var rows = _npcSeedRows(meta.get());
  if (!rows.length) return null;
  return _npcMockSheet(NPC_ABILITY_HEADER, rows);
}

// WEB getNPCSpecializations (замена монолит 6362): та же логика — колонка C
// листа + весь реестр NPC_SPEC_RARITY (лист первым, уникально).
function getNPCSpecializations() {
  var result = {
    "Магический": extractSpecializationsFromSheet(findAbilitySheet(null, "Магический")),
    "Технологический": extractSpecializationsFromSheet(findAbilitySheet(null, "Технологический")),
    "Генетический": extractSpecializationsFromSheet(findAbilitySheet(null, "Генетический"))
  };
  Object.keys(NPC_SPEC_RARITY).forEach(function (p) {
    var seen = {};
    var names = [];
    var push = function (n) {
      var k = String(n || "").trim().toLowerCase();
      if (k === "" || seen[k]) return;
      seen[k] = 1; names.push(String(n).trim());
    };
    result[p].forEach(push);
    Object.keys(NPC_SPEC_RARITY[p]).forEach(function (r) { NPC_SPEC_RARITY[p][r].forEach(push); });
    result[p] = names;
  });
  return result;
}

// WEB npcRecentAbilityNames (замена монолит 6756): хвост веб-«Сундука NPC»
// (последние 12 записей: слоты + классовые способности).
function npcRecentAbilityNames() {
  var out = {};
  var from = Math.max(0, NPC_CHEST.length - 12);
  for (var i = from; i < NPC_CHEST.length; i++) {
    var rec = NPC_CHEST[i] || {};
    [rec.slotsString, rec.classAbString].forEach(function (cell) {
      String(cell || "").split(/[;]+/).forEach(function (part) {
        var nm = normAbilityKey(String(part).split("[")[0]);
        if (nm) out[nm] = 1;
      });
    });
  }
  return out;
}

// WEB npcSynergyItems (замена монолит 4360): та же форма выдачи, пары —
// из ART_WEB.synergyMap() (лист «Синергия» считается тем же _synAssignPairs).
function npcSynergyItems(ss, abilityNames, npcPath) {
  var out = [];
  var map;
  try { map = ART_WEB.synergyMap(false); } catch (eSyn) { return out; }
  var norm = function (s) { return String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim(); };
  var used = {};
  for (var n = 0; n < (abilityNames || []).length; n++) {
    var nm = String(abilityNames[n] || "").trim();
    if (!nm) continue;
    var k = norm(nm);
    var item = (npcPath && map.byPath[npcPath] && map.byPath[npcPath][k]) || map.any[k] || "";
    if (!item) continue;
    var dedupe = norm(item) + "|" + k;
    if (used[dedupe]) continue;
    used[dedupe] = true;
    out.push({
      name: item + " (синергия: «" + nm + "»)",
      path: npcPath || "",
      type: "Синергия",
      rarity: "—",
      slot: "—",
      description: "Предмет-синергия для «" + nm + "»",
      damage: "", armorBonus: 0, armorValue: 0, characteristics: "",
      statBonuses: [], weaponStats: ""
    });
  }
  return out;
}

// ---------- мок «Справочника» (предметы + префиксы) ----------
var NPC_DB_HEADER = ["ID", "Название", "Род", "Тип", "Слот", "Путь", "Описание", "Хар-ка", "Хар-ка 2",
                     "Механика", "Урон/ПЗ", "Универс.", "", "Путь преф.", "Тир", "м", "ж", "с", "мн"];
var _NPC_DB_MOCK = null;
function _npcDbMockSheet() {
  if (_NPC_DB_MOCK) return _NPC_DB_MOCK;
  var rows = [];
  var items = _npcSeedRows(globalThis.ITEM_SEED);
  for (var i = 0; i < items.length; i++) {
    var c = items[i];
    if (!c[0]) continue;
    // расклад листа: id(1) имя(2) род(3) тип(4) слот(5) путь(6) опис(7) стат(8) стат2(9)
    // механика(10) уронПЗ(11) универс.(12); колонки 13–19 для префиксов пусты
    var r = [i + 1, c[0] || "", c[1] || "", c[2] || "", c[3] || "", c[4] || "", c[5] || "",
             c[6] || "", c[7] || "", c[8] || "", c[9] || "", c[10] || "", "", "", "", "", "", "", ""];
    rows.push(r);
  }
  var prefs = _npcSeedRows(globalThis.ITEM_PREFIX_SEED);
  for (var p = 0; p < prefs.length; p++) {
    var q = prefs[p];
    if (!q[0]) continue;
    // префиксная строка: пустые 1–13, путь(14) тир(15) м(16) ж(17) с(18) мн(19)
    rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", q[0] || "", q[1] || "",
               q[2] || "", q[3] || "", q[4] || "", q[5] || ""]);
  }
  _NPC_DB_MOCK = _npcMockSheet(NPC_DB_HEADER, rows);
  return _NPC_DB_MOCK;
}

// Шим SpreadsheetApp: дословные rollNPCItem/npcBuildItemFromBase читают
// «Справочник» через него. Остальные листы монолита в вебе не нужны — null.
var SpreadsheetApp = {
  getActiveSpreadsheet: function () {
    return {
      getSheetByName: function (name) {
        return (String(name) === "Справочник") ? _npcDbMockSheet() : null;
      },
      getSheets: function () { return [_npcDbMockSheet()]; }
    };
  }
};

// Веб-сундук NPC: полная строка «Сундука» (26 колонок) как объект + строки карточек
var NPC_CHEST = [];
if (typeof globalThis !== "undefined") globalThis.NPC_CHEST = NPC_CHEST;

if (typeof globalThis !== "undefined") {
  globalThis.NPC_WEB = {
    dbSheet: _npcDbMockSheet,
    abilitySheet: findAbilitySheet,
    chest: NPC_CHEST
  };
}
