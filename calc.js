// calc.js — v10.4 (п.8): вкладка «🧮 Опыт/ОР» — лист-таблица как в Google Таблицах.
// Настоящий мини-движок: ячейки A1..J40, формулы «=…», диапазоны A1:B9, функции
// (СУММ/СРЗНАЧ/МИН/МАКС/ОКРУГЛ/ЕСЛИ/КОРЕНЬ/СТЕПЕНЬ/ОСТАТ…), ошибки #ОШИБКА/#ЦИКЛ.
// Игровые функции из гл. 15.3 (байт-в-байт с app.js и data.js):
//   =ОПЫТ(ур;"Редкий")  → опыт за противника: round((50·ур·(1+(ур-1)/25))/10)·10 × коэф
//   =ОР(ур;"Эпический") → Жемчуг Развития: ур × коэф (дробное НЕ округляется; ур.<10 → 0)
// Лист автосохраняется в localStorage (sr-calc-v1); пресеты: бой/группа/демо.
(function () {
  "use strict";

  const COLS = 10;   // A..J
  const ROWS = 40;   // 1..40
  const STORAGE_KEY = "sr-calc-v1";

  // Множители редкости (app.js «rarityMultiplier» + NPC_RARITY_COEFF из npc-core1.js):
  const RAR_MULT = {
    "обычный": 1, "обычная": 1,
    "необычный": 1.5, "необычная": 1.5,
    "редкий": 2.5, "редкая": 2.5,
    "эпический": 5, "эпическая": 5,
    "легендарный": 7.5, "легендарная": 7.5,
    "уникальный": 10, "уникальная": 10
  };

  // ── гейм-формулы (гл. 15.3) — точные копии app.js:288-289 и data.js:161-164 ──
  function xpFor(level, mult) {
    const base = Math.round((50 * level * (1 + (level - 1) / 25)) / 10) * 10;
    return Math.round((base * mult) / 10) * 10;
  }
  function orFor(level, mult) {
    if (level < 10) return 0; // жемчужина материализуется у существ 10+ уровня
    return level * mult;      // дробное НЕ округляется — накапливается на балансе
  }

  // ── служебное ──
  const EMPTY = { empty: true };
  const COL_LETTERS = "ABCDEFGHIJ";
  function colName(i) { return COL_LETTERS.charAt(i); }
  function allRefs() {
    const out = [];
    for (let r = 1; r <= ROWS; r++) for (let c = 0; c < COLS; c++) out.push(colName(c) + r);
    return out;
  }
  // Русские буквы-двойники → латиница (А1 → A1), но ТОЛЬКО для проверки ссылки:
  // «СУММ(» остаётся функцией, «С1» становится ссылкой C1.
  const CYR_MAP = { "А": "A", "В": "B", "С": "C", "Д": "D", "Е": "E", "Ф": "F", "Г": "G", "Н": "H", "И": "I", "К": "K", "М": "M", "О": "O", "Р": "P", "Т": "T", "Х": "X" };
  function deCyr(s) { return s.replace(/[А-ЯЁ]/g, function (ch) { return CYR_MAP[ch] || ch; }); }
  const REF_RE = /^[A-Ja-j]\d{1,2}$/;
  function normRef(name) {
    const m = deCyr(name).toUpperCase().match(/^([A-J])(\d{1,2})$/);
    if (!m) throw calcErr("не похоже на ячейку: «" + name + "»");
    const row = parseInt(m[2], 10);
    if (row < 1 || row > ROWS) throw calcErr("строка " + row + " за листом (максимум " + ROWS + ")");
    return m[1] + row;
  }
  function calcErr(msg) { const e = new Error(msg); e.calc = true; return e; }
  function cycleErr() { const e = calcErr("циклическая ссылка"); e.cycle = true; return e; }
  function isNumeric(s) { return /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s); }
  function fmtNum(v) {
    if (!isFinite(v)) return "#ЧИСЛО?";
    const r = Math.round(v * 100) / 100;
    if (Number.isInteger(r)) return String(r);
    return String(r).replace(".", ",");
  }

  // ── лексер ──
  const OPS2 = ["<=", ">=", "<>"];
  const OPS1 = ["+", "-", "*", "/", "^", "(", ")", ";", ",", ":", "<", ">", "="];
  function lex(src) {
    const toks = []; let i = 0;
    while (i < src.length) {
      const ch = src.charAt(i);
      if (ch === " " || ch === "\t" || ch === "\n") { i++; continue; }
      const rest = src.slice(i);
      let m = rest.match(/^(\d+(?:\.\d+)?|\.\d+)/);
      if (m) { toks.push({ t: "num", v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if (ch === '"') {
        const j = src.indexOf('"', i + 1);
        if (j === -1) throw calcErr("незакрытая кавычка");
        toks.push({ t: "str", v: src.slice(i + 1, j) }); i = j + 1; continue;
      }
      m = rest.match(/^[A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*/);
      if (m) { toks.push({ t: "id", v: m[0] }); i += m[0].length; continue; }
      let op = null;
      for (let k = 0; k < OPS2.length; k++) if (rest.indexOf(OPS2[k]) === 0) { op = OPS2[k]; break; }
      if (!op) for (let k = 0; k < OPS1.length; k++) if (OPS1[k] === ch) { op = OPS1[k]; break; }
      if (op) { toks.push({ t: "op", v: op }); i += op.length; continue; }
      throw calcErr("непонятный символ «" + ch + "»");
    }
    return toks;
  }

  // ── парсер (приоритеты: сравнения < + - < * / < ^ < унарный) ──
  const BINOP = {
    ">": { p: 1 }, "<": { p: 1 }, ">=": { p: 1 }, "<=": { p: 1 }, "<>": { p: 1 }, "=": { p: 1 },
    "+": { p: 2 }, "-": { p: 2 }, "*": { p: 3 }, "/": { p: 3 }, "^": { p: 4, right: true }
  };
  function parse(toks) {
    let p = 0;
    function peek() { return toks[p]; }
    function isOp(v) { return !!toks[p] && toks[p].t === "op" && toks[p].v === v; }
    function eat(v) { if (!isOp(v)) throw calcErr("ожидалось «" + v + "»"); p++; }
    function parseExpr(minPrec) {
      let left = parseUnary();
      for (;;) {
        const tk = peek();
        if (!tk || tk.t !== "op") break;
        const info = BINOP[tk.v];
        if (!info || info.p < minPrec) break;
        p++;
        const right = parseExpr(info.right ? info.p : info.p + 1);
        left = { k: "bin", op: tk.v, a: left, b: right };
      }
      return left;
    }
    function parseUnary() {
      if (isOp("-")) { p++; return { k: "neg", a: parseUnary() }; }
      if (isOp("+")) { p++; return parseUnary(); }
      return parseAtom();
    }
    function parseAtom() {
      const tk = peek();
      if (!tk) throw calcErr("формула оборвалась");
      if (tk.t === "num") { p++; return { k: "num", v: tk.v }; }
      if (tk.t === "str") { p++; return { k: "str", v: tk.v }; }
      if (isOp("(")) { p++; const e = parseExpr(1); eat(")"); return e; }
      if (tk.t === "id") {
        const name = tk.v;
        const nx = toks[p + 1];
        if (nx && nx.t === "op" && nx.v === "(") { // функция
          p += 2;
          const args = [];
          if (!isOp(")")) {
            for (;;) {
              args.push(parseExpr(1));
              if (isOp(";") || isOp(",")) { p++; continue; }
              break;
            }
          }
          eat(")");
          return { k: "fun", name: name.toUpperCase(), args: args };
        }
        if (REF_RE.test(deCyr(name))) {
          p++;
          if (isOp(":")) {
            p++;
            const t2 = peek();
            if (!t2 || t2.t !== "id" || !REF_RE.test(deCyr(t2.v))) throw calcErr("в диапазоне ожидалась ячейка после «:»");
            p++;
            return { k: "rng", a: normRef(name), b: normRef(t2.v) };
          }
          return { k: "ref", ref: normRef(name) };
        }
        // v10.4.1: редкость можно БЕЗ кавычек — «=ОР(12;Редкий)» работает
        // (известное слово редкости = строка; прочие имена — ошибка)
        if (name.toLowerCase() in RAR_MULT) { p++; return { k: "str", v: name }; }
        throw calcErr("неизвестное имя «" + name + "»");
      }
      throw calcErr("неожиданный символ в формуле");
    }
    const ast = parseExpr(1);
    if (p < toks.length) throw calcErr("лишние символы в конце формулы");
    return ast;
  }

  function forEachRef(node, fn) {
    const a = node.a.match(/^([A-J])(\d{1,2})$/), b = node.b.match(/^([A-J])(\d{1,2})$/);
    const c1 = COL_LETTERS.indexOf(a[1]), c2 = COL_LETTERS.indexOf(b[1]);
    const r1 = parseInt(a[2], 10), r2 = parseInt(b[2], 10);
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++)
      for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) fn(colName(c) + r);
  }

  // ── вычислитель ──
  function num(v, what) {
    if (typeof v !== "number" || !isFinite(v)) throw calcErr("ожидалось число" + (what ? " (" + what + ")" : ""));
    return v;
  }
  function flatVals(args, getter) {
    const out = [];
    for (let i = 0; i < args.length; i++) {
      const v = ev(args[i], getter);
      if (Array.isArray(v)) for (let j = 0; j < v.length; j++) out.push(v[j]);
      else out.push(v);
    }
    return out;
  }
  function numsOf(args, getter) {
    return flatVals(args, getter).filter(function (v) { return typeof v === "number" && isFinite(v); });
  }
  function multOf(argNode, getter, fname) {
    const v = ev(argNode, getter);
    if (typeof v === "number") {
      if (!(v > 0)) throw calcErr(fname + ": коэффициент должен быть больше 0");
      return v;
    }
    const key = String(v).trim().toLowerCase();
    if (!(key in RAR_MULT)) throw calcErr(fname + ": неизвестная редкость «" + v + "»");
    return RAR_MULT[key];
  }
  function lvlOf(argNode, getter, fname) {
    let v = Math.floor(num(ev(argNode, getter), fname + ": уровень"));
    if (v < 1) v = 1; if (v > 100) v = 100;
    return v;
  }

  const FUNCS = {
    "СУММ": function (a, g) { return numsOf(a, g).reduce(function (s, x) { return s + x; }, 0); },
    "SUM": function (a, g) { return FUNCS["СУММ"](a, g); },
    "СРЗНАЧ": function (a, g) { const n = numsOf(a, g); if (!n.length) throw calcErr("СРЗНАЧ: нет чисел"); return n.reduce(function (s, x) { return s + x; }, 0) / n.length; },
    "AVERAGE": function (a, g) { return FUNCS["СРЗНАЧ"](a, g); },
    "МИН": function (a, g) { const n = numsOf(a, g); return n.length ? Math.min.apply(null, n) : 0; },
    "MIN": function (a, g) { return FUNCS["МИН"](a, g); },
    "МАКС": function (a, g) { const n = numsOf(a, g); return n.length ? Math.max.apply(null, n) : 0; },
    "MAX": function (a, g) { return FUNCS["МАКС"](a, g); },
    "СЧЁТ": function (a, g) { return numsOf(a, g).length; },
    "COUNT": function (a, g) { return FUNCS["СЧЁТ"](a, g); },
    "СЧЁТАЗ": function (a, g) { return flatVals(a, g).filter(function (v) { return v !== ""; }).length; },
    "ПРОИЗВЕД": function (a, g) { const n = numsOf(a, g); return n.length ? n.reduce(function (s, x) { return s * x; }, 1) : 0; },
    "PRODUCT": function (a, g) { return FUNCS["ПРОИЗВЕД"](a, g); },
    "ОКРУГЛ": function (a, g) {
      const v = num(ev(a[0], g), "ОКРУГЛ");
      const n = a.length > 1 ? Math.floor(num(ev(a[1], g), "ОКРУГЛ: знаков")) : 0;
      const mul = Math.pow(10, n);
      return n >= 0 ? Math.round(v * mul) / mul : Math.round(v / mul) * mul;
    },
    "ROUND": function (a, g) { return FUNCS["ОКРУГЛ"](a, g); },
    "ОКРВНИЗ": function (a, g) { return Math.floor(num(ev(a[0], g), "ОКРВНИЗ")); },
    "FLOOR": function (a, g) { return FUNCS["ОКРВНИЗ"](a, g); },
    "ОКРВВЕРХ": function (a, g) { return Math.ceil(num(ev(a[0], g), "ОКРВВЕРХ")); },
    "CEIL": function (a, g) { return FUNCS["ОКРВВЕРХ"](a, g); },
    "ЦЕЛОЕ": function (a, g) { return Math.floor(num(ev(a[0], g), "ЦЕЛОЕ")); },
    "INT": function (a, g) { return FUNCS["ЦЕЛОЕ"](a, g); },
    "ABS": function (a, g) { return Math.abs(num(ev(a[0], g), "ABS")); },
    "КОРЕНЬ": function (a, g) { const v = num(ev(a[0], g), "КОРЕНЬ"); if (v < 0) throw calcErr("КОРЕНЬ от отрицательного"); return Math.sqrt(v); },
    "SQRT": function (a, g) { return FUNCS["КОРЕНЬ"](a, g); },
    "СТЕПЕНЬ": function (a, g) { return Math.pow(num(ev(a[0], g), "СТЕПЕНЬ"), num(ev(a[1], g), "СТЕПЕНЬ")); },
    "POW": function (a, g) { return FUNCS["СТЕПЕНЬ"](a, g); },
    "ОСТАТ": function (a, g) {
      const x = num(ev(a[0], g), "ОСТАТ"), y = num(ev(a[1], g), "ОСТАТ");
      if (y === 0) throw calcErr("ОСТАТ: деление на 0");
      return x - y * Math.floor(x / y);
    },
    "MOD": function (a, g) { return FUNCS["ОСТАТ"](a, g); },
    "ЕСЛИ": function (a, g) { // ленивая: вычисляется только выбранная ветка
      const c = ev(a[0], g);
      const truthy = (typeof c === "number") ? c !== 0 : String(c) !== "";
      if (truthy) return a.length > 1 ? ev(a[1], g) : true;
      return a.length > 2 ? ev(a[2], g) : false;
    },
    "IF": function (a, g) { return FUNCS["ЕСЛИ"](a, g); },
    "ОПЫТ": function (a, g) { if (a.length < 2) throw calcErr("ОПЫТ(ур; редкость)"); return xpFor(lvlOf(a[0], g, "ОПЫТ"), multOf(a[1], g, "ОПЫТ")); },
    "XP": function (a, g) { return FUNCS["ОПЫТ"](a, g); },
    "ОР": function (a, g) { if (a.length < 2) throw calcErr("ОР(ур; редкость)"); return orFor(lvlOf(a[0], g, "ОР"), multOf(a[1], g, "ОР")); },
    "ЖЕМЧУГ": function (a, g) { return FUNCS["ОР"](a, g); },
    "PEARL": function (a, g) { return FUNCS["ОР"](a, g); }
  };

  function ev(node, getter) {
    switch (node.k) {
      case "num": return node.v;
      case "str": return node.v;
      case "ref": {
        const m = getter(node.ref);
        return m.empty ? 0 : m.v;
      }
      case "rng": {
        const out = [];
        forEachRef(node, function (r) {
          const m = getter(r);
          if (!m.empty) out.push(m.v);
        });
        return out;
      }
      case "neg": return -num(ev(node.a, getter), "унарный минус");
      case "bin": {
        const a = ev(node.a, getter), b = ev(node.b, getter);
        switch (node.op) {
          case "+": return num(a) + num(b);
          case "-": return num(a) - num(b);
          case "*": return num(a) * num(b);
          case "/": if (num(b) === 0) throw calcErr("деление на 0"); return num(a) / num(b);
          case "^": return Math.pow(num(a), num(b));
          case "=": return (typeof a === "number" && typeof b === "number") ? a === b : String(a).toLowerCase() === String(b).toLowerCase();
          case "<>": return (typeof a === "number" && typeof b === "number") ? a !== b : String(a).toLowerCase() !== String(b).toLowerCase();
          case ">": return num(a) > num(b);
          case "<": return num(a) < num(b);
          case ">=": return num(a) >= num(b);
          case "<=": return num(a) <= num(b);
        }
        throw calcErr("неизвестная операция «" + node.op + "»");
      }
      case "fun": {
        const f = FUNCS[node.name];
        if (!f) throw calcErr("нет функции «" + node.name + "»");
        return f(node.args, getter);
      }
    }
    throw calcErr("битый узел формулы");
  }

  function evalFormula(src, getter) {
    return ev(parse(lex(src)), getter);
  }

  // ── полный пересчёт листа: display/numeric/errors для отрисовки и тестов ──
  function evaluateSheet(cells) {
    const memo = Object.create(null), visiting = Object.create(null);
    const display = {}, numeric = {}, errors = {};
    function getter(ref) {
      if (ref in memo) {
        const m = memo[ref];
        if (m.__err) throw m.__err;
        return m;
      }
      if (ref in visiting) throw cycleErr();
      visiting[ref] = 1;
      const raw = String((cells && cells[ref]) || "").trim();
      let m;
      if (raw === "") m = { empty: true, v: EMPTY };
      else if (raw.charAt(0) === "=") {
        try { m = { empty: false, v: evalFormula(raw.slice(1), getter), f: raw.slice(1) }; }
        catch (e) { m = { __err: e, empty: false, v: (e && e.cycle) ? "#ЦИКЛ" : "#ОШИБКА" }; }
      }
      else if (isNumeric(raw)) m = { empty: false, v: parseFloat(raw) };
      else m = { empty: false, v: raw };
      delete visiting[ref];
      memo[ref] = m;
      if (m.__err) throw m.__err;
      return m;
    }
    allRefs().forEach(function (ref) {
      let m;
      try { m = getter(ref); }
      catch (e) { m = memo[ref] || { __err: e, empty: false, v: "#ОШИБКА" }; }
      if (m.__err) { display[ref] = m.v; errors[ref] = true; return; }
      if (m.empty) { display[ref] = ""; return; }
      if (typeof m.v === "number") { display[ref] = fmtNum(m.v); numeric[ref] = true; return; }
      display[ref] = String(m.v);
    });
    return { display: display, numeric: numeric, errors: errors };
  }

  // ── пресеты листов ──
  function encBlock() {
    return {
      "A1": "⚔ НАГРАДА ЗА БОЙ",
      "A3": "Противник", "B3": "Ур.", "C3": "Редкость", "D3": "Опыт", "E3": "ОР",
      "A4": "Зомби типа P", "B4": "12", "C4": "Обычный", "D4": "=ОПЫТ(B4;C4)", "E4": "=ОР(B4;C4)",
      "A5": "Волк", "B5": "9", "C5": "Необычный", "D5": "=ОПЫТ(B5;C5)", "E5": "=ОР(B5;C5)",
      "A6": "Магический NPC", "B6": "15", "C6": "Редкий", "D6": "=ОПЫТ(B6;C6)", "E6": "=ОР(B6;C6)",
      "A7": "Итого", "D7": "=СУММ(D4:D6)", "E7": "=СУММ(E4:E6)",
      "A8": "Персонажей в группе", "B8": "4",
      "A9": "Опыт на каждого", "D9": "=ОКРУГЛ(D7/B8)",
      "A10": "ОР на каждого (дробное не округляется)", "E10": "=E7/B8"
    };
  }
  function rosterBlock(base) {
    const r = base || 12;
    const c = {};
    c["A" + r] = "👥 ГРУППА — баланс ОР";
    c["A" + (r + 1)] = "Имя"; c["B" + (r + 1)] = "Ур."; c["C" + (r + 1)] = "ОР всего"; c["D" + (r + 1)] = "Потрачено"; c["E" + (r + 1)] = "Доступно";
    c["A" + (r + 2)] = "Аня"; c["B" + (r + 2)] = "14"; c["C" + (r + 2)] = "35"; c["D" + (r + 2)] = "12"; c["E" + (r + 2)] = "=C" + (r + 2) + "-D" + (r + 2);
    c["A" + (r + 3)] = "Борис"; c["B" + (r + 3)] = "12"; c["C" + (r + 3)] = "18"; c["D" + (r + 3)] = "5"; c["E" + (r + 3)] = "=C" + (r + 3) + "-D" + (r + 3);
    c["A" + (r + 4)] = "Вера"; c["B" + (r + 4)] = "15"; c["C" + (r + 4)] = "37.5"; c["D" + (r + 4)] = "0"; c["E" + (r + 4)] = "=C" + (r + 4) + "-D" + (r + 4);
    const last = r + 5;
    c["A" + last] = "Всего";
    c["C" + last] = "=СУММ(C" + (r + 2) + ":C" + (r + 4) + ")";
    c["D" + last] = "=СУММ(D" + (r + 2) + ":D" + (r + 4) + ")";
    c["E" + last] = "=СУММ(E" + (r + 2) + ":E" + (r + 4) + ")";
    return c;
  }
  const PRESETS = {
    demo: Object.assign(encBlock(), rosterBlock(12)),
    encounter: encBlock(),
    roster: rosterBlock(3),
    blank: {}
  };

  // ── хранение ──
  function loadSheet() {
    try {
      if (typeof localStorage === "undefined") return null;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return (data && typeof data.cells === "object" && data.cells) ? data.cells : null;
    } catch (e) { return null; }
  }
  function saveSheet(cells) {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, cells: cells }));
    } catch (e) { /* переполнение/приватный режим — молча */ }
  }

  // ── UI: сетка + редактирование (только в браузере) ──
  function initUI() {
    if (typeof document === "undefined") return;
    const grid = document.getElementById("calcGrid");
    if (!grid || grid.dataset.init) return;
    grid.dataset.init = "1";

    let cells = loadSheet();
    let fresh = false;
    if (!cells) { cells = Object.assign({}, PRESETS.demo); fresh = true; }

    // каркас таблицы
    let head = '<tr><th class="corner"></th>';
    for (let c = 0; c < COLS; c++) head += '<th class="colh">' + colName(c) + "</th>";
    head += "</tr>";
    let body = "";
    for (let r = 1; r <= ROWS; r++) {
      body += '<tr><th class="rownum">' + r + "</th>";
      for (let c = 0; c < COLS; c++) {
        const ref = colName(c) + r;
        body += '<td class="cell" data-ref="' + ref + '"><span class="cv"></span><input class="ce" type="text" autocomplete="off" spellcheck="false"></td>';
      }
      body += "</tr>";
    }
    grid.innerHTML = "<thead>" + head + "</thead><tbody>" + body + "</tbody>";

    const inputs = {};
    grid.querySelectorAll("td.cell").forEach(function (td) {
      inputs[td.dataset.ref] = { td: td, cv: td.querySelector(".cv"), ce: td.querySelector(".ce") };
    });
    const infoEl = document.getElementById("calcInfo");
    const statusEl = document.getElementById("calcStatus");

    function setStatus(msg) { if (statusEl) statusEl.textContent = msg; }
    function setInfo(msg) { if (infoEl) infoEl.textContent = msg; }

    function render() {
      const res = evaluateSheet(cells);
      for (const ref in inputs) {
        const u = inputs[ref];
        u.cv.textContent = res.display[ref] || "";
        u.td.classList.toggle("err", !!res.errors[ref]);
        u.td.classList.toggle("num", !!res.numeric[ref]);
      }
      return res;
    }
    function persist(msg) { saveSheet(cells); if (msg) setStatus(msg); }

    let cur = null; // { ref, td, ce }
    function startEdit(ref) {
      if (cur) commit();
      const u = inputs[ref];
      if (!u) return;
      cur = { ref: ref, td: u.td, ce: u.ce };
      u.td.classList.add("edit");
      u.ce.value = String(cells[ref] || "");
      setInfo(ref + ": " + (String(cells[ref] || "") || "пусто"));
      try { u.ce.focus(); u.ce.select(); } catch (e) { /* ок */ }
    }
    function stopEdit() {
      if (!cur) return;
      cur.td.classList.remove("edit");
      cur = null;
    }
    function commit() {
      if (!cur) return;
      const ref = cur.ref, val = cur.ce.value.trim();
      if (val === "") delete cells[ref]; else cells[ref] = val;
      stopEdit();
      const res = render();
      persist("💾 " + ref + " → " + (res.display[ref] || "пусто"));
      setInfo(ref + ": " + (String(cells[ref] || "") || "пусто") + " → " + (res.display[ref] || "пусто"));
    }
    function moveRef(ref, dc, dr) {
      const m = ref.match(/^([A-J])(\d{1,2})$/);
      const c = COL_LETTERS.indexOf(m[1]) + dc, r = parseInt(m[2], 10) + dr;
      if (c < 0 || c >= COLS || r < 1 || r > ROWS) return null;
      return colName(c) + r;
    }

    grid.addEventListener("click", function (e) {
      const td = e.target.closest("td.cell");
      if (!td) return;
      if (cur && cur.td === td) return;
      startEdit(td.dataset.ref);
    });
    grid.addEventListener("focusout", function (e) {
      if (cur && cur.ce === e.target) commit();
    });
    grid.addEventListener("keydown", function (e) {
      if (!cur || e.target !== cur.ce) return;
      if (e.key === "Enter") { e.preventDefault(); const m = cur; commit(); const n = moveRef(m.ref, 0, 1); if (n) startEdit(n); }
      else if (e.key === "Tab") { e.preventDefault(); const m = cur; commit(); const n = moveRef(m.ref, e.shiftKey ? -1 : 1, 0); if (n) startEdit(n); }
      else if (e.key === "Escape") { stopEdit(); setInfo("—"); }
    });

    // пресеты и очистка
    function applyPreset(name, label) {
      stopEdit();
      cells = Object.assign({}, PRESETS[name] || {});
      render();
      persist("📋 " + label + " — лист заменён");
      setInfo("—");
    }
    const bind = function (id, name, label) {
      const b = document.getElementById(id);
      if (b) b.addEventListener("click", function () { applyPreset(name, label); });
    };
    bind("btnCalcDemo", "demo", "Демо-лист");
    bind("btnCalcEncounter", "encounter", "Награда за бой");
    bind("btnCalcRoster", "roster", "Группа");
    const clearBtn = document.getElementById("btnCalcClear");
    if (clearBtn) clearBtn.addEventListener("click", function () { applyPreset("blank", "Лист очищен"); });

    render();
    if (fresh) saveSheet(cells);
    setStatus(fresh ? "Открыт демо-лист — правьте ячейки, всё сохраняется само" : "💾 Лист загружен из сохранения");
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initUI);
    else initUI();
  }

  // ── экспорт для тестов (test_site.js) и отладки ──
  globalThis.CALC = {
    COLS: COLS, ROWS: ROWS, RAR_MULT: RAR_MULT,
    xpFor: xpFor, orFor: orFor,
    evalFormula: evalFormula,
    evaluateSheet: evaluateSheet,
    presets: PRESETS,
    fmtNum: fmtNum,
    normRef: normRef,
    loadSheet: loadSheet, saveSheet: saveSheet,
    initUI: initUI
  };
})();
