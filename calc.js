// calc.js — v10.7: вкладка «🧮 Опыт/ОР» — единый расчёт награды за бой.
// Правки хозяина (v10.7): (1) слева и справа была одна и та же расчётная графа —
// оставлен ОДИН блок «Награда за бой»; (2) добавлена зависимость от РАЗНИЦЫ
// УРОВНЕЙ (враг − средний уровень группы): множитель опыта и ОР по полосам
// (см. DIFF_BANDS); (3) возвращена ВЫДАЧА ЛУТА — кнопка «Выдать лут» роллит
// предметы из 951-базы на уровень каждого противника (как в таблице);
// (4) возвращён «Баланс ОР группы» (имя / уровень / ОР всего / потрачено →
// доступно) и «на каждого» при дележе. Гейм-формулы гл. 15.3 — байт-в-байт:
// опыт round((50·ур·(1+(ур-1)/25))/10)·10 × коэф; ОР = ур × коэф (дробное
// НЕ округляется; ур.<10 → 0). Список боя и роспись группы сохраняются (sr-calc-v3).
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

  // ── зависимость от разницы уровней (правка хозяина v10.7) ──
  // d = уровень врага − средний уровень группы.
  //   d ≥ +5   — противник сильно старше: ×2
  //   +1…+4    — старше:                  ×1,5
  //   −2…0     — ровня:                   ×1
  //   −5…−3    — младше:                  ×0,5
  //   d ≤ −6   — слишком слабый, опыта нет: ×0
  const DIFF_BANDS = [
    { min: 5, mult: 2 },
    { min: 1, mult: 1.5 },
    { min: -2, mult: 1 },
    { min: -5, mult: 0.5 },
    { min: -Infinity, mult: 0 }
  ];
  function diffMult(d) {
    for (let i = 0; i < DIFF_BANDS.length; i++) if (d >= DIFF_BANDS[i].min) return DIFF_BANDS[i].mult;
    return 1;
  }

  // итог по списку боя: [{level, mult, qty}], partyLevel — средний уровень группы
  function encounterTotal(list, partyLevel) {
    const pl = Math.max(1, Math.min(100, Math.round(Number(partyLevel) || 1)));
    let xp = 0, or = 0;
    (list || []).forEach(function (e) {
      const lvl = Math.max(1, Math.round(Number(e && e.level) || 1));
      const q = Math.max(0, Math.round(Number(e && e.qty) || 0));
      const m = diffMult(lvl - pl);
      xp += Math.round((xpFor(lvl, Number(e.mult) || 1) * q * m) / 10) * 10;
      or += orFor(lvl, Number(e.mult) || 1) * q * m;
    });
    return { xp: xp, or: Math.round(or * 10) / 10 };
  }

  // ── выдача лута: 1–2 предмета из 951-базы на уровень противника ──
  function rollLootForEnemy(level) {
    const out = [];
    if (typeof globalThis.ITEMS_ROLL_WEB !== "function") return out;
    const lvl = Math.max(1, Math.min(100, Math.round(Number(level) || 1)));
    const n = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      try {
        const d = globalThis.ITEMS_ROLL_WEB({ level: lvl, rarity: "Случайная", count: 1 });
        if (d && d.items && d.items[0]) out.push(d.items[0]);
      } catch (eL) {}
    }
    return out;
  }

  globalThis.CALC = {
    xpFor: xpFor, orFor: orFor, fmtNum: fmtNum, RAR_MULT: RAR_MULT,
    DIFF_BANDS: DIFF_BANDS, diffMult: diffMult,
    encounterTotal: encounterTotal, rollLootForEnemy: rollLootForEnemy
  };

  // ─────────────────────────── UI ───────────────────────────
  if (typeof document === "undefined" || !document.getElementById) return;

  const STORAGE = "sr-calc-v3";
  const KINDS = ["Зомби", "Животное", "NPC"];

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE);
      if (!raw) return null;
      const st = JSON.parse(raw);
      return st && typeof st === "object" ? st : null;
    } catch (e) { return null; }
  }
  function saveState() {
    try {
      localStorage.setItem(STORAGE, JSON.stringify({
        party: elParty ? elParty.value : "10",
        chars: elChars ? elChars.value : "4",
        enc: readEnc(),
        roster: readRoster()
      }));
    } catch (e) {}
  }

  function rarOptionsHtml(sel) {
    return MULT_KEYS.map(function (m) {
      return '<option value="' + m + '"' + (Number(sel) === m ? " selected" : "") + '>' + RAR_MULT[m] + ' (×' + fmtNum(m) + ')</option>';
    }).join("");
  }

  // ── блок «Награда за бой» ──
  const elParty = document.getElementById("partyLvl");
  const elChars = document.getElementById("charCount");
  const elEncBody = document.getElementById("encBody");
  const elEncXp = document.getElementById("encTotalXp");
  const elEncOr = document.getElementById("encTotalOr");
  const elEachXp = document.getElementById("eachXp");
  const elEachOr = document.getElementById("eachOr");
  const elLoot = document.getElementById("lootBox");
  const elLootStatus = document.getElementById("lootStatus");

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
      '<td style="min-width:100px"><select class="enc-kind">' + KINDS.map(function (k) {
        return '<option' + (e.kind === k ? " selected" : "") + '>' + k + '</option>';
      }).join("") + '</select></td>' +
      '<td style="width:96px"><input class="enc-lvl" type="number" min="1" max="100" value="' + (e.level || 1) + '"></td>' +
      '<td style="min-width:150px"><select class="enc-rar">' + rarOptionsHtml(e.mult || 1) + '</select></td>' +
      '<td style="width:84px"><input class="enc-qty" type="number" min="1" max="99" value="' + (e.qty || 1) + '"></td>' +
      '<td class="enc-diff" style="text-align:center"></td>' +
      '<td class="enc-mult" style="text-align:center"></td>' +
      '<td class="enc-xp" style="text-align:right"></td>' +
      '<td class="enc-or" style="text-align:right"></td>' +
      '<td style="width:34px"><button class="enc-del" type="button" title="Удалить">✕</button></td>' +
      '</tr>';
  }

  function addEncRow(e) {
    if (!elEncBody) return;
    const tb = document.createElement("tbody");
    tb.innerHTML = encRowHtml(e || {});
    while (tb.firstChild) elEncBody.appendChild(tb.firstChild);
  }

  function drawEnc() {
    if (!elEncBody) return;
    const party = Math.max(1, Math.min(100, Math.round(Number(elParty && elParty.value) || 1)));
    const chars = Math.max(1, Math.round(Number(elChars && elChars.value) || 1));
    const rows = readEnc();
    const trs = elEncBody.querySelectorAll("tr.enc-row");
    rows.forEach(function (e, i) {
      const d = e.level - party;
      const m = diffMult(d);
      const rxp = Math.round((xpFor(e.level, e.mult) * e.qty * m) / 10) * 10;
      const ror = Math.round(orFor(e.level, e.mult) * e.qty * m * 10) / 10;
      const tr = trs[i];
      tr.querySelector(".enc-diff").textContent = (d > 0 ? "+" : "") + d;
      tr.querySelector(".enc-mult").textContent = "×" + fmtNum(m);
      tr.querySelector(".enc-xp").textContent = rxp ? "+" + fmtNum(rxp) : "—";
      tr.querySelector(".enc-or").textContent = ror ? "+" + fmtNum(ror) : "—";
    });
    const tot = encounterTotal(rows, party);
    if (elEncXp) elEncXp.textContent = fmtNum(tot.xp);
    if (elEncOr) elEncOr.textContent = fmtNum(tot.or);
    if (elEachXp) elEachXp.textContent = fmtNum(Math.round(tot.xp / chars / 10) * 10);
    if (elEachOr) elEachOr.textContent = fmtNum(Math.round((tot.or / chars) * 10) / 10);
    saveState();
  }

  // ── выдача лута ──
  function giveLoot() {
    if (!elLoot) return;
    const rows = readEnc();
    if (!rows.length) { if (elLootStatus) elLootStatus.textContent = "Добавьте противников в список боя."; return; }
    let html = "", n = 0;
    rows.forEach(function (e) {
      for (let q = 0; q < e.qty; q++) {
        const items = rollLootForEnemy(e.level);
        items.forEach(function (it) {
          n++;
          html += '<div class="loot-item"><div class="loot-src">' + e.kind + ' ур. ' + e.level + '</div>' +
            (typeof globalThis.ITEMS_RENDER_CARD === "function" ? globalThis.ITEMS_RENDER_CARD(it) : "") + '</div>';
        });
      }
    });
    elLoot.innerHTML = html;
    if (elLootStatus) elLootStatus.textContent = n ? "Выдано предметов: " + n : "Система не выдала ни одного предмета." ;
    saveState();
  }

  // ── блок «Баланс ОР группы» ──
  const elRoster = document.getElementById("rosterBody");
  const elRosterTotals = document.getElementById("rosterTotals");

  function readRoster() {
    const rows = [];
    if (!elRoster) return rows;
    const trs = elRoster.querySelectorAll("tr.roster-row");
    for (let i = 0; i < trs.length; i++) {
      const tr = trs[i];
      rows.push({
        name: tr.querySelector(".ro-name").value,
        level: Number(tr.querySelector(".ro-lvl").value) || 1,
        total: Number(tr.querySelector(".ro-total").value) || 0,
        spent: Number(tr.querySelector(".ro-spent").value) || 0
      });
    }
    return rows;
  }
  function rosterRowHtml(r) {
    return '<tr class="roster-row">' +
      '<td style="min-width:120px"><input class="ro-name" type="text" value="' + String(r && r.name || "").replace(/"/g, "&quot;") + '" placeholder="Имя"></td>' +
      '<td style="width:84px"><input class="ro-lvl" type="number" min="1" max="100" value="' + ((r && r.level) || 1) + '"></td>' +
      '<td style="width:110px"><input class="ro-total" type="number" min="0" step="0.5" value="' + ((r && r.total) || 0) + '"></td>' +
      '<td style="width:110px"><input class="ro-spent" type="number" min="0" step="0.5" value="' + ((r && r.spent) || 0) + '"></td>' +
      '<td class="ro-avail" style="text-align:right"></td>' +
      '<td style="width:34px"><button class="enc-del ro-del" type="button" title="Удалить">✕</button></td>' +
      '</tr>';
  }
  function addRosterRow(r) {
    if (!elRoster) return;
    const tb = document.createElement("tbody");
    tb.innerHTML = rosterRowHtml(r || {});
    while (tb.firstChild) elRoster.appendChild(tb.firstChild);
  }
  function drawRoster() {
    if (!elRoster) return;
    const rows = readRoster();
    const trs = elRoster.querySelectorAll("tr.roster-row");
    let tot = 0, spent = 0;
    rows.forEach(function (r, i) {
      const avail = Math.round((r.total - r.spent) * 10) / 10;
      tot += r.total; spent += r.spent;
      trs[i].querySelector(".ro-avail").textContent = fmtNum(avail);
    });
    if (elRosterTotals) elRosterTotals.textContent = "Всего ОР: " + fmtNum(tot) + " • потрачено: " + fmtNum(spent) + " • доступно: " + fmtNum(tot - spent);
    saveState();
  }

  // ── блок «Таблица по уровням» ──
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

  // ── связь ──
  function bind() {
    if (elParty) elParty.addEventListener("input", drawEnc);
    if (elParty) elParty.addEventListener("change", drawEnc);
    if (elChars) elChars.addEventListener("input", drawEnc);
    if (elChars) elChars.addEventListener("change", drawEnc);
    const addBtn = document.getElementById("btnEncAdd");
    if (addBtn) addBtn.addEventListener("click", function () { addEncRow({ kind: "Зомби", level: 10, mult: 1, qty: 1 }); drawEnc(); });
    const clrBtn = document.getElementById("btnEncClear");
    if (clrBtn) clrBtn.addEventListener("click", function () {
      if (elEncBody) elEncBody.innerHTML = "";
      if (elLoot) elLoot.innerHTML = "";
      if (elLootStatus) elLootStatus.textContent = "";
      drawEnc();
    });
    if (elEncBody) elEncBody.addEventListener("input", drawEnc);
    if (elEncBody) elEncBody.addEventListener("change", drawEnc);
    if (elEncBody) elEncBody.addEventListener("click", function (ev) {
      const del = ev.target.closest ? ev.target.closest(".enc-del") : null;
      if (del) { const tr = del.closest("tr"); if (tr && tr.parentNode) tr.parentNode.removeChild(tr); drawEnc(); }
    });
    const lootBtn = document.getElementById("btnLoot");
    if (lootBtn) lootBtn.addEventListener("click", giveLoot);
    const addR = document.getElementById("btnRosterAdd");
    if (addR) addR.addEventListener("click", function () { addRosterRow({ name: "", level: 10, total: 0, spent: 0 }); drawRoster(); });
    if (elRoster) elRoster.addEventListener("input", drawRoster);
    if (elRoster) elRoster.addEventListener("click", function (ev) {
      const del = ev.target.closest ? ev.target.closest(".ro-del") : null;
      if (del) { const tr = del.closest("tr"); if (tr && tr.parentNode) tr.parentNode.removeChild(tr); drawRoster(); }
    });
    if (elTblMode) elTblMode.addEventListener("change", drawTable);
    if (elTblRange) elTblRange.addEventListener("change", drawTable);
  }

  function init() {
    bind();
    const st = loadState();
    if (elParty) elParty.value = (st && st.party) || "10";
    if (elChars) elChars.value = (st && st.chars) || "4";
    const enc = (st && Array.isArray(st.enc) && st.enc.length) ? st.enc : [{ kind: "Зомби", level: 10, mult: 1, qty: 1 }];
    enc.forEach(addEncRow);
    const ros = (st && Array.isArray(st.roster) && st.roster.length) ? st.roster : [];
    ros.forEach(addRosterRow);
    drawEnc();
    drawRoster();
    drawTable();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
