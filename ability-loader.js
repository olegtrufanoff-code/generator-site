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
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function gunzip(b64) {
    var ds = new DecompressionStream("gzip");
    var stream = new Blob([b64ToBytes(b64)]).stream().pipeThrough(ds);
    return new Response(stream).text();
  }

  globalThis.ABILITY_SEEDS_READY =
    gunzip(String(globalThis.UM_B64 || ""))
      .then(function (t) { globalThis.UM_ABILITY_SEED = t; })
      .then(function () { return gunzip(String(globalThis.TECH_B64 || "")); })
      .then(function (t) { globalThis.TECH_ABILITY_SEED = t; })
      .then(function () { return gunzip(String(globalThis.DNA_B64 || "")); })
      .then(function (t) { globalThis.DNA_ABILITY_SEED = t; })
      .catch(function (e) {
        globalThis.ABILITY_SEEDS_ERROR = String((e && e.message) || e);
      });
})();
