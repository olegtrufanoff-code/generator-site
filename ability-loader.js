// ability-loader.js — разворачивает gzip+base64 сиды листов «Умения»/«Технологии»/«ДНК»
// (globalThis.UM_B64 / TECH_B64 / DNA_B64 из ability-*-b64*.js) в
// globalThis.UM_ABILITY_SEED / TECH_ABILITY_SEED / DNA_ABILITY_SEED.
// Нативный DecompressionStream('gzip') — Chrome 80+, Firefox 113+, Safari 16.4+, Node 18+.
// Готовность: globalThis.ABILITY_SEEDS_READY (промис), ошибка: ABILITY_SEEDS_ERROR.
(function () {
  "use strict";

  function b64ToBytes(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bytes.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function gunzip(b64) {
    var ds = new DecompressionStream("gzip");
    var stream = new Blob([b64ToBytes(b64)]).stream().pipeThrough(ds);
    return new Response(stream).text();
  }

  // v9.6: чистка данных листа — экспорт docx склеивал в НАЗВАНИИ способность
  // с меткой пути/вида без пробела («Быстрый метаболизмПуть: Генетический
  // (Вид: Птицы)» — 120 строк ДНК). Суффикс «Путь:/Классы:/Виды:/Модели:/
  // Спецификация: …» срезается в колонке A — категория и так живёт в своей
  // колонке C (у «Чешуйчатая кожа» вид «Рептилии» стоит в C отдельно).
  function cleanSheetText(t) {
    return String(t || "").split("\n").map(function (line) {
      if (!line.trim() || line.indexOf("|") === -1) return line;
      var cols = line.split("|");
      if (cols[0]) {
        cols[0] = cols[0].replace(/(?:Путь|Классы?|Виды?|Модели?|Спецификация)\s*:[^|]*$/, "").trim();
      }
      return cols.join("|");
    }).join("\n");
  }

  globalThis.ABILITY_SEEDS_READY =
    gunzip(String(globalThis.UM_B64 || ""))
      .then(function (t) { globalThis.UM_ABILITY_SEED = cleanSheetText(t); })
      .then(function () { return gunzip(String(globalThis.TECH_B64 || "")); })
      .then(function (t) { globalThis.TECH_ABILITY_SEED = cleanSheetText(t); })
      .then(function () { return gunzip(String(globalThis.DNA_B64 || "")); })
      .then(function (t) { globalThis.DNA_ABILITY_SEED = cleanSheetText(t); })
      .catch(function (e) {
        globalThis.ABILITY_SEEDS_ERROR = String((e && e.message) || e);
      });
})();