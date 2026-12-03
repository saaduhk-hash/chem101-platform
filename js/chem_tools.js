/**
 * CHEM 101 — Pro Chemistry Tools Module
 * 1. Instant Molar Mass Calculator & Recursive Formula Parser (parentheses, brackets, hydrates + self-tests)
 * 2. Compact Draggable Scientific Calculator (safe recursive-descent math parser, EE, log, ln, sqrt, ^, chem constants)
 * 3. Smart Non-Spoiler Hint Engine (programmatically extracts formula/concept without leaking the answer or touching data)
 */
(function () {
  "use strict";

  const ELEMENTS = window.CHEM101_ELEMENTS || [];
  const SYMBOL_MAP = {};
  ELEMENTS.forEach(el => {
    // el = [z, sym, name, mass, row, col, cat]
    SYMBOL_MAP[el[1]] = {
      z: el[0],
      sym: el[1],
      name: el[2],
      mass: Number(el[3])
    };
  });

  // =========================================================================
  // 1. INSTANT MOLAR MASS PARSER & CALCULATOR
  // =========================================================================
  const SUBSCRIPT_DIGITS = {
    "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4",
    "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9"
  };

  function normalizeFormulaInput(raw) {
    if (!raw) return "";
    let s = String(raw).trim();
    // Convert Unicode subscript digits to ASCII digits
    s = s.replace(/[₀₁₂₃₄₅₆₇₈₉]/g, ch => SUBSCRIPT_DIGITS[ch] || ch);
    // Strip trailing ionic charge notations like ^2-, ^3+, 2+, 3- at end if separated
    s = s.replace(/\^[0-9+-]+$/g, "");
    // Remove whitespace
    s = s.replace(/\s+/g, "");
    return s;
  }

  /**
   * Splits hydrate/adduct formulas such as:
   * - "CuSO4·5H2O", "CuSO4•5H2O", "CuSO4*5H2O", "CuSO4.5H2O", "CaSO4·0.5H2O"
   */
  function splitHydrateSegments(formula) {
    // First normalize middle dots, bullets, asterisks to '·'
    let s = formula.replace(/[•∙*]/g, "·");
    // Convert '.' to '·' ONLY when it acts as a hydrate separator:
    // e.g. followed by optional integer + uppercase letter/open bracket, NOT when preceded by a single leading '0' like "0.5H2O"
    // Wait: in "CuSO4.5H2O", before '.' is '4' (part of SO4 subscript) and after '.' is '5H2O'!
    // Whereas in "0.5H2O", before '.' is only digits from the start of the segment!
    const partsByMidDot = s.split("·");
    const finalSegments = [];
    for (let p of partsByMidDot) {
      if (!p) continue;
      // Check if p has an internal hydrate dot after an element/closing-bracket+subscript, e.g. CuSO4.5H2O or Na2CO3.10H2O
      const dotMatch = p.match(/^([A-Za-z0-9()\[\]]*?[A-Za-z)\]]\d*)\.(\d*(?:\.\d+)?[A-Z(\[][A-Za-z0-9()\[\].]*)$/);
      if (dotMatch) {
        finalSegments.push(dotMatch[1]);
        // Recursively split remainder in case of multiple dots
        finalSegments.push(...splitHydrateSegments(dotMatch[2]));
      } else {
        finalSegments.push(p);
      }
    }
    return finalSegments;
  }

  /**
   * Parses a single non-hydrate segment (e.g. "5H2O", "Ca(OH)2", "[Co(NH3)6]Cl3")
   * Returns { counts: Map<sym, number> } or { error: string }
   */
  function parseSingleSegment(seg) {
    let i = 0;
    const n = seg.length;

    // Optional leading stoichiometric multiplier (e.g., "5" in "5H2O" or "0.5" in "0.5H2O")
    let leadingCoeff = 1;
    const leadMatch = seg.match(/^(\d+(?:\.\d+)?)/);
    if (leadMatch) {
      leadingCoeff = parseFloat(leadMatch[1]);
      if (!(leadingCoeff > 0)) {
        return { error: `معامل غير صالح في بداية الصيغة (${leadMatch[1]})` };
      }
      i = leadMatch[1].length;
      if (i >= n) {
        return { error: "الرجاء إدخال رمز عنصر كيميائي مع الرقم" };
      }
    }

    const stack = [{ map: new Map(), openChar: null }];

    function readNumber() {
      const start = i;
      while (i < n && ((seg[i] >= "0" && seg[i] <= "9") || seg[i] === ".")) {
        i++;
      }
      if (i === start) return 1;
      const val = parseFloat(seg.slice(start, i));
      return isNaN(val) ? NaN : val;
    }

    while (i < n) {
      const ch = seg[i];
      if (ch === "(" || ch === "[") {
        stack.push({ map: new Map(), openChar: ch });
        i++;
      } else if (ch === ")" || ch === "]") {
        if (stack.length <= 1) {
          return { error: `قوس إغلاق غير متطابق '${ch}' في الصيغة` };
        }
        const top = stack.pop();
        const expectedOpen = ch === ")" ? "(" : "[";
        if (top.openChar !== expectedOpen) {
          return { error: `عدم تطابق الأقواس بين '${top.openChar}' و '${ch}'` };
        }
        if (top.map.size === 0) {
          return { error: "توجد أقواس فارغة داخل الصيغة" };
        }
        i++;
        const mult = readNumber();
        if (isNaN(mult) || mult <= 0) {
          return { error: "رقم مضاعف غير صالح بعد القوس" };
        }
        const parentMap = stack[stack.length - 1].map;
        top.map.forEach((cnt, sym) => {
          parentMap.set(sym, (parentMap.get(sym) || 0) + cnt * mult);
        });
      } else if (ch >= "A" && ch <= "Z") {
        let sym = ch;
        i++;
        while (i < n && seg[i] >= "a" && seg[i] <= "z") {
          sym += seg[i];
          i++;
        }
        if (!SYMBOL_MAP[sym]) {
          return { error: `العنصر '${sym}' غير موجود في الجدول الدوري (تحقق من الأحرف الكبيرة/الصغيرة مثل Co مقابل CO)` };
        }
        const mult = readNumber();
        if (isNaN(mult) || mult <= 0) {
          return { error: `عدد ذرات غير صالح للعنصر ${sym}` };
        }
        const curMap = stack[stack.length - 1].map;
        curMap.set(sym, (curMap.get(sym) || 0) + mult);
      } else {
        return { error: `رمز غير معروف '${ch}' في الصيغة الكيميائية` };
      }
    }

    if (stack.length !== 1) {
      const unclosed = stack[stack.length - 1].openChar;
      return { error: `يوجد قوس مفتوح '${unclosed}' لم يتم إغلاقه` };
    }

    const result = new Map();
    stack[0].map.forEach((cnt, sym) => {
      result.set(sym, cnt * leadingCoeff);
    });
    return { counts: result };
  }

  function formatMolarMassValue(mass) {
    // Preserve 3 decimals when hundredths place is an exact half-step like H2O = 18.015,
    // otherwise standard 2 decimals like Ca(OH)2 = 74.09 and K2Cr2O7 = 294.18
    const hundredths = mass * 100;
    const rem = Math.abs(hundredths - Math.round(hundredths));
    if (rem >= 0.44 && rem <= 0.56) {
      return mass.toFixed(3);
    }
    return mass.toFixed(2);
  }

  function calculateMolarMass(rawFormula) {
    const cleaned = normalizeFormulaInput(rawFormula);
    if (!cleaned) {
      return { ok: false, empty: true, error: "" };
    }

    const segments = splitHydrateSegments(cleaned);
    if (segments.length === 0) {
      return { ok: false, empty: true, error: "" };
    }

    const totalCounts = new Map();
    for (let s of segments) {
      const parsed = parseSingleSegment(s);
      if (parsed.error) {
        return { ok: false, empty: false, error: parsed.error };
      }
      parsed.counts.forEach((cnt, sym) => {
        totalCounts.set(sym, (totalCounts.get(sym) || 0) + cnt);
      });
    }

    if (totalCounts.size === 0) {
      return { ok: false, empty: false, error: "لم يتم التعرف على أي عنصر في الصيغة" };
    }

    let totalMass = 0;
    const breakdown = [];
    totalCounts.forEach((count, sym) => {
      const el = SYMBOL_MAP[sym];
      const subtotal = count * el.mass;
      totalMass += subtotal;
      breakdown.push({
        sym: el.sym,
        name: el.name,
        z: el.z,
        count: Math.round(count * 1000) / 1000,
        atomicMass: el.mass,
        subtotal
      });
    });

    const formattedMass = formatMolarMassValue(totalMass);
    breakdown.forEach(item => {
      item.pct = totalMass > 0 ? ((item.subtotal / totalMass) * 100).toFixed(2) : "0.00";
    });

    // Build formula equation string: e.g. "K: 2×39.10 + Cr: 2×52.00 + O: 7×16.00 = 294.18 g/mol"
    const partsStr = breakdown.map(b => {
      const cStr = Number.isInteger(b.count) ? String(b.count) : String(b.count);
      return `${b.sym}: ${cStr}×${b.atomicMass.toFixed(2)}`;
    }).join(" + ");
    const equationStr = `${partsStr} = ${formattedMass} g/mol`;

    return {
      ok: true,
      formula: cleaned,
      totalMass: Math.round(totalMass * 10000) / 10000,
      formattedMass,
      equationStr,
      breakdown
    };
  }

  // Run automated verification tests on 6 complex & benchmark compounds
  function runMolarMassSelfTests() {
    const cases = [
      { formula: "H2O", expectedFormatted: "18.015", expectedApprox: 18.015 },
      { formula: "Ca(OH)2", expectedFormatted: "74.09", expectedApprox: 74.092 },
      { formula: "K2Cr2O7", expectedFormatted: "294.18", expectedApprox: 294.181 },
      { formula: "CuSO4·5H2O", expectedFormatted: "249.68", expectedApprox: 249.677 },
      { formula: "Al2(SO4)3·18H2O", expectedFormatted: "666.41", expectedApprox: 666.406 },
      { formula: "[Co(NH3)6]Cl3", expectedFormatted: "267.47", expectedApprox: 267.471 }
    ];
    const results = cases.map(tc => {
      const res = calculateMolarMass(tc.formula);
      const pass = !!(
        res.ok &&
        res.formattedMass === tc.expectedFormatted &&
        Math.abs(res.totalMass - tc.expectedApprox) < 0.02
      );
      return {
        formula: tc.formula,
        pass,
        formattedMass: res.formattedMass,
        totalMass: res.totalMass,
        equation: res.equationStr
      };
    });
    return {
      allPassed: results.every(r => r.pass),
      results
    };
  }

  window.CHEM101_MM_TESTS = runMolarMassSelfTests();

  /**
   * Renders the Molar Mass Calculator Widget HTML (reusable inside Periodic Table and Conversions).
   */
  function renderMolarMassWidgetHtml(currentFormula, idSuffix) {
    const sfx = idSuffix || "Main";
    const res = calculateMolarMass(currentFormula);
    const presets = ["H2O", "Ca(OH)2", "K2Cr2O7", "CuSO4·5H2O", "Al2(SO4)3", "[Co(NH3)6]Cl3"];

    let resultHtml = "";
    if (res.empty) {
      resultHtml = `
        <div class="mm-empty">
          اكتب أي صيغة كيميائية (مثل <code class="mono">Ca(OH)2</code> أو <code class="mono">CuSO4·5H2O</code>) أو اضغط على عناصر الجدول الدوري لحساب الكتلة المولية فوراً.
        </div>`;
    } else if (!res.ok) {
      resultHtml = `<div class="mm-error">⚠️ ${ res.error }</div>`;
    } else {
      const chipsHtml = res.breakdown.map(b => `
        <div class="mm-el-chip">
          <span class="mm-el-sym">${b.sym}<sub>${b.count > 1 ? b.count : ""}</sub></span>
          <span class="mm-el-detail mono">${b.count} × ${b.atomicMass} = ${b.subtotal.toFixed(3)}</span>
          <span class="mm-el-pct mono">${b.pct}%</span>
        </div>
      `).join("");

      resultHtml = `
        <div class="mm-result-box">
          <div class="mm-result-top">
            <div>
              <div class="mm-result-label">الكتلة المولية الإجمالية (Molar Mass)</div>
              <div class="mm-equation mono">${res.equationStr}</div>
            </div>
            <div class="mm-total-badge mono">${res.formattedMass} <small>g/mol</small></div>
          </div>
          <div class="mm-chips-row">${chipsHtml}</div>
        </div>`;
    }

    const presetsHtml = presets.map(p => `
      <button type="button" class="mm-preset-chip mono" data-mm-preset="${p}">${p}</button>
    `).join("");

    return `
      <div class="mm-card" data-mm-widget="${sfx}">
        <div class="mm-header">
          <h4>⚖️ حاسبة الكتلة المولية الفورية (Instant Molar Mass)</h4>
          <div class="mm-presets">${presetsHtml}</div>
        </div>
        <div class="mm-input-row">
          <input type="text" dir="ltr" class="input mm-formula-input mono" id="mmInput_${sfx}"
            data-mm-input="${sfx}"
            value="${String(currentFormula || "").replace(/"/g, "&quot;")}"
            placeholder="مثال: K2Cr2O7 أو Ca(OH)2 أو CuSO4·5H2O ..." autocomplete="off" spellcheck="false" />
          <button type="button" class="btn btn-sm" data-mm-insert="·" title="إدراج نقطة الملح المائي ·">· ماء</button>
          <button type="button" class="btn btn-sm" data-mm-insert="(" title="فتح قوس">(</button>
          <button type="button" class="btn btn-sm" data-mm-insert=")" title="إغلاق قوس">)</button>
          <button type="button" class="btn btn-sm" data-mm-clear="1" title="مسح الصيغة">مسح ✕</button>
        </div>
        <div data-mm-output="${sfx}">${resultHtml}</div>
      </div>
    `;
  }

  // =========================================================================
  // 2. SMART HINT ENGINE (ZERO SPOILER, ZERO DATA MODIFICATION)
  // =========================================================================
  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function getSmartHint(q) {
    if (!q) return "";
    const rawExp = String(q.explanation_ar || "").trim();
    const ansOpt = String((q.options && q.options[q.answer]) || "").trim();
    const correctLetter = String.fromCharCode(65 + (q.answer || 0));

    let hint = rawExp;

    // 0. Support Concise Bank arrow-step explanations ("القانون: ... ← التعويض: ... ← ...")
    if (hint.includes("← التعويض:")) {
      const beforeSub = hint.split("← التعويض:")[0].trim();
      if (beforeSub.length >= 10) {
        hint = beforeSub;
      }
    } else if (hint.includes("←")) {
      const arrowParts = hint.split("←").map(p => p.trim()).filter(Boolean);
      if (arrowParts.length >= 2) {
        // Keep early conceptual/law steps and drop the final numeric conclusion step
        const withoutLast = arrowParts.slice(0, arrowParts.length - 1).join(" ← ");
        if (withoutLast.length >= 16) {
          hint = withoutLast;
        }
      }
    }

    // 1. Strip concluding answer-reveal clauses in Arabic explanations
    const revealPatterns = [
      /[،؛.]?\s*(?:وبعد|و)?\s*(?:بالتعويض|بالتطبيق|بفحص الخيارات|بحساب الكتلة المولية من الجدول الدوري والتعويض|وبعد موازنة الذرات|وبموازنة الذرات|وبالتعويض)[^.]*\.?\s*$/u,
      /[،؛.]?\s*(?:لذا|إذن|وعليه|وبالتالي|فتكون|لتكون|فتنتج|فنحصل على|نحصل على|نصل إلى|نجد أن|يتبين أن)\s*(?:الخيار الصحيح|الإجابة الصحيحة|الصيغة الصحيحة|النتيجة|القيمة|الإجابة)?[^.]*\.?\s*$/u,
      /\(\s*[^()]+\s*\)\s*\.?\s*$/u
    ];

    for (let pat of revealPatterns) {
      const stripped = hint.replace(pat, "");
      if (stripped !== hint && stripped.trim().length >= 24) {
        hint = stripped.trim();
        break;
      }
    }

    // 2. For multi-step arithmetic explanations (e.g., "= 5.04 g / 36 cm³ = 0.14 g/cm³"), mask final "= number"
    if (ansOpt.length >= 1) {
      const numMatch = ansOpt.match(/[+-]?\d+(?:\.\d+)?/);
      if (numMatch && numMatch[0].length >= 2) {
        const numEsc = escapeRegExp(numMatch[0]);
        hint = hint.replace(new RegExp(`=\\s*${numEsc}[^.,؛]*`, "g"), "= ؟؟ (احسب الناتج)");
      }
      // Also scrub exact answer option text if >= 2 chars and not a generic single symbol
      if (ansOpt.length >= 2) {
        const optEsc = escapeRegExp(ansOpt);
        hint = hint.replace(new RegExp(`\\(\\s*${optEsc}\\s*\\)`, "gi"), "(؟؟)");
        // If exact option still appears at end or standalone, mask it
        if (!["kg", "mol", "atm", "mm", "cm", "nm", "pm"].includes(ansOpt.toLowerCase())) {
          hint = hint.replace(new RegExp(optEsc, "gi"), "•••");
        }
      }
    }

    // 3. Enrich generic chapter explanations with question-specific formulas from q.question!
    const qText = String(q.question || "").toLowerCase();
    const bonusTips = [];
    if (qText.includes("dilut") || (qText.includes("prepare") && qText.includes("m") && qText.includes("ml"))) {
      bonusTips.push("قانون التخفيف: M₁ × V₁ = M₂ × V₂ (تأكد من توحيد وحدات الحجم).");
    }
    if (qText.includes("freezing point") && !hint.includes("ΔT_f")) {
      bonusTips.push("قانون الانخفاض في درجة التجمد: ΔT_f = i · K_f · m ثم T_f(solution) = T°_f − ΔT_f.");
    }
    if (qText.includes("boiling point") && !hint.includes("ΔT_b")) {
      bonusTips.push("قانون الارتفاع في درجة الغليان: ΔT_b = i · K_b · m ثم T_b(solution) = T°_b + ΔT_b.");
    }
    if (qText.includes("osmotic") && !hint.includes("π")) {
      bonusTips.push("قانون الضغط الأسموزي: π = i · M · R · T (مع R = 0.08206 و T بالكلفن).");
    }
    if ((qText.includes("transition") || qText.includes("n =") || qText.includes("n=")) && qText.includes("hydrogen") && !hint.includes("2.18")) {
      bonusTips.push("طيف ذرة الهيدروجين (ريدبرغ): ΔE = −2.18×10⁻¹⁸ (1/n_f² − 1/n_i²) J ثم λ = h·c / |ΔE|.");
    }
    if (qText.includes("de broglie") || (qText.includes("wavelength") && qText.includes("velocity"))) {
      bonusTips.push("معادلة دي برولي: λ = h / (m · v) — انتبه لتحويل الكتلة إلى kg هنا لأن J = kg·m²/s²!");
    }
    if (qText.includes("empirical formula")) {
      bonusTips.push("خطوات الصيغة الأولية: حوّل النسب/الكتل إلى مولات (÷ الكتلة الذرية)، ثم اقسم على أصغر عدد مولات للحصول على أبسط نسبة صحيحة.");
    }
    if (qText.includes("limiting") || (qText.includes("reacts with") && qText.includes("grams"))) {
      bonusTips.push("انتبه للمتفاعل المحدِّد (Limiting Reactant): احسب مولات كل متفاعل واقسمها على معامله في المعادلة الموزونة؛ الأصغر يحدد كمية الناتج.");
    }

    if (bonusTips.length > 0 && hint.length < 130) {
      hint = hint.replace(/[،؛.]+\s*$/, "") + " — " + bonusTips[0];
    }

    // Clean trailing punctuation nicely
    hint = hint.replace(/[،؛:\-–—]+\s*$/, "").trim();
    if (hint && !/[.؟!]$/.test(hint)) hint += ".";

    // Ultimate safety check: ensure "(A)"/"(B)" letter reveal is never present
    hint = hint.replace(new RegExp(`الإجابة الصحيحة\\s*:?\\s*${correctLetter}\\b`, "gi"), "");

    if (!hint || hint.length < 12) {
      hint = "حدّد المعطيات ووحداتها أولاً، ثم طبّق القانون الرئيسي للشابتر مع الانتباه لتحويل الوحدات والأرقام المعنوية.";
    }
    return hint;
  }

  // =========================================================================
  // 3. COMPACT DRAGGABLE SCIENTIFIC CALCULATOR (SAFE PARSER, ZERO EVAL)
  // =========================================================================
  const calcState = {
    open: false,
    expr: "",
    resultStr: "0",
    lastAns: 0,
    error: false,
    posX: null,
    posY: null
  };

  /**
   * Safe Tokenizer + Recursive Descent Evaluator for Scientific Expressions:
   * Supports +, -, *, /, ^, parentheses (), unary +/-, scientific E (6.022E23, 1E-5),
   * functions log(x) [base10], ln(x), sqrt(x), Ans, π, postfix ² and %.
   */
  function evaluateScientificExpr(rawExpr, ansVal) {
    if (!rawExpr || !String(rawExpr).trim()) return { ok: true, value: 0 };

    let s = String(rawExpr)
      .replace(/\s+/g, "")
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/√\(/g, "sqrt(")
      .replace(/√([0-9.]+)/g, "sqrt($1)")
      .replace(/π/g, String(Math.PI))
      .replace(/Ans/gi, `(${Number(ansVal) || 0})`);

    // Auto-close any unclosed right parentheses for user convenience
    let openParens = 0;
    for (let ch of s) {
      if (ch === "(") openParens++;
      else if (ch === ")") openParens = Math.max(0, openParens - 1);
    }
    if (openParens > 0) s += ")".repeat(openParens);

    // Tokenize
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if ((ch >= "0" && ch <= "9") || ch === ".") {
        let numStr = "";
        while (i < s.length && ((s[i] >= "0" && s[i] <= "9") || s[i] === ".")) {
          numStr += s[i++];
        }
        // Scientific notation suffix E or e (e.g. 6.022E23 or 6.626E-34)
        if (i < s.length && (s[i] === "E" || s[i] === "e")) {
          numStr += "e";
          i++;
          if (i < s.length && (s[i] === "+" || s[i] === "-")) {
            numStr += s[i++];
          }
          let expDigits = "";
          while (i < s.length && s[i] >= "0" && s[i] <= "9") {
            expDigits += s[i++];
          }
          if (!expDigits) return { ok: false, error: "أس علمي غير مكتمل" };
          numStr += expDigits;
        }
        const val = Number(numStr);
        if (isNaN(val)) return { ok: false, error: "رقم غير صالح" };
        tokens.push({ type: "num", value: val });
      } else if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z")) {
        // Standalone 'E' pressed right after ')' or something -> treat E as *10^
        if ((ch === "E" || ch === "e") && (i + 1 >= s.length || !/[a-zA-Z]/.test(s[i + 1]))) {
          tokens.push({ type: "op", value: "*" });
          tokens.push({ type: "num", value: 10 });
          tokens.push({ type: "op", value: "^" });
          i++;
          continue;
        }
        let fn = "";
        while (i < s.length && /[a-zA-Z]/.test(s[i])) {
          fn += s[i++];
        }
        const fnLow = fn.toLowerCase();
        if (["log", "ln", "sqrt", "sin", "cos", "tan", "abs"].includes(fnLow)) {
          tokens.push({ type: "fn", value: fnLow });
        } else {
          return { ok: false, error: `دالة غير معروفة: ${fn}` };
        }
      } else if (ch === "²") {
        tokens.push({ type: "op", value: "^" });
        tokens.push({ type: "num", value: 2 });
        i++;
      } else if (ch === "%") {
        tokens.push({ type: "op", value: "/" });
        tokens.push({ type: "num", value: 100 });
        i++;
      } else if ("+-*/^()".includes(ch)) {
        tokens.push({ type: ch === "(" || ch === ")" ? "paren" : "op", value: ch });
        i++;
      } else {
        return { ok: false, error: `رمز غير مدعوم: ${ch}` };
      }
    }

    // Insert implicit multiplication: e.g. 2(3), (2)(3), 2log(10), )2
    const expanded = [];
    for (let k = 0; k < tokens.length; k++) {
      const cur = tokens[k];
      const prev = expanded[expanded.length - 1];
      if (prev) {
        const prevEndsValue = prev.type === "num" || (prev.type === "paren" && prev.value === ")");
        const curStartsValue = cur.type === "num" || cur.type === "fn" || (cur.type === "paren" && cur.value === "(");
        if (prevEndsValue && curStartsValue) {
          expanded.push({ type: "op", value: "*" });
        }
      }
      expanded.push(cur);
    }

    // Recursive descent parser
    let pos = 0;
    function peek() { return expanded[pos]; }
    function consume() { return expanded[pos++]; }

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parsePower();
      while (peek() && peek().type === "op" && (peek().value === "*" || peek().value === "/")) {
        const op = consume().value;
        const right = parsePower();
        if (op === "/" && right === 0) throw new Error("القسمة على صفر غير معرفة");
        left = op === "*" ? left * right : left / right;
      }
      return left;
    }

    // Note: Unary minus binds looser than ^ in math (-3^2 = -9), while 10^-3 needs unary in exponent!
    function parsePower() {
      let base = parseUnary();
      if (peek() && peek().type === "op" && peek().value === "^") {
        consume();
        const exp = parsePower(); // right-associative, allows unary in exponent e.g. 10^-3
        return Math.pow(base, exp);
      }
      return base;
    }

    function parseUnary() {
      if (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const v = parseUnary();
        return op === "-" ? -v : v;
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error("تعبير رياضي غير مكتمل");

      if (tok.type === "num") {
        consume();
        return tok.value;
      }
      if (tok.type === "fn") {
        const fn = consume().value;
        const arg = parsePrimary();
        if (fn === "log") {
          if (arg <= 0) throw new Error("log معرف للأعداد الموجبة فقط");
          return Math.log10(arg);
        }
        if (fn === "ln") {
          if (arg <= 0) throw new Error("ln معرف للأعداد الموجبة فقط");
          return Math.log(arg);
        }
        if (fn === "sqrt") {
          if (arg < 0) throw new Error("الجذر التربيعي لعدد سالب غير حقيقي");
          return Math.sqrt(arg);
        }
        if (fn === "abs") return Math.abs(arg);
        if (fn === "sin") return Math.sin(arg);
        if (fn === "cos") return Math.cos(arg);
        if (fn === "tan") return Math.tan(arg);
      }
      if (tok.type === "paren" && tok.value === "(") {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== "paren" || peek().value !== ")") {
          throw new Error("قوس غير مغلق");
        }
        consume();
        return val;
      }
      throw new Error("صيغة حسابية غير صحيحة");
    }

    try {
      const result = parseExpr();
      if (pos < expanded.length) {
        return { ok: false, error: "صيغة غير مكتملة" };
      }
      if (!Number.isFinite(result)) {
        return { ok: false, error: "خارج النطاق العددي" };
      }
      return { ok: true, value: result };
    } catch (err) {
      return { ok: false, error: err.message || "خطأ حسابي" };
    }
  }

  function formatSciNumber(num) {
    if (!Number.isFinite(num)) return "خطأ";
    if (num === 0) return "0";
    const abs = Math.abs(num);
    if (abs >= 1e7 || (abs > 0 && abs < 1e-4)) {
      const expStr = num.toExponential(5).replace(/\.?0+e/, "e");
      const [mant, exp] = expStr.split("e");
      const cleanExp = exp.replace(/^\+/, "");
      return `${mant} × 10^${cleanExp}`;
    }
    // Strip floating point noise like 0.30000000000000004
    return String(Number(num.toPrecision(10)));
  }

  let calcEl = null;

  function ensureCalcMounted() {
    if (calcEl) return calcEl;
    const wrap = document.createElement("aside");
    wrap.id = "floatingSciCalc";
    wrap.className = "sci-calc-window";
    wrap.setAttribute("aria-label", "آلة حاسبة علمية مصغرة");
    wrap.innerHTML = `
      <div class="sci-calc-header" id="sciCalcDragHandle">
        <div class="sci-calc-title">🧮 حاسبة CHEM 101 العلمية <span class="sci-drag-hint">اسحب للتحريك</span></div>
        <button type="button" class="sci-close-btn" id="sciCalcClose" title="إغلاق الحاسبة">✕</button>
      </div>
      <div class="sci-calc-screen">
        <input type="text" dir="ltr" class="sci-expr-input mono" id="sciExprInput" placeholder="0" autocomplete="off" spellcheck="false" />
        <div class="sci-result-row" dir="ltr">
          <span class="sci-ans-tag mono" id="sciAnsTag">Ans = 0</span>
          <div class="sci-result-val mono" id="sciResultVal">0</div>
        </div>
      </div>
      <div class="sci-constants-bar" title="ثوابت الكيمياء السريعة">
        <button type="button" class="sci-const-chip mono" data-sci-ins="0.08206" title="ثابت الغازات R (L·atm/mol·K)">R=.08206</button>
        <button type="button" class="sci-const-chip mono" data-sci-ins="8.314" title="ثابت الغازات R (J/mol·K)">R=8.314</button>
        <button type="button" class="sci-const-chip mono" data-sci-ins="6.022E23" title="عدد أفوجادرو">Nₐ</button>
        <button type="button" class="sci-const-chip mono" data-sci-ins="6.626E-34" title="ثابت بلانك h">h</button>
        <button type="button" class="sci-const-chip mono" data-sci-ins="3.00E8" title="سرعة الضوء c">c</button>
      </div>
      <div class="sci-keypad" dir="ltr">
        <button type="button" class="sci-key sci-key-fn" data-sci-ins="log(">log</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-ins="ln(">ln</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-ins="√(">√</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-ins="^">x^y</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-ins="²">x²</button>

        <button type="button" class="sci-key sci-key-fn" data-sci-ins="(">(</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-ins=")">)</button>
        <button type="button" class="sci-key sci-key-ee" data-sci-ins="E" title="الأس العلمي ×10^x">×10ˣ</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-act="inv" title="مقلوب العدد 1/x">1/x</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-act="neg" title="تغيير الإشارة ±">±</button>

        <button type="button" class="sci-key" data-sci-ins="7">7</button>
        <button type="button" class="sci-key" data-sci-ins="8">8</button>
        <button type="button" class="sci-key" data-sci-ins="9">9</button>
        <button type="button" class="sci-key sci-key-op" data-sci-ins="÷">÷</button>
        <button type="button" class="sci-key sci-key-danger" data-sci-act="ac">AC</button>

        <button type="button" class="sci-key" data-sci-ins="4">4</button>
        <button type="button" class="sci-key" data-sci-ins="5">5</button>
        <button type="button" class="sci-key" data-sci-ins="6">6</button>
        <button type="button" class="sci-key sci-key-op" data-sci-ins="×">×</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-act="del">⌫</button>

        <button type="button" class="sci-key" data-sci-ins="1">1</button>
        <button type="button" class="sci-key" data-sci-ins="2">2</button>
        <button type="button" class="sci-key" data-sci-ins="3">3</button>
        <button type="button" class="sci-key sci-key-op" data-sci-ins="−">−</button>
        <button type="button" class="sci-key sci-key-fn" data-sci-ins="Ans">Ans</button>

        <button type="button" class="sci-key" data-sci-ins="0">0</button>
        <button type="button" class="sci-key" data-sci-ins=".">.</button>
        <button type="button" class="sci-key sci-key-ee" data-sci-ins="E">EE</button>
        <button type="button" class="sci-key sci-key-op" data-sci-ins="+">+</button>
        <button type="button" class="sci-key sci-key-eq" data-sci-act="eq">=</button>
      </div>
    `;
    document.body.appendChild(wrap);
    calcEl = wrap;

    const exprInput = document.getElementById("sciExprInput");
    const resVal = document.getElementById("sciResultVal");
    const ansTag = document.getElementById("sciAnsTag");

    function updateLivePreview() {
      calcState.expr = exprInput.value;
      if (!calcState.expr.trim()) {
        resVal.textContent = "0";
        resVal.classList.remove("err");
        return;
      }
      const ev = evaluateScientificExpr(calcState.expr, calcState.lastAns);
      if (ev.ok) {
        resVal.textContent = formatSciNumber(ev.value);
        resVal.classList.remove("err");
      }
    }

    function executeEquals() {
      if (!exprInput.value.trim()) return;
      const ev = evaluateScientificExpr(exprInput.value, calcState.lastAns);
      if (ev.ok) {
        calcState.lastAns = ev.value;
        const formatted = formatSciNumber(ev.value);
        resVal.textContent = formatted;
        resVal.classList.remove("err");
        ansTag.textContent = `Ans = ${formatted}`;
        // Set clean numeric/exponential expression for chained operations
        const chainable = (Math.abs(ev.value) >= 1e7 || (Math.abs(ev.value) > 0 && Math.abs(ev.value) < 1e-4))
          ? ev.value.toExponential(6).replace(/\.?0+e/, "E").replace("E+", "E")
          : String(Number(ev.value.toPrecision(10)));
        exprInput.value = chainable;
        calcState.expr = chainable;
      } else {
        resVal.textContent = ev.error || "خطأ";
        resVal.classList.add("err");
      }
    }

    function insertAtCursor(txt) {
      const start = exprInput.selectionStart !== null ? exprInput.selectionStart : exprInput.value.length;
      const end = exprInput.selectionEnd !== null ? exprInput.selectionEnd : exprInput.value.length;
      const before = exprInput.value.slice(0, start);
      const after = exprInput.value.slice(end);
      exprInput.value = before + txt + after;
      const nextPos = start + txt.length;
      exprInput.setSelectionRange(nextPos, nextPos);
      updateLivePreview();
    }

    wrap.querySelectorAll("[data-sci-ins]").forEach(btn => {
      btn.addEventListener("click", () => {
        insertAtCursor(btn.getAttribute("data-sci-ins"));
      });
    });

    wrap.querySelectorAll("[data-sci-act]").forEach(btn => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-sci-act");
        if (act === "ac") {
          exprInput.value = "";
          calcState.expr = "";
          resVal.textContent = "0";
          resVal.classList.remove("err");
        } else if (act === "del") {
          exprInput.value = exprInput.value.slice(0, -1);
          updateLivePreview();
        } else if (act === "eq") {
          executeEquals();
        } else if (act === "inv") {
          if (exprInput.value.trim()) {
            exprInput.value = `1/(${exprInput.value})`;
            executeEquals();
          } else {
            insertAtCursor("1/(");
          }
        } else if (act === "neg") {
          const v = exprInput.value.trim();
          if (!v) {
            insertAtCursor("-");
          } else if (v.startsWith("-(") && v.endsWith(")")) {
            exprInput.value = v.slice(2, -1);
            updateLivePreview();
          } else if (v.startsWith("-")) {
            exprInput.value = v.slice(1);
            updateLivePreview();
          } else {
            exprInput.value = `-(${v})`;
            updateLivePreview();
          }
        }
      });
    });

    exprInput.addEventListener("input", updateLivePreview);
    exprInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        executeEquals();
      } else if (e.key === "Escape") {
        toggleCalculator(false);
      }
    });

    document.getElementById("sciCalcClose").addEventListener("click", () => {
      toggleCalculator(false);
    });

    // Pointer-based smooth dragging clamped to viewport
    const handle = document.getElementById("sciCalcDragHandle");
    let dragPtr = null;
    let startX = 0, startY = 0, origLeft = 0, origTop = 0;

    handle.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      e.preventDefault();
      dragPtr = e.pointerId;
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      const rect = wrap.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      wrap.style.right = "auto";
      wrap.style.bottom = "auto";
      wrap.style.left = `${origLeft}px`;
      wrap.style.top = `${origTop}px`;
    });

    handle.addEventListener("pointermove", (e) => {
      if (dragPtr === null || e.pointerId !== dragPtr) return;
      e.preventDefault();
      const rect = wrap.getBoundingClientRect();
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - rect.height - 8);
      const nx = Math.max(8, Math.min(maxX, origLeft + (e.clientX - startX)));
      const ny = Math.max(8, Math.min(maxY, origTop + (e.clientY - startY)));
      calcState.posX = nx;
      calcState.posY = ny;
      wrap.style.left = `${nx}px`;
      wrap.style.top = `${ny}px`;
    });

    function stopDrag(e) {
      if (dragPtr === null || e.pointerId !== dragPtr) return;
      try { handle.releasePointerCapture(e.pointerId); } catch (err) {}
      dragPtr = null;
    }
    handle.addEventListener("pointerup", stopDrag);
    handle.addEventListener("pointercancel", stopDrag);

    return wrap;
  }

  let onCalcToggleCallback = null;

  function toggleCalculator(forceState) {
    const el = ensureCalcMounted();
    calcState.open = typeof forceState === "boolean" ? forceState : !calcState.open;
    el.classList.toggle("open", calcState.open);
    if (calcState.open && calcState.posX !== null && calcState.posY !== null) {
      const rect = el.getBoundingClientRect();
      const maxX = Math.max(8, window.innerWidth - (rect.width || 300) - 8);
      const maxY = Math.max(8, window.innerHeight - (rect.height || 420) - 8);
      el.style.left = `${Math.min(maxX, calcState.posX)}px`;
      el.style.top = `${Math.min(maxY, calcState.posY)}px`;
    }
    if (typeof onCalcToggleCallback === "function") {
      onCalcToggleCallback(calcState.open);
    }
  }

  window.CHEM101_TOOLS = {
    SYMBOL_MAP,
    calculateMolarMass,
    runMolarMassSelfTests,
    renderMolarMassWidgetHtml,
    getSmartHint,
    evaluateScientificExpr,
    formatSciNumber,
    toggleCalculator,
    isCalculatorOpen: () => calcState.open,
    onCalculatorToggle: (fn) => { onCalcToggleCallback = fn; }
  };
})();
