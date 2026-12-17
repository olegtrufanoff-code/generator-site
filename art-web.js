// art-web.js — веб-адаптация генератора артефактов v8.62 (art-core*.js — дословные
// вырезки из монолита). Заменяет чтение листов Google Таблицы:
//   «Справочник» -> globalThis.ITEM_SEED (items-seeds*.js, 951+ предметов);
//   «Умения»/«Технологии»/«ДНК» -> UM/TECH/DNA_ABILITY_SEED (ability-*.js);
//   «Синергия» -> пары считаются на лету тем же _synAssignPairs (v8.37);
//   «Сундук Артефактов» -> массив ART_CHEST на странице (история для PNG-имён
//   и памяти разнообразия _recentArtifactNames).
// Функции объявлены ВЕРХНИМ УРОВНЕМ ПОСЛЕ art-core*.js — перевешивают
// одноимённые монолитные (чтение листов через SpreadsheetApp).

var ART_BASES_CACHE = null;      // монолит: var ART_BASES_CACHE (15334)
var _ART_RECENT_CACHE = null;    // монолит: var _ART_RECENT_CACHE (15348)
var ART_CHEST = [];              // веб-«Сундук Артефактов»: { name, path, slot, rarity, text, ts }
if (typeof globalThis !== "undefined") globalThis.ART_CHEST = ART_CHEST;

// разбор сид-строк «имя|род|тип|слот|путь|описание|стат|стат2|механика|уронПЗ|универс.» —
// тот же парсер, что в items.js (scLoadWeb)
function _artParseSeedRows(seed) {
  return String(seed || "").split("\n").filter(function (l) { return l.trim(); })
    .map(function (l) { return l.split("|").map(function (c) { return c.trim(); }); });
}

// ── WEB _loadSheetBases (замена монолит 15113–15330): строки «Справочника»
//    из ITEM_SEED. Два прохода, как в _loadSheetBases/_mergeSheetRows:
//    жёсткий — Тип «…артефакт/реликв/талисман/оберег…» + строки ОРУЖИЯ (v8.16);
//    мягкий добор — носимые строки с Типом не «заведомо чужим» (v8.16: всегда).
//    Разбор одной строки — дословный монолитный _parseSheetBaseRow (art-core3.js).
function _loadSheetBases(force) {
  if (ART_BASES_CACHE && !force) return ART_BASES_CACHE;

  var cache = {
    bases: ARTIFACT_BASES.slice(),   // страховка: встроенные базы
    sheetFound: true, sheetRows: 0,
    sheetName: "«Справочник» (веб: ITEM_SEED)", header: true,
    overridden: 0, added: 0, problems: [],
    sheetsTried: [], typeHist: {},
    guessed: 0, fallback: false
  };
  var regionMap = _slotRegionMap();
  var byName = {};
  for (var i0 = 0; i0 < cache.bases.length; i0++) {
    byName[cache.bases[i0].name.toLowerCase()] = cache.bases[i0];
  }
  var rowsRaw = _artParseSeedRows(globalThis.ITEM_SEED);
  var sheetNames = {};

  for (var pass = 0; pass < 2; pass++) {
    var soft = pass === 1;
    for (var r = 0; r < rowsRaw.length; r++) {
      var c = rowsRaw[r];
      if (!c[0]) continue;
      // расклад values монолита: [id, name, gender, type, slot, path, desc, stat, stat2, mech, dmg, uni]
      var values = ["", c[0], c[1] || "", c[2] || "", c[3] || "", c[4] || "",
                    c[5] || "", c[6] || "", c[7] || "", c[8] || "", c[9] || "", c[10] || ""];
      var typeRaw = String(values[3] || "").trim();
      var type = typeRaw.toLowerCase();
      if (typeRaw && !cache.typeHist[type]) cache.typeHist[type] = 0;
      if (typeRaw) cache.typeHist[type]++;

      var slotPre = _canonArtSlot(values[4]);
      var weaponLikeRow = /оруж/.test(type) || (!!slotPre && _isWeaponSlot(slotPre));
      var wantRow = weaponLikeRow || (soft ? !_isNonArtRowType(type) : _isArtRowType(type));
      if (!wantRow) continue;
      if (soft && _isArtRowType(type)) continue;
      if (!soft && _isArtRowType(type)) cache.sheetRows++;
      if (soft && String(values[1] || "").trim() === "") continue;

      var key0 = String(values[1] || "").trim().toLowerCase();
      if (soft && byName[key0]) continue;              // мягкий добор не дублирует
      if (sheetNames[key0]) continue;                  // дубликат листа — берётся первая
      sheetNames[key0] = true;

      var parsed = _parseSheetBaseRow(values, regionMap, soft);
      if (parsed.problem) { cache.problems.push(parsed.problem); continue; }
      if (parsed.skip) continue;

      var nb = parsed.base;
      if (byName[String(nb.name).toLowerCase()]) {
        // ВАРИАНТ «C»: лист перекрывает встроенную базу; темы объединяются (v8.12)
        var oldB = byName[String(nb.name).toLowerCase()];
        if (oldB.theme && oldB.theme.length) {
          for (var t3 = 0; t3 < oldB.theme.length; t3++) {
            if (nb.theme.indexOf(oldB.theme[t3]) === -1) nb.theme.push(oldB.theme[t3]);
          }
        }
        var idx = cache.bases.indexOf(oldB);
        if (idx !== -1) cache.bases[idx] = nb;
        byName[String(nb.name).toLowerCase()] = nb;
        cache.overridden++;
      } else {
        cache.bases.push(nb);
        byName[String(nb.name).toLowerCase()] = nb;
        cache.added++;
      }
    }
  }
  cache.fallback = cache.sheetRows === 0;
  ART_BASES_CACHE = cache;
  return cache;
}

// Объединённый список баз для генерации (лист главнее, код — страховка) — монолит 15339
function _getArtifactBases() {
  return _loadSheetBases(false).bases;
}

// ── WEB _readAbilityRows (замена монолит 16451–16475): строки листа пути
//    из сидов ability-*.js. Формат строки сидов = формат листа:
//    A=Название, B=Редкость, C=Классы/Модели/Виды, D=Описание, E=Активация,
//    F=Длительность, G=Время каста, H=Откат. Вехи 25/50/100 в артефакты
//    НЕ вкладываются (фильтр монолита дословно).
var ART_ABILITY_SEED_GET = {
  "Умения":     function () { return globalThis.UM_ABILITY_SEED; },
  "Технологии": function () { return globalThis.TECH_ABILITY_SEED; },
  "ДНК":        function () { return globalThis.DNA_ABILITY_SEED; }
};
function _readAbilityRows(path) {
  var meta = ART_PATH_META[path] || ART_PATH_META["Магический"];
  var getSeed = ART_ABILITY_SEED_GET[meta.sheet];
  if (!getSeed) return null;
  var seed = getSeed();
  if (!seed) return null;
  var raw = _artParseSeedRows(seed);
  if (!raw.length) return null;

  var rows = [];
  for (var i = 0; i < raw.length; i++) {
    var c = raw[i];
    if (!c[0] || String(c[0]).trim() === "") continue;
    rows.push([c[0] || "", c[1] || "", c[2] || "", c[3] || "", c[4] || "",
               c[5] || "", c[6] || "", c[7] || "", "", ""]);   // до 10 колонок, как монолит
  }
  // v8.19: вехи (классовые с меткой уровня) в артефакты не вкладываются
  var flt = [];
  for (var f = 0; f < rows.length; f++) {
    var hay = String(rows[f][0] || "") + " " + String(rows[f][1] || "") + " " + String(rows[f][3] || "");
    if (/(классовое|при достижении \d{1,3} уровня|доступно с \d{1,3} уровня|открывается с \d{1,3} уровня)/i.test(hay)) continue;
    flt.push(rows[f]);
  }
  return flt.length ? flt : null;
}

// ── WEB _recentArtifactNames (замена монолит 15348–15368): память
//    разнообразия — 20 последних имён «Сундука Артефактов» на странице.
function _recentArtifactNames() {
  _ART_RECENT_CACHE = null;                    // веб-сундук живой — кэш не нужен
  var out = {};
  var from = Math.max(0, ART_CHEST.length - 20);
  for (var i = from; i < ART_CHEST.length; i++) {
    var nm = String((ART_CHEST[i] && ART_CHEST[i].name) || "").trim().toLowerCase();
    if (nm) out[nm] = 1;
  }
  return out;
}

// ── WEB _synergyMap (замена монолит 17270–17295): лист «Синергия» считается
//    на лету — то же глобальное распределение _synAssignPairs (v8.37), что
//    строило лист: пары способность → предмет без конфликтов тем.
var _ART_SYN_WEB_CACHE = null;
function _synergyMap(force) {
  if (_ART_SYN_WEB_CACHE && !force) return _ART_SYN_WEB_CACHE;
  var map = { byPath: {}, any: {} };
  var paths = ["Магический", "Технологический", "Генетический"];
  var allBases = _getArtifactBases();
  for (var p = 0; p < paths.length; p++) {
    var path = paths[p];
    var rowsAb = _readAbilityRows(path);
    if (!rowsAb) continue;
    var meta = ART_PATH_META[path] || ART_PATH_META["Магический"];
    var items = [], seenN = {};
    for (var i = 0; i < rowsAb.length; i++) {
      var ab = _abilityFromRow(rowsAb[i], meta);
      var k = _synKey(ab.name);
      if (!k || seenN[k]) continue;
      seenN[k] = 1;
      items.push({ name: ab.name,
                   text: String(ab.name || "") + " " + String(ab.explanation || "") + " " + String(ab.effect || "") });
    }
    var bases = [];
    for (var b = 0; b < allBases.length; b++) {
      if (allBases[b].path === path) bases.push({ name: allBases[b].name, theme: allBases[b].theme || [] });
    }
    if (!items.length || !bases.length) continue;
    var pairs = _synAssignPairs(items, bases, {});
    if (!map.byPath[path]) map.byPath[path] = {};
    for (var n = 0; n < items.length; n++) {
      var item = pairs[n] && pairs[n].item;
      if (!item) continue;
      var kk = _synKey(items[n].name);
      map.byPath[path][kk] = item;
      if (!map.any[kk]) map.any[kk] = item;
    }
  }
  _ART_SYN_WEB_CACHE = map;
  return map;
}

if (typeof globalThis !== "undefined") {
  globalThis.ART_WEB = {
    loadSheetBases: function (force) { return _loadSheetBases(force); },
    getArtifactBases: _getArtifactBases,
    readAbilityRows: _readAbilityRows,
    synergyMap: _synergyMap,
    chest: ART_CHEST
  };
}
