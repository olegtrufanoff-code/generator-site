// calc.js — v10.6: вкладка «🧮 Опыт/ОР» — удобный калькулятор наград вместо
// листа-таблицы (по правке хозяина «сделано отвратительно, очень неудобно»).
// Три блока: (1) награда за одного противника, (2) награда за бой — список
// противников с автоматическим подсчётом итога, (3) справочная таблица
// опыта/ОР по уровням и редкостям. Гейм-формулы — байт-в-байт гл. 15.3
// (как в app.js и data.js): опыт round((50·ур·(1+(ур-1)/25))/10)·10 × коэф;
// ОР = ур × коэф (дробное НЕ округляется; ур.<10 → 0). Список боя сохраняется
// в localStorage (sr-calc-v2).
(function () {
  "use strict";

  // ── гейм-формулы (гл. 15.3) — точные копии app.js:288-289 и data.js:161-164 ──
  function xpFor(level, mult) {
    const base = Math.round((50 * level * (1 + (level - 1) / 25)) / 10) * 10;
    return Math.round((base * mult) / 10) * 10;
  }
  function orFor(level, mult) {
    if (level < 10) return 0; // жемчужина материализуется у существ 10+ уровня
    return level * mult;      // дробное НЕ округляется — накапливается на балансе
  }
  function fmtNum(v) {
    const r = Math.round(v * 10) / 10;
    return (r % 1 === 0 ? String(r) : String(r).replace(".", ","));
  }

  const RAR_MULT = { 1: "Обычный", 1.5: "Необычный", 2.5: "Редкий", 5: "Эпический", 7.5: "Легендарный", 10: "Уникальный" };
  const MULT_KEYS = [1, 1.5, 2.5, 5, 7.5, 10];

  // итог по списку боя: [{level, mult, qty}] → {xp, or}
  function encounterTotal(list) {
    let xp = 0, or = 0;
    (list || []).forEach(function (e) {
      const q = Math.max(0, Math.round(Number(e && e.qty) || 0));
      xp += xpFor(Math.max(1, Math.round(Number(e.level) || 1)), Number(e.mult) || 1) * q;
      or += orFor(Math.max(1, Math.round(Number(e.level) || 1)), Number(e.mult) || 1) * q;
    });
    return { xp: xp, or: Math.round(or * 10) / 10 };
  }

  globalThis.CALC = { xpFor: xpFor, orFor: orFor, fmtNum: fmtNum, RAR_MULT: RAR_MULT, encounterTotal: encounterTotal };

  // ─────────────────────────── UI ───────────────────────────
  if (typeof document === "undefined" || !document.getElementById) return;

  const STORAGE = "sr-calc-v2";
  const KINDS = ["Зомби", "Животное", "NPC"];

  function loadEnc() {
    try {
      const raw = localStorage.getItem(STORAGE);
      if (!raw) return null;
      const arr = JSON.parse(raw);
      return Array.isArray(arr) && arr.length ? arr : null;
    } catch (e) { return null; }
  }
  function saveEnc(list) {
    try { localStorage.setItem(STORAGE, JSON.stringify(list)); } catch (e) {}
  }

  function rarOptionsHtml(sel) {
    return MULT_KEYS.map(function (m) {
      return '<option value="' + m + '"' + (Number(sel) === m ? " selected" : "") + '>' + RAR_MULT[m] + ' (×' + fmtNum(m) + ')</option>';
    }).join("");
  }

  // ---------- блок 1: за одного противника ----------
  const elLvl = document.getElementById("xpLvl");
  const elRar = document.getElementById("xpRar");
  const elXp = document.getElementById("xpVal");
  const elOr = document.getElementById("orVal");
  const elFormula = document.getElementById("xpFormula");

  function drawSingle() {
    if (!elLvl || !elRar) return;
    const lvl = Math.max(1, Math.min(100, Math.round(Number(elLvl.value) || 1)));
    if (String(lvl) !== String(elLvl.value)) elLvl.value = lvl;
    const mult = Number(elRar.value) || 1;
    const base = Math.round((50 * lvl * (1 + (lvl - 1) / 25)) / 10) * 10;
    elXp.textContent = fmtNum(xpFor(lvl, mult));
    elOr.textContent = fmtNum(orFor(lvl, mult)) + (orFor(lvl, mult) ? "" : "");
    elFormula.textContent = "опыт: (" + base + " × ×" + fmtNum(mult) + ") → " + fmtNum(xpFor(lvl, mult)) +
      "   •   ОР: " + (lvl < 10 ? "— (жемчуг с 10 ур.)" : lvl + " × ×" + fmtNum(mult) + " = " + fmtNum(orFor(lvl, mult)));
  }

  // ---------- блок 2: награда за бой ----------
  const elEncBody = document.getElementById("encBody");
  const elEncXp = document.getElementById("encTotalXp");
  const elEncOr = document.getElementById("encTotalOr");

  function readEnc() {
    const rows = [];
    if (!elEncBody) return rows;
    const trs = elEncBody.querySelectorAll("tr.enc-row");
    for (let i = 0; i < trs.length; i++) {
      const tr = trs[i];
      rows.push({
        kind: tr.querySelector(".enc-kind").value,
        level: Number(tr.querySelector(".enc-lvl").value) || 1,
        mult: Number(tr.querySelector(".enc-rar").value) || 1,
        qty: Math.max(1, Math.round(Number(tr.querySelector(".enc-qty").value) || 1))
      });
    }
    return rows;
  }

  function encRowHtml(e) {
    return '<tr class="enc-row">' +
      '<td style="min-width:96px"><select class="enc-kind">' + KINDS.map(function (k) {
        return '<option' + (e.kind === k ? " selected" : "") + '>' + k + '</option>';
      }).join("") + '</select></td>' +
      '<td style="width:84px"><input class="enc-lvl" type="number" min="1" max="100" value="' + (e.level || 1) + '"></td>' +
      '<td style="min-width:150px"><select class="enc-rar">' + rarOptionsHtml(e.mult || 1) + '</select></td>' +
      '<td style="width:70px"><input class="enc-qty" type="number" min="1" max="99" value="' + (e.qty || 1) + '"></td>' +
      '<td class="enc-xp" style="text-align:right"></td>' +
      '<td class="enc-or" style="text-align:right"></td>' +
      '<td style="width:34px"><button class="enc-del" type="button" title="Удалить">✕</button></td>' +
      '</tr>';
  }

  function addEncRow(e) {
    if (!elEncBody) return;
    const tr = document.createElement("tbody");
    tr.innerHTML = encRowHtml(e || {});
    while (tr.firstChild) elEncBody.appendChild(tr.firstChild);
  }

  function drawEnc() {
    if (!elEncBody) return;
    const rows = readEnc();
    let xp = 0, or = 0;
    const trs = elEncBody.querySelectorAll("tr.enc-row");
    rows.forEach(function (e, i) {
      const rxp = xpFor(e.level, e.mult) * e.qty;
      const ror = orFor(e.level, e.mult) * e.qty;
      xp += rxp; or += ror;
      trs[i].querySelector(".enc-xp").textContent = "+" + fmtNum(rxp);
      trs[i].querySelector(".enc-or").textContent = ror ? "+" + fmtNum(ror) : "—";
    });
    if (elEncXp) elEncXp.textContent = fmtNum(xp);
    if (elEncOr) elEncOr.textContent = fmtNum(or);
    saveEnc(rows);
  }

  // ---------- блок 3: таблица по уровням ----------
  const elTblMode = document.getElementById("tblMode");
  const elTblRange = document.getElementById("tblRange");
  const elTbl = document.getElementById("xpTable");

  function drawTable() {
    if (!elTbl) return;
    const mode = elTblMode ? elTblMode.value : "xp";
    const range = elTblRange ? elTblRange.value : "1-25";
    const parts = range.split("-");
    const a = Number(parts[0]) || 1, b = Number(parts[1]) || 25;
    let h = "<thead><tr><th>Уровень</th>";
    MULT_KEYS.forEach(function (m) { h += "<th>" + RAR_MULT[m] + "</th>"; });
    h += "</tr></thead><tbody>";
    for (let lvl = a; lvl <= b; lvl++) {
      h += "<tr><td>" + lvl + "</td>";
      MULT_KEYS.forEach(function (m) {
        const v = mode === "xp" ? xpFor(lvl, m) : orFor(lvl, m);
        h += "<td>" + (v === 0 ? "—" : fmtNum(v)) + "</td>";
      });
      h += "</tr>";
    }
    elTbl.innerHTML = h + "</tbody>";
  }

  // ---------- связь ----------
  function bind() {
    if (elLvl) { elLvl.addEventListener("input", drawSingle); elLvl.addEventListener("change", drawSingle); }
    if (elRar) elRar.addEventListener("change", drawSingle);
    const addBtn = document.getElementById("btnEncAdd");
    if (addBtn) addBtn.addEventListener("click", function () { addEncRow({ kind: "Зомби", level: 10, mult: 1, qty: 1 }); drawEnc(); });
    const clrBtn = document.getElementById("btnEncClear");
    if (clrBtn) clrBtn.addEventListener("click", function () {
      if (elEncBody) elEncBody.innerHTML = "";
      drawEnc();
    });
    if (elEncBody) elEncBody.addEventListener("input", drawEnc);
    if (elEncBody) elEncBody.addEventListener("change", drawEnc);
    if (elEncBody) elEncBody.addEventListener("click", function (ev) {
      const del = ev.target.closest ? ev.target.closest(".enc-del") : null;
      if (del) { const tr = del.closest("tr"); if (tr && tr.parentNode) tr.parentNode.removeChild(tr); drawEnc(); }
    });
    if (elTblMode) elTblMode.addEventListener("change", drawTable);
    if (elTblRange) elTblRange.addEventListener("change", drawTable);
  }

  function init() {
    if (elRar && !elRar.options.length) elRar.innerHTML = rarOptionsHtml(1);
    bind();
    // сохранённый список боя или одна строка-пример
    const saved = loadEnc();
    if (saved && saved.length) saved.forEach(addEncRow);
    else addEncRow({ kind: "Зомби", level: 10, mult: 1, qty: 1 });
    drawSingle();
    drawEnc();
    drawTable();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
