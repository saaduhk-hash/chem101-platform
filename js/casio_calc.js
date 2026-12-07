/**
 * CHEM 101 Super-Platform — Full Casio fx-991EX ClassWiz / ROCO RQ-CLS592 Scientific Calculator
 * - Powered by Open-Source Nerdamer CAS (nerdamer/all.min.js) + Numerical Secant/Bisection Fallback
 * - Natural Textbook LCD Display rendered via KaTeX (fractions, roots, exponents, S/A/DEG/RAD indicators)
 * - Full SHIFT + CALC (SOLVE) for X, ALPHA + ) = X, ALPHA + CALC = "=", S⇔D exact fraction/decimal toggle,
 *   ENG engineering notation, CONST (SHIFT+7), CONV (SHIFT+8), STO/RCL/M+, Replay History & Cursor D-Pad,
 *   Draggable + Minimizable Liquid Glass housing + Full Keyboard Support.
 */
(function () {
  "use strict";

  const CHEM_CONSTANTS = [
    { label: "R = 0.08206 (L·atm/mol·K)", val: "0.08206" },
    { label: "R = 8.314 (J/mol·K)", val: "8.314" },
    { label: "Nₐ = 6.022×10²³ (mol⁻¹)", val: "6.022*10^(23)" },
    { label: "h = 6.626×10⁻³⁴ (J·s)", val: "6.626*10^(-34)" },
    { label: "c = 3.00×10⁸ (m/s)", val: "3.00*10^(8)" },
    { label: "F = 96485 (C/mol)", val: "96485" },
    { label: "R_H = 2.18×10⁻¹⁸ (J)", val: "2.18*10^(-18)" },
    { label: "1 atm = 101325 (Pa)", val: "101325" }
  ];

  const CHEM_CONVERSIONS = [
    { label: "°C ⟶ K (+273.15)", fn: v => v + 273.15 },
    { label: "K ⟶ °C (−273.15)", fn: v => v - 273.15 },
    { label: "°C ⟶ °F", fn: v => (v * 9) / 5 + 32 },
    { label: "°F ⟶ °C", fn: v => ((v - 32) * 5) / 9 },
    { label: "atm ⟶ torr / mmHg (×760)", fn: v => v * 760 },
    { label: "torr ⟶ atm (÷760)", fn: v => v / 760 },
    { label: "atm ⟶ kPa (×101.325)", fn: v => v * 101.325 },
    { label: "cal ⟶ J (×4.184)", fn: v => v * 4.184 },
    { label: "J ⟶ cal (÷4.184)", fn: v => v / 4.184 },
    { label: "L ⟶ mL (×1000)", fn: v => v * 1000 },
    { label: "mL ⟶ L (÷1000)", fn: v => v / 1000 }
  ];

  const CASIO_PREFS_KEY = "chem101_casio_prefs_v1";
  const defaultInitialScale = (typeof window !== "undefined" && window.innerWidth && window.innerWidth < 600) ? 0.78 : 0.85;
  let savedScale = defaultInitialScale;
  try {
    const rawP = typeof window !== "undefined" && window.localStorage ? window.localStorage.getItem(CASIO_PREFS_KEY) : null;
    if (rawP) {
      const parsedP = JSON.parse(rawP);
      if (parsedP && typeof parsedP.scale === "number") {
        savedScale = Math.max(0.55, Math.min(1.30, parsedP.scale));
      }
    }
  } catch (_) {}

  function saveScalePref(val) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(CASIO_PREFS_KEY, JSON.stringify({ scale: val }));
      }
    } catch (_) {}
  }

  const state = {
    open: false,
    minimized: false,
    scale: savedScale,
    shift: false,
    alpha: false,
    stoPending: false,
    rclPending: false,
    angleMode: "DEG",   // "DEG" | "RAD"
    numFormat: "NORM",  // "NORM" | "SCI" | "FIX"
    tokens: [],         // Array of string tokens so DEL & Left/Right cursor edit cleanly!
    cursor: 0,
    history: [],        // [{ tokens: [...], numVal, exactFrac, latexRes }]
    histIdx: -1,
    lastNumVal: 0,
    lastExactFrac: null, // e.g. "1/2"
    showingFraction: true,
    engShiftSteps: 0,
    subNote: "",
    resultLatex: "0",
    vars: { Ans: 0, X: 0, Y: 0, A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, M: 0 },
    posX: null,
    posY: null
  };

  let winEl = null;
  let toggleListeners = [];

  // =========================================================================
  // 1. TOKEN STREAM -> NATURAL TEXTBOOK KATEX LATEX RENDERER
  // =========================================================================
  function tokensToPlainExpr(tokensArr) {
    return tokensArr.join("");
  }

  function exprToTextbookLatex(tokensArr, cursorIdx) {
    const withCursor = tokensArr.slice();
    if (cursorIdx >= 0 && cursorIdx <= withCursor.length) {
      withCursor.splice(cursorIdx, 0, "@@CUR@@");
    }
    let s = withCursor.join("");
    if (!s || s === "@@CUR@@") {
      return `<span class="casio-cursor"></span>`;
    }

    // Convert balanced roots & powers to authentic Natural Textbook KaTeX (and keep open parens balanced mid-typing!)
    s = s
      .replace(/\*10\^\(([^()]*)\)/g, " \\times 10^{$1}")
      .replace(/\*10\^\(/g, " \\times 10^(")
      .replace(/\^\(([^()]*)\)/g, "^{$1}")
      .replace(/sqrt\(([^()]*)\)/g, "\\sqrt{$1}")
      .replace(/sqrt\(/g, "\\sqrt{}(")
      .replace(/cbrt\(([^()]*)\)/g, "\\sqrt[3]{$1}")
      .replace(/cbrt\(/g, "\\sqrt[3]{}(")
      .replace(/\*/g, " \\times ")
      .replace(/÷/g, " \\div ")
      .replace(/asin\(/g, "\\sin^{-1}(")
      .replace(/acos\(/g, "\\cos^{-1}(")
      .replace(/atan\(/g, "\\tan^{-1}(")
      .replace(/sin\(/g, "\\sin(")
      .replace(/cos\(/g, "\\cos(")
      .replace(/tan\(/g, "\\tan(")
      .replace(/log\(/g, "\\log(")
      .replace(/ln\(/g, "\\ln(")
      .replace(/abs\(/g, "\\text{Abs}(")
      .replace(/Ans/g, "\\text{Ans}")
      .replace(/π/g, "\\pi ");

    // Render clean a/b numeric/variable fractions as \frac{a}{b} when closed
    s = s.replace(/(\d+|\b[XYABCDEF]\b)\/(\d+|\b[XYABCDEF]\b)/g, "\\frac{$1}{$2}");

    // Replace cursor placeholder with vertical bar for KaTeX or HTML
    const parts = s.split("@@CUR@@");
    const renderPart = (p) => {
      if (!p) return "";
      if (window.katex) {
        try {
          return window.katex.renderToString(p, { throwOnError: false, strict: false });
        } catch (_) {}
      }
      return p.replace(/\\times/g, "×").replace(/\\div/g, "÷");
    };

    if (parts.length === 2) {
      return `${renderPart(parts[0])}<span class="casio-cursor"></span>${renderPart(parts[1])}`;
    }
    return renderPart(s);
  }

  // =========================================================================
  // 2. BALANCED CALL TRANSLATOR & NERDAMER CAS + NUMERICAL FALLBACK ENGINE
  // =========================================================================
  function replaceBalancedFn(str, fnName, replacer) {
    let out = "";
    let i = 0;
    const needle = fnName + "(";
    while (i < str.length) {
      const idx = str.indexOf(needle, i);
      if (idx === -1) {
        out += str.slice(i);
        break;
      }
      // Make sure fnName isn't preceded by another letter (e.g. "asin(" matching "sin(")
      if (idx > 0 && /[a-zA-Z]/.test(str[idx - 1])) {
        out += str.slice(i, idx + needle.length);
        i = idx + needle.length;
        continue;
      }
      out += str.slice(i, idx);
      let depth = 1;
      let j = idx + needle.length;
      while (j < str.length && depth > 0) {
        if (str[j] === "(") depth++;
        else if (str[j] === ")") depth--;
        j++;
      }
      const inner = str.slice(idx + needle.length, depth === 0 ? j - 1 : j);
      const transformedInner = replaceAllFunctionsForNerdamer(inner, replacer._angleMode);
      out += replacer(transformedInner);
      i = j;
    }
    return out;
  }

  function replaceAllFunctionsForNerdamer(raw, angleMode) {
    let s = raw;
    const deg = angleMode === "DEG";

    const mk = (fn) => { fn._angleMode = angleMode; return fn; };

    // logbase(b, x) -> (log(x)/log(b))
    s = replaceBalancedFn(s, "logbase", mk((inner) => {
      const commaIdx = inner.indexOf(",");
      if (commaIdx === -1) return `(log(${inner})/log(10))`;
      const base = inner.slice(0, commaIdx);
      const val = inner.slice(commaIdx + 1);
      return `(log(${val})/log(${base}))`;
    }));

    // Casio log(...) is base-10! Nerdamer log(...) is natural ln!
    s = replaceBalancedFn(s, "log", mk((inner) => `(log(${inner})/log(10))`));
    s = replaceBalancedFn(s, "ln", mk((inner) => `log(${inner})`));
    s = replaceBalancedFn(s, "cbrt", mk((inner) => `((${inner})^(1/3))`));

    if (deg) {
      s = replaceBalancedFn(s, "asin", mk((inner) => `(asin(${inner})*180/pi)`));
      s = replaceBalancedFn(s, "acos", mk((inner) => `(acos(${inner})*180/pi)`));
      s = replaceBalancedFn(s, "atan", mk((inner) => `(atan(${inner})*180/pi)`));
      s = replaceBalancedFn(s, "sin", mk((inner) => `sin((${inner})*pi/180)`));
      s = replaceBalancedFn(s, "cos", mk((inner) => `cos((${inner})*pi/180)`));
      s = replaceBalancedFn(s, "tan", mk((inner) => `tan((${inner})*pi/180)`));
    }
    return s;
  }

  function prepareNerdamerString(rawExpr, keepXSymbolic, customXVal) {
    let s = String(rawExpr || "").trim();
    if (!s) return "0";

    // Auto-close unmatched parentheses
    let openP = 0;
    for (const ch of s) {
      if (ch === "(") openP++;
      else if (ch === ")") openP = Math.max(0, openP - 1);
    }
    if (openP > 0) s += ")".repeat(openP);

    s = s
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/π/g, "(pi)")
      .replace(/(\d+(?:\.\d+)?)E([+-]?\d+)/g, "($1*10^($2))")
      .replace(/(\d+|\))!/g, "factorial($1)");

    // Substitute stored variables (keep X as 'x' when solving for X!)
    s = s.replace(/\bAns\b/g, `(${Number(state.vars.Ans) || 0})`);
    ["Y", "A", "B", "C", "D", "E", "F", "M"].forEach(v => {
      s = s.replace(new RegExp(`\\b${v}\\b`, "g"), `(${Number(state.vars[v]) || 0})`);
    });

    if (keepXSymbolic) {
      s = s.replace(/\b[Xx]\b/g, "x");
    } else {
      const xv = customXVal !== undefined ? customXVal : (Number(state.vars.X) || 0);
      s = s.replace(/\b[Xx]\b/g, `(${xv})`);
    }

    // Implicit multiplication: 2x, 2(3), (2)(3), )x, 2sin(...)
    s = s
      .replace(/(\d|\))(?=\s*(?:x\b|\(|pi\b|sin\b|cos\b|tan\b|asin\b|acos\b|atan\b|log\b|ln\b|sqrt\b|cbrt\b|abs\b))/g, "$1*")
      .replace(/\bx(?=\s*\()/g, "x*");

    s = replaceAllFunctionsForNerdamer(s, state.angleMode);
    return s;
  }

  function evalPureJsFallback(ndReadyExpr) {
    // Secondary numeric evaluator if Nerdamer hits a domain branch or extreme float
    const jsExpr = ndReadyExpr
      .replace(/\^/g, "**")
      .replace(/\bpi\b/g, "Math.PI")
      .replace(/\be\b/g, "Math.E")
      .replace(/\bsqrt\(/g, "Math.sqrt(")
      .replace(/\babs\(/g, "Math.abs(")
      .replace(/\blog\(/g, "Math.log(")
      .replace(/\bsin\(/g, "Math.sin(")
      .replace(/\bcos\(/g, "Math.cos(")
      .replace(/\btan\(/g, "Math.tan(")
      .replace(/\basin\(/g, "Math.asin(")
      .replace(/\bacos\(/g, "Math.acos(")
      .replace(/\batan\(/g, "Math.atan(")
      .replace(/factorial\(([^()]+)\)/g, (_, n) => {
        const v = Math.round(Number(n));
        if (v < 0 || v > 170) return "NaN";
        let r = 1;
        for (let k = 2; k <= v; k++) r *= k;
        return String(r);
      });
    // Validate only safe math tokens exist
    const stripped = jsExpr.replace(/Math\.(PI|E|sqrt|abs|log|sin|cos|tan|asin|acos|atan)/g, "");
    if (/[^0-9+\-*/().,\s*eE]/.test(stripped)) return NaN;
    return Function(`"use strict"; return (${jsExpr});`)();
  }

  function evaluateExpression(rawExpr, customXVal) {
    const clean = String(rawExpr || "").trim();
    if (!clean) return { ok: true, numVal: 0, exactFrac: null };
    if (clean.includes("=")) {
      return solveForX(clean);
    }

    const ndStr = prepareNerdamerString(clean, false, customXVal);
    try {
      if (window.nerdamer) {
        const sym = window.nerdamer(ndStr);
        let exactFrac = null;
        try {
          const fracTxt = sym.text("fractions").replace(/\s+/g, "");
          if (/^-?\d+\/[1-9]\d*$/.test(fracTxt)) {
            const [numS, denS] = fracTxt.split("/");
            if (Number(denS) > 1 && Number(denS) <= 999999) {
              exactFrac = `${numS}/${denS}`;
            }
          }
        } catch (_) {}

        const decTxt = sym.evaluate().text("decimals");
        let numVal = Number(decTxt);
        if (!Number.isFinite(numVal)) {
          numVal = evalPureJsFallback(ndStr);
        }
        if (!Number.isFinite(numVal)) {
          return { ok: false, error: "Math ERROR" };
        }
        return { ok: true, numVal, exactFrac };
      }
    } catch (_) {}

    try {
      const fb = evalPureJsFallback(ndStr);
      if (Number.isFinite(fb)) {
        return { ok: true, numVal: fb, exactFrac: decimalToSimpleFraction(fb) };
      }
    } catch (_) {}

    return { ok: false, error: "Syntax ERROR" };
  }

  function decimalToSimpleFraction(val) {
    if (!Number.isFinite(val) || Math.abs(val) > 1e6 || Number.isInteger(val)) return null;
    const sign = val < 0 ? -1 : 1;
    const x = Math.abs(val);
    let h1 = 1, h2 = 0, k1 = 0, k2 = 1, b = x;
    for (let i = 0; i < 18; i++) {
      const a = Math.floor(b);
      const auxH = h1; h1 = a * h1 + h2; h2 = auxH;
      const auxK = k1; k1 = a * k1 + k2; k2 = auxK;
      if (k1 > 10000) break;
      if (Math.abs(x - h1 / k1) < 1e-11) {
        return k1 > 1 ? `${sign * h1}/${k1}` : null;
      }
      if (Math.abs(b - a) < 1e-12) break;
      b = 1 / (b - a);
    }
    return null;
  }

  /**
   * SHIFT + CALC = SOLVE Engine (Nerdamer Symbolic CAS + Hybrid Numerical Newton/Secant/Bisection)
   * Solves linear, quadratic, gas law, dilution, pH/10^(-X), and -log(X) chemistry equations!
   */
  function solveForX(rawEquation) {
    let eq = String(rawEquation || "").trim();
    if (!eq) return { ok: false, error: "أدخل معادلة تحتوي X" };
    if (!/[Xx]/.test(eq)) {
      return { ok: false, error: "لا يوجد متغير X (اضغط ALPHA + ) لإدراج X)" };
    }
    if (!eq.includes("=")) {
      eq = eq + "=0";
    }
    const sides = eq.split("=");
    if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) {
      return { ok: false, error: "Syntax ERROR" };
    }

    const lhsRaw = sides[0].trim();
    const rhsRaw = sides[1].trim();
    const lhsSym = prepareNerdamerString(lhsRaw, true);
    const rhsSym = prepareNerdamerString(rhsRaw, true);

    const evalDiffAt = (xVal) => {
      const l = evalPureJsFallback(prepareNerdamerString(lhsRaw, false, xVal));
      const r = evalPureJsFallback(prepareNerdamerString(rhsRaw, false, xVal));
      return l - r;
    };

    const candidateRoots = [];

    // Stage 1: Nerdamer Symbolic CAS Solve
    if (window.nerdamer && typeof window.nerdamer.solve === "function") {
      try {
        const diffExpr = `(${lhsSym})-(${rhsSym})`;
        const sol = window.nerdamer.solve(diffExpr, "x");
        const rawList = sol.text("decimals").replace(/^\[|\]$/g, "").split(",");
        rawList.forEach(item => {
          const t = item.trim();
          if (!t || t.includes("i")) return;
          const v = Number(t);
          if (Number.isFinite(v)) {
            const resid = Math.abs(evalDiffAt(v));
            if (resid < 1e-6) candidateRoots.push({ x: v, resid });
          }
        });
      } catch (_) {}
    }

    // Stage 2: Numerical Secant + Log-Spaced & Linear Bracket Bisection Fallback
    if (candidateRoots.length === 0) {
      const refineBracket = (a, b) => {
        let fa = evalDiffAt(a), fb = evalDiffAt(b);
        if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
        if (Math.abs(fa) < 1e-12) return a;
        if (Math.abs(fb) < 1e-12) return b;
        if (fa * fb > 0) return null;
        let lo = a, hi = b, flo = fa;
        for (let iter = 0; iter < 75; iter++) {
          const mid = 0.5 * (lo + hi);
          const fmid = evalDiffAt(mid);
          if (!Number.isFinite(fmid)) break;
          if (Math.abs(fmid) < 1e-13 || Math.abs(hi - lo) < 1e-13 * Math.max(1, Math.abs(mid))) {
            return mid;
          }
          if (flo * fmid <= 0) { hi = mid; }
          else { lo = mid; flo = fmid; }
        }
        return 0.5 * (lo + hi);
      };

      // Build comprehensive chemistry test grid: log-spaced positive (10^-14 .. 10^10) + negative/linear
      const grid = [];
      for (let exp = -14; exp <= 10; exp += 0.1) {
        grid.push(Math.pow(10, exp));
      }
      const fullGrid = [
        ...[-1000, -100, -25, -10, -5, -2, -1, -0.5, -0.1, -0.01, 0],
        ...grid
      ].sort((a, b) => a - b);

      for (let i = 0; i < fullGrid.length - 1; i++) {
        const x1 = fullGrid[i], x2 = fullGrid[i + 1];
        const f1 = evalDiffAt(x1), f2 = evalDiffAt(x2);
        if (Number.isFinite(f1) && Math.abs(f1) < 1e-11) {
          candidateRoots.push({ x: x1, resid: Math.abs(f1) });
          break;
        }
        if (Number.isFinite(f1) && Number.isFinite(f2) && f1 * f2 <= 0) {
          const root = refineBracket(x1, x2);
          if (root !== null && Number.isFinite(root)) {
            const rErr = Math.abs(evalDiffAt(root));
            if (rErr < 1e-5) candidateRoots.push({ x: root, resid: rErr });
          }
        }
      }

      // Damped Secant polish from initial seeds if no sign-crossing bracket (e.g. tangent root (X-2)^2 = 0)
      if (candidateRoots.length === 0) {
        for (const seed of [state.vars.X || 1, 0.5, 1, 3, -1, 0.001, 10]) {
          let x0 = seed, x1 = seed * 1.05 + 1e-4;
          for (let it = 0; it < 50; it++) {
            const f0 = evalDiffAt(x0), f1 = evalDiffAt(x1);
            if (!Number.isFinite(f0) || !Number.isFinite(f1)) break;
            if (Math.abs(f1) < 1e-10) {
              candidateRoots.push({ x: x1, resid: Math.abs(f1) });
              break;
            }
            const den = f1 - f0;
            if (Math.abs(den) < 1e-15) break;
            const x2 = x1 - f1 * ((x1 - x0) / den);
            x0 = x1;
            x1 = x2;
          }
          if (candidateRoots.length > 0) break;
        }
      }
    }

    if (candidateRoots.length === 0) {
      return { ok: false, error: "Can't Solve (لا يوجد جذر حقيقي)" };
    }

    // Prefer physically meaningful positive roots when multiple roots exist (like quadratic Ka equilibrium)
    candidateRoots.sort((a, b) => {
      const aPos = a.x >= 0 ? 0 : 1;
      const bPos = b.x >= 0 ? 0 : 1;
      if (aPos !== bPos) return aPos - bPos;
      return a.resid - b.resid;
    });

    let bestX = candidateRoots[0].x;
    // Clean floating-point epsilon noise (e.g. 0.5999999999999999 -> 0.6, 2.9999999999999996 -> 3)
    const rounded10 = Number(bestX.toPrecision(11));
    if (Math.abs(bestX - Math.round(bestX)) < 1e-10) bestX = Math.round(bestX);
    else bestX = rounded10;

    const lMinusR = Math.abs(evalDiffAt(bestX)) < 1e-9 ? 0 : Number(evalDiffAt(bestX).toExponential(2));

    return {
      ok: true,
      isSolveResult: true,
      numVal: bestX,
      exactFrac: decimalToSimpleFraction(bestX),
      lMinusR
    };
  }

  // =========================================================================
  // 3. NUMBER FORMATTING (NORM / SCI / FIX / ENG / S⇔D FRACTION)
  // =========================================================================
  function formatResultLatex(numVal, exactFrac, showFrac, engSteps, isSolve) {
    if (!Number.isFinite(numVal)) return "\\text{Math ERROR}";
    const prefix = isSolve ? "X = " : "";

    if (showFrac && exactFrac && engSteps === 0 && state.numFormat === "NORM") {
      const [n, d] = exactFrac.split("/");
      const neg = n.startsWith("-") ? "-" : "";
      const absN = n.replace(/^-/, "");
      return `${prefix}${neg}\\frac{${absN}}{${d}}`;
    }

    if (engSteps !== 0 && numVal !== 0) {
      const baseExp = Math.floor(Math.log10(Math.abs(numVal)) / 3) * 3 + (engSteps - 1) * 3;
      const mant = Number((numVal / Math.pow(10, baseExp)).toPrecision(8));
      return `${prefix}${mant} \\times 10^{${baseExp}}`;
    }

    if (state.numFormat === "FIX") {
      return `${prefix}${numVal.toFixed(4)}`;
    }

    const abs = Math.abs(numVal);
    if (state.numFormat === "SCI" || (numVal !== 0 && (abs >= 1e9 || abs < 1e-4))) {
      const expStr = numVal.toExponential(5).replace(/\.?0+e/, "e");
      const [m, e] = expStr.split("e");
      return `${prefix}${m} \\times 10^{${e.replace(/^\+/, "")}}`;
    }

    const cleanNum = Number(numVal.toPrecision(10));
    return `${prefix}${cleanNum}`;
  }

  // =========================================================================
  // 4. DOM CONSTRUCTION & INTERACTIVE KEYPAD WIRING
  // =========================================================================
  function renderPopupMenu(kind) {
    const popup = document.getElementById("casioPopupMenu");
    if (!popup) return;

    if (!kind) {
      popup.classList.remove("open");
      return;
    }

    if (kind === "CONST") {
      popup.innerHTML = `
        <div style="display:flex;justify-content:space-between;font-weight:700;color:#fbbf24;margin-bottom:2px;">
          <span>CONST — ثوابت الكيمياء</span>
          <button type="button" data-close-popup="1" style="background:none;border:none;color:#fff;cursor:pointer;">✕</button>
        </div>
        ${CHEM_CONSTANTS.map((c, idx) => `<button type="button" class="casio-menu-item" data-const-idx="${idx}"><span>${idx + 1}: ${c.label}</span></button>`).join("")}
      `;
    } else if (kind === "CONV") {
      popup.innerHTML = `
        <div style="display:flex;justify-content:space-between;font-weight:700;color:#38bdf8;margin-bottom:2px;">
          <span>CONV — تحويل الوحدات الفوري</span>
          <button type="button" data-close-popup="1" style="background:none;border:none;color:#fff;cursor:pointer;">✕</button>
        </div>
        ${CHEM_CONVERSIONS.map((c, idx) => `<button type="button" class="casio-menu-item" data-conv-idx="${idx}"><span>${idx + 1}: ${c.label}</span></button>`).join("")}
      `;
    } else if (kind === "MODE") {
      popup.innerHTML = `
        <div style="display:flex;justify-content:space-between;font-weight:700;color:#38bdf8;margin-bottom:2px;">
          <span>SETUP — إعدادات الحاسبة</span>
          <button type="button" data-close-popup="1" style="background:none;border:none;color:#fff;cursor:pointer;">✕</button>
        </div>
        <button type="button" class="casio-menu-item" data-set-angle="DEG"><span>1: Angle Unit — Degree (DEG)</span><span>${state.angleMode === "DEG" ? "✓" : ""}</span></button>
        <button type="button" class="casio-menu-item" data-set-angle="RAD"><span>2: Angle Unit — Radian (RAD)</span><span>${state.angleMode === "RAD" ? "✓" : ""}</span></button>
        <button type="button" class="casio-menu-item" data-set-fmt="NORM"><span>3: Number Format — Normal</span><span>${state.numFormat === "NORM" ? "✓" : ""}</span></button>
        <button type="button" class="casio-menu-item" data-set-fmt="SCI"><span>4: Number Format — Scientific</span><span>${state.numFormat === "SCI" ? "✓" : ""}</span></button>
        <button type="button" class="casio-menu-item" data-set-fmt="FIX"><span>5: Number Format — Fix (4 dec)</span><span>${state.numFormat === "FIX" ? "✓" : ""}</span></button>
      `;
    } else if (kind === "CALC_PROMPT") {
      popup.innerHTML = `
        <div style="font-weight:700;color:#fbbf24;margin-bottom:4px;">CALC — عوض قيمة المتغير X:</div>
        <div style="display:flex;gap:6px;">
          <input type="number" step="any" id="casioCalcXInput" value="${state.vars.X || 1}" style="flex:1;padding:4px 8px;border-radius:6px;border:1px solid #38bdf8;background:#090d16;color:#fff;font-family:monospace;" />
          <button type="button" id="casioCalcXConfirm" style="padding:4px 10px;border-radius:6px;border:none;background:#0284c7;color:#fff;font-weight:700;cursor:pointer;">احسب =</button>
        </div>
      `;
    }

    popup.classList.add("open");

    const closeBtn = popup.querySelector("[data-close-popup]");
    if (closeBtn) closeBtn.onclick = () => popup.classList.remove("open");

    popup.querySelectorAll("[data-const-idx]").forEach(btn => {
      btn.onclick = () => {
        const c = CHEM_CONSTANTS[Number(btn.getAttribute("data-const-idx"))];
        popup.classList.remove("open");
        if (c) insertToken(c.val);
      };
    });

    popup.querySelectorAll("[data-conv-idx]").forEach(btn => {
      btn.onclick = () => {
        const conv = CHEM_CONVERSIONS[Number(btn.getAttribute("data-conv-idx"))];
        popup.classList.remove("open");
        if (!conv) return;
        const curEv = state.tokens.length ? evaluateExpression(tokensToPlainExpr(state.tokens)) : { ok: true, numVal: state.lastNumVal };
        if (curEv.ok) {
          const out = conv.fn(curEv.numVal);
          state.lastNumVal = out;
          state.vars.Ans = out;
          state.lastExactFrac = decimalToSimpleFraction(out);
          state.showingFraction = false;
          state.engShiftSteps = 0;
          state.subNote = conv.label;
          state.resultLatex = formatResultLatex(out, state.lastExactFrac, false, 0, false);
          refreshScreen();
        }
      };
    });

    popup.querySelectorAll("[data-set-angle]").forEach(btn => {
      btn.onclick = () => {
        state.angleMode = btn.getAttribute("data-set-angle");
        popup.classList.remove("open");
        refreshScreen();
      };
    });

    popup.querySelectorAll("[data-set-fmt]").forEach(btn => {
      btn.onclick = () => {
        state.numFormat = btn.getAttribute("data-set-fmt");
        popup.classList.remove("open");
        state.resultLatex = formatResultLatex(state.lastNumVal, state.lastExactFrac, state.showingFraction, state.engShiftSteps, false);
        refreshScreen();
      };
    });

    const calcConfirm = document.getElementById("casioCalcXConfirm");
    if (calcConfirm) {
      const inp = document.getElementById("casioCalcXInput");
      if (inp) setTimeout(() => inp.focus(), 40);
      const runCalc = () => {
        const xv = parseFloat(inp.value) || 0;
        state.vars.X = xv;
        popup.classList.remove("open");
        const ev = evaluateExpression(tokensToPlainExpr(state.tokens), xv);
        applyEvalOutcome(ev, `X=${xv}`);
      };
      calcConfirm.onclick = runCalc;
      if (inp) inp.onkeydown = (e) => { if (e.key === "Enter") runCalc(); };
    }
  }

  function refreshScreen() {
    if (!winEl) return;
    document.getElementById("indShift").className = `casio-ind ${state.shift ? "shift-on" : ""}`;
    document.getElementById("indAlpha").className = `casio-ind ${state.alpha ? "alpha-on" : ""}`;
    document.getElementById("indSto").className = `casio-ind ${(state.stoPending || state.rclPending) ? "on" : ""}`;
    document.getElementById("indSto").textContent = state.rclPending ? "RCL" : "STO";
    document.getElementById("indAngle").textContent = state.angleMode;
    document.getElementById("indFmt").textContent = state.numFormat;
    document.getElementById("indMem").className = `casio-ind ${state.vars.M !== 0 ? "on" : ""}`;

    const exprBox = document.getElementById("casioLcdExpr");
    exprBox.innerHTML = exprToTextbookLatex(state.tokens, state.cursor);

    const resBox = document.getElementById("casioLcdResult");
    let renderedRes = state.resultLatex;
    if (window.katex) {
      try {
        renderedRes = window.katex.renderToString(state.resultLatex, { throwOnError: false, strict: false });
      } catch (_) {}
    }
    resBox.innerHTML = `${state.subNote ? `<span class="casio-lcd-subnote">${state.subNote}</span>` : ""}<span>${renderedRes}</span>`;
  }

  function clearTempModifiers() {
    state.shift = false;
    state.alpha = false;
  }

  function insertToken(tok) {
    state.tokens.splice(state.cursor, 0, tok);
    state.cursor++;
    state.engShiftSteps = 0;
    clearTempModifiers();
    refreshScreen();
  }

  function handleStoreOrRecallVar(varName) {
    if (state.stoPending) {
      state.stoPending = false;
      state.vars[varName] = state.lastNumVal;
      state.subNote = `Ans ⟶ ${varName}`;
      clearTempModifiers();
      refreshScreen();
      return true;
    }
    if (state.rclPending) {
      state.rclPending = false;
      const v = state.vars[varName] || 0;
      state.lastNumVal = v;
      state.subNote = `${varName} =`;
      state.resultLatex = formatResultLatex(v, decimalToSimpleFraction(v), false, 0, false);
      clearTempModifiers();
      refreshScreen();
      return true;
    }
    return false;
  }

  function applyEvalOutcome(ev, noteOverride) {
    if (!ev.ok) {
      state.subNote = "";
      state.resultLatex = `\\text{${ev.error || "Math ERROR"}}`;
      clearTempModifiers();
      refreshScreen();
      return;
    }
    state.lastNumVal = ev.numVal;
    state.lastExactFrac = ev.exactFrac || null;
    state.vars.Ans = ev.numVal;
    if (ev.isSolveResult) {
      state.vars.X = ev.numVal;
      state.showingFraction = false;
      state.subNote = `L−R = ${ev.lMinusR}`;
    } else {
      state.showingFraction = !!ev.exactFrac;
      state.subNote = noteOverride || "";
    }
    state.engShiftSteps = 0;
    state.resultLatex = formatResultLatex(ev.numVal, state.lastExactFrac, state.showingFraction, 0, !!ev.isSolveResult);

    if (state.tokens.length > 0) {
      state.history.push({
        tokens: state.tokens.slice(),
        numVal: ev.numVal,
        exactFrac: state.lastExactFrac,
        resultLatex: state.resultLatex
      });
      if (state.history.length > 30) state.history.shift();
      state.histIdx = state.history.length;
    }
    clearTempModifiers();
    refreshScreen();
  }

  function pressKey(keyId) {
    if (window.CHEM101_FOCUS) window.CHEM101_FOCUS.playClick();

    if (keyId === "SHIFT") {
      state.shift = !state.shift;
      if (state.shift) state.alpha = false;
      refreshScreen();
      return;
    }
    if (keyId === "ALPHA") {
      state.alpha = !state.alpha;
      if (state.alpha) state.shift = false;
      refreshScreen();
      return;
    }
    if (keyId === "MODE") {
      clearTempModifiers();
      renderPopupMenu("MODE");
      return;
    }
    if (keyId === "LEFT") {
      state.cursor = Math.max(0, state.cursor - 1);
      refreshScreen();
      return;
    }
    if (keyId === "RIGHT") {
      state.cursor = Math.min(state.tokens.length, state.cursor + 1);
      refreshScreen();
      return;
    }
    if (keyId === "UP") {
      if (state.history.length > 0) {
        state.histIdx = Math.max(0, state.histIdx - 1);
        const h = state.history[state.histIdx];
        if (h) {
          state.tokens = h.tokens.slice();
          state.cursor = state.tokens.length;
          state.lastNumVal = h.numVal;
          state.lastExactFrac = h.exactFrac;
          state.resultLatex = h.resultLatex;
          refreshScreen();
        }
      }
      return;
    }
    if (keyId === "DOWN") {
      if (state.history.length > 0) {
        state.histIdx = Math.min(state.history.length - 1, state.histIdx + 1);
        const h = state.history[state.histIdx];
        if (h) {
          state.tokens = h.tokens.slice();
          state.cursor = state.tokens.length;
          state.resultLatex = h.resultLatex;
          refreshScreen();
        }
      }
      return;
    }

    // AC / DEL
    if (keyId === "AC") {
      renderPopupMenu(null);
      state.tokens = [];
      state.cursor = 0;
      state.subNote = "";
      state.resultLatex = "0";
      state.stoPending = false;
      state.rclPending = false;
      clearTempModifiers();
      refreshScreen();
      return;
    }
    if (keyId === "DEL") {
      if (state.cursor > 0) {
        state.tokens.splice(state.cursor - 1, 1);
        state.cursor--;
      }
      clearTempModifiers();
      refreshScreen();
      return;
    }

    // CALC / SOLVE / "="
    if (keyId === "CALC") {
      if (state.shift) {
        // SHIFT + CALC => SOLVE for X!
        const res = solveForX(tokensToPlainExpr(state.tokens));
        applyEvalOutcome(res);
      } else if (state.alpha) {
        // ALPHA + CALC => "=" inside equation!
        insertToken("=");
      } else {
        clearTempModifiers();
        renderPopupMenu("CALC_PROMPT");
      }
      return;
    }

    // OPTN -> Quick X / = / Constants menu
    if (keyId === "OPTN") {
      clearTempModifiers();
      renderPopupMenu(state.shift ? "CONV" : "CONST");
      return;
    }

    // S⇔D (Exact Fraction ⇄ Decimal Toggle)
    if (keyId === "SD") {
      if (state.lastExactFrac) {
        state.showingFraction = !state.showingFraction;
      } else {
        state.showingFraction = false;
      }
      state.engShiftSteps = 0;
      const isSolve = state.subNote.startsWith("L−R");
      state.resultLatex = formatResultLatex(state.lastNumVal, state.lastExactFrac, state.showingFraction, 0, isSolve);
      clearTempModifiers();
      refreshScreen();
      return;
    }

    // ENG (Engineering Notation ×10^3, ×10^-3)
    if (keyId === "ENG") {
      state.showingFraction = false;
      state.engShiftSteps += state.shift ? -1 : 1;
      if (state.engShiftSteps === 0) state.engShiftSteps = state.shift ? -1 : 1;
      const isSolve = state.subNote.startsWith("L−R");
      state.resultLatex = formatResultLatex(state.lastNumVal, state.lastExactFrac, false, state.engShiftSteps, isSolve);
      clearTempModifiers();
      refreshScreen();
      return;
    }

    // STO / RCL / M+
    if (keyId === "STO") {
      if (state.shift) {
        state.rclPending = true;
        state.stoPending = false;
      } else {
        state.stoPending = true;
        state.rclPending = false;
      }
      clearTempModifiers();
      refreshScreen();
      return;
    }
    if (keyId === "MPLUS") {
      if (state.alpha) {
        if (!handleStoreOrRecallVar("M")) insertToken("M");
        return;
      }
      const ev = state.tokens.length ? evaluateExpression(tokensToPlainExpr(state.tokens)) : { ok: true, numVal: state.lastNumVal };
      if (ev.ok) {
        state.vars.M += state.shift ? -ev.numVal : ev.numVal;
        state.subNote = state.shift ? "M−" : "M+";
        state.resultLatex = formatResultLatex(ev.numVal, ev.exactFrac, false, 0, false);
      }
      clearTempModifiers();
      refreshScreen();
      return;
    }

    // Scientific Keys with SHIFT / ALPHA secondaries
    if (keyId === "FRAC") { insertToken("/"); return; }
    if (keyId === "SQRT") { insertToken(state.shift ? "cbrt(" : "sqrt("); return; }
    if (keyId === "SQR")  { insertToken(state.shift ? "^(3)" : "^(2)"); return; }
    if (keyId === "POW")  { insertToken("^("); return; }
    if (keyId === "LOG")  { insertToken(state.shift ? "10^(" : "log("); return; }
    if (keyId === "LN")   { insertToken(state.shift ? "e^(" : "ln("); return; }
    if (keyId === "LOGB") { insertToken("logbase("); return; }
    if (keyId === "INV")  { insertToken(state.shift ? "!" : "^(-1)"); return; }

    if (keyId === "NEG") {
      if (state.alpha || state.stoPending || state.rclPending) {
        if (!handleStoreOrRecallVar("A")) insertToken("A");
        return;
      }
      insertToken("-");
      return;
    }
    if (keyId === "SIN") {
      if (state.alpha || state.stoPending || state.rclPending) {
        if (!handleStoreOrRecallVar("D")) insertToken("D");
        return;
      }
      insertToken(state.shift ? "asin(" : "sin(");
      return;
    }
    if (keyId === "COS") {
      if (state.alpha || state.stoPending || state.rclPending) {
        if (!handleStoreOrRecallVar("E")) insertToken("E");
        return;
      }
      insertToken(state.shift ? "acos(" : "cos(");
      return;
    }
    if (keyId === "TAN") {
      if (state.alpha || state.stoPending || state.rclPending) {
        if (!handleStoreOrRecallVar("F")) insertToken("F");
        return;
      }
      insertToken(state.shift ? "atan(" : "tan(");
      return;
    }
    if (keyId === "LPAREN") {
      if (state.shift) { insertToken("/100"); return; }
      if (state.alpha || state.stoPending || state.rclPending) {
        if (!handleStoreOrRecallVar("B")) insertToken("B");
        return;
      }
      insertToken("(");
      return;
    }
    if (keyId === "RPAREN") {
      // Exact Casio fx-991EX shortcut: ALPHA + ) => X!
      if (state.alpha || state.stoPending || state.rclPending) {
        if (!handleStoreOrRecallVar("X")) insertToken("X");
        return;
      }
      if (state.shift) { insertToken(","); return; }
      insertToken(")");
      return;
    }
    if (keyId === "XVAR") {
      if (state.shift) { insertToken("="); return; }
      if (!handleStoreOrRecallVar("X")) insertToken("X");
      return;
    }

    // Digits 7 & 8 have SHIFT+7 = CONST, SHIFT+8 = CONV!
    if (keyId === "7" && state.shift) {
      clearTempModifiers();
      renderPopupMenu("CONST");
      return;
    }
    if (keyId === "8" && state.shift) {
      clearTempModifiers();
      renderPopupMenu("CONV");
      return;
    }
    if (keyId === "9" && state.shift) {
      state.vars = { Ans: 0, X: 0, Y: 0, A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, M: 0 };
      state.subNote = "Memory Cleared";
      clearTempModifiers();
      refreshScreen();
      return;
    }

    if (keyId === "EXP10") {
      if (state.shift) { insertToken("π"); return; }
      if (state.alpha) { insertToken("e"); return; }
      insertToken("*10^(");
      return;
    }
    if (keyId === "DOT") {
      if (state.shift) { insertToken(String(Math.round(Math.random() * 1000) / 1000)); return; }
      insertToken(".");
      return;
    }
    if (keyId === "ANS") {
      insertToken("Ans");
      return;
    }
    if (keyId === "EQ") {
      if (state.alpha) { insertToken("="); return; }
      const raw = tokensToPlainExpr(state.tokens);
      const ev = evaluateExpression(raw);
      applyEvalOutcome(ev);
      return;
    }

    // Standard digits & operators
    const directMap = {
      "0": "0", "1": "1", "2": "2", "3": "3", "4": "4",
      "5": "5", "6": "6", "7": "7", "8": "8", "9": "9",
      "MUL": "*", "DIV": "÷", "ADD": "+", "SUB": "-"
    };
    if (directMap[keyId]) {
      insertToken(directMap[keyId]);
    }
  }

  function fnCell(keyId, mainLbl, shiftLbl, alphaLbl, extraCls) {
    return `
      <div class="casio-key-wrap">
        <div class="casio-sub-lbls">
          ${shiftLbl ? `<span class="sub-s">${shiftLbl}</span>` : ""}
          ${alphaLbl ? `<span class="sub-a">${alphaLbl}</span>` : ""}
        </div>
        <button type="button" class="casio-fn-key ${extraCls || ""}" data-ckey="${keyId}">${mainLbl}</button>
      </div>`;
  }

  function numCell(keyId, mainLbl, shiftLbl, alphaLbl, extraCls) {
    return `
      <div class="casio-key-wrap">
        <div class="casio-sub-lbls">
          ${shiftLbl ? `<span class="sub-s">${shiftLbl}</span>` : ""}
          ${alphaLbl ? `<span class="sub-a">${alphaLbl}</span>` : ""}
        </div>
        <button type="button" class="casio-num-key ${extraCls || ""}" data-ckey="${keyId}">${mainLbl}</button>
      </div>`;
  }

  function ensureMounted() {
    if (winEl) return winEl;

    const el = document.createElement("aside");
    el.id = "floatingSciCalc";
    el.className = "casio-calc-window";
    el.setAttribute("aria-label", "آلة حاسبة علمية احترافية Casio fx-991EX / ROCO");

    el.innerHTML = `
      <div class="casio-top-bezel" id="casioDragHandle">
        <div class="casio-brand-col">
          <span class="casio-brand-name">CASIO / ROCO</span>
          <span class="casio-model-sub">fx-991EX • اسحب ⤡ للحجم</span>
        </div>
        <div class="casio-win-btns">
          <div class="casio-size-pill" title="تصغير أو تكبير حجم الحاسبة بحرية">
            <button type="button" class="casio-sz-btn" id="casioZoomOut" title="تصغير الحاسبة">−</button>
            <span class="casio-sz-pct" id="casioZoomPct" title="اضغط للتبديل بين الأحجام الجاهزة">${Math.round(state.scale * 100)}%</span>
            <button type="button" class="casio-sz-btn" id="casioZoomIn" title="تكبير الحاسبة">+</button>
          </div>
          <button type="button" class="casio-win-btn" id="casioMinBtn" title="طيّ لوحة الأزرار">—</button>
          <button type="button" class="casio-win-btn" id="casioCloseBtn" title="إغلاق الحاسبة">✕</button>
        </div>
      </div>

      <div class="casio-lcd-frame">
        <div class="casio-lcd-status">
          <div class="casio-ind-group">
            <span class="casio-ind" id="indShift">S</span>
            <span class="casio-ind" id="indAlpha">A</span>
            <span class="casio-ind" id="indSto">STO</span>
            <span class="casio-ind on" id="indMem">M</span>
          </div>
          <div class="casio-ind-group">
            <span id="indAngle">DEG</span>
            <span>•</span>
            <span id="indFmt">NORM</span>
            <span>Math ▲▼</span>
          </div>
        </div>
        <div class="casio-lcd-expr" id="casioLcdExpr"></div>
        <div class="casio-lcd-result" id="casioLcdResult">0</div>
        <div class="casio-popup-menu" id="casioPopupMenu"></div>
      </div>

      <div class="casio-body">
        <!-- Top Modifier & Replay D-Pad Row -->
        <div class="casio-ctrl-row">
          <button type="button" class="casio-mod-btn shift" data-ckey="SHIFT">SHIFT</button>
          <button type="button" class="casio-mod-btn alpha" data-ckey="ALPHA">ALPHA</button>
          <div class="casio-dpad" role="group" aria-label="Replay Cursor & History">
            <span></span>
            <button type="button" data-ckey="UP" title="السجل السابق">▲</button>
            <span></span>
            <button type="button" data-ckey="LEFT" title="تحريك المؤشر يساراً">◀</button>
            <button type="button" data-ckey="DOWN" title="السجل التالي">▼</button>
            <button type="button" data-ckey="RIGHT" title="تحريك المؤشر يميناً">▶</button>
          </div>
          <button type="button" class="casio-mod-btn" data-ckey="MODE">MODE</button>
          <button type="button" class="casio-mod-btn" data-ckey="OPTN" title="ثوابت الكيمياء السريعة">CONST</button>
        </div>

        <!-- 6-Column Scientific Functions Grid -->
        <div class="casio-sci-grid">
          ${fnCell("CALC", "CALC", "SOLVE", "=", "solve-highlight")}
          ${fnCell("XVAR", "X", "=", "")}
          ${fnCell("FRAC", "□/□", "", "")}
          ${fnCell("SQRT", "√□", "∛□", "")}
          ${fnCell("SQR", "x²", "x³", "")}
          ${fnCell("POW", "x^□", "", "")}

          ${fnCell("LOG", "log", "10ˣ", "")}
          ${fnCell("LN", "ln", "eˣ", "")}
          ${fnCell("LOGB", "logₐ□", "", "")}
          ${fnCell("NEG", "(−)", "", "A")}
          ${fnCell("INV", "x⁻¹", "x!", "")}
          ${fnCell("SIN", "sin", "sin⁻¹", "D")}

          ${fnCell("COS", "cos", "cos⁻¹", "E")}
          ${fnCell("TAN", "tan", "tan⁻¹", "F")}
          ${fnCell("STO", "STO", "RCL", "")}
          ${fnCell("ENG", "ENG", "←", "")}
          ${fnCell("LPAREN", "(", "%", "B")}
          ${fnCell("RPAREN", ")", ",", "X")}

          ${fnCell("SD", "S⇔D", "", "")}
          ${fnCell("MPLUS", "M+", "M−", "M")}
        </div>

        <!-- 5-Column Main Keypad (Casio Red DEL/AC) -->
        <div class="casio-num-grid">
          ${numCell("7", "7", "CONST", "")}
          ${numCell("8", "8", "CONV", "")}
          ${numCell("9", "9", "CLR", "")}
          ${numCell("DEL", "DEL", "", "", "del-ac-key")}
          ${numCell("AC", "AC", "", "", "del-ac-key")}

          ${numCell("4", "4", "", "")}
          ${numCell("5", "5", "", "")}
          ${numCell("6", "6", "", "")}
          ${numCell("MUL", "×", "", "", "op-key")}
          ${numCell("DIV", "÷", "", "", "op-key")}

          ${numCell("1", "1", "", "")}
          ${numCell("2", "2", "", "")}
          ${numCell("3", "3", "", "")}
          ${numCell("ADD", "+", "", "", "op-key")}
          ${numCell("SUB", "−", "", "", "op-key")}

          ${numCell("0", "0", "", "")}
          ${numCell("DOT", ".", "Ran#", "")}
          ${numCell("EXP10", "×10ˣ", "π", "e", "op-key")}
          ${numCell("ANS", "Ans", "", "", "op-key")}
          ${numCell("EQ", "=", "", "=", "eq-key")}
        </div>
      </div>

      <div class="casio-resize-grip grip-se" id="casioGripSE" title="اسحب لتكبير أو تصغير الحاسبة">⤡</div>
      <div class="casio-resize-grip grip-sw" id="casioGripSW" title="اسحب لتكبير أو تصغير الحاسبة">⤢</div>
    `;

    el.style.setProperty("--cs", String(state.scale));
    document.body.appendChild(el);
    winEl = el;

    const applyScale = (nextScale, opts) => {
      const maxViewportScale = Math.max(0.55, Math.min(1.30, (window.innerWidth - 16) / 342));
      const s = Math.round(Math.max(0.55, Math.min(maxViewportScale, Number(nextScale) || 0.85)) * 100) / 100;
      state.scale = s;
      el.style.setProperty("--cs", String(s));
      const pctEl = document.getElementById("casioZoomPct");
      if (pctEl) pctEl.textContent = `${Math.round(s * 100)}%`;
      if (state.minimized) {
        state.minimized = false;
        el.classList.remove("minimized");
        const minBtn = document.getElementById("casioMinBtn");
        if (minBtn) minBtn.textContent = "—";
      }
      if (!(opts && opts.skipClamp) && el.style.left && el.style.left !== "auto") {
        const r = el.getBoundingClientRect();
        const nx = Math.max(6, Math.min(window.innerWidth - r.width - 6, r.left));
        const ny = Math.max(6, Math.min(window.innerHeight - r.height - 6, r.top));
        state.posX = nx;
        state.posY = ny;
        el.style.left = `${nx}px`;
        el.style.top = `${ny}px`;
      }
      saveScalePref(s);
      return s;
    };
    el._applyScale = applyScale;

    el.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ckey]");
      if (btn) pressKey(btn.getAttribute("data-ckey"));
    });

    document.getElementById("casioZoomOut").onclick = (e) => {
      e.stopPropagation();
      applyScale(state.scale - 0.08);
    };
    document.getElementById("casioZoomIn").onclick = (e) => {
      e.stopPropagation();
      applyScale(state.scale + 0.08);
    };
    document.getElementById("casioZoomPct").onclick = (e) => {
      e.stopPropagation();
      const presets = [0.62, 0.78, 0.92, 1.12];
      const next = presets.find(p => p > state.scale + 0.03) || presets[0];
      applyScale(next);
    };

    document.getElementById("casioCloseBtn").onclick = () => toggleCalculator(false);
    document.getElementById("casioMinBtn").onclick = () => {
      state.minimized = !state.minimized;
      el.classList.toggle("minimized", state.minimized);
      document.getElementById("casioMinBtn").textContent = state.minimized ? "⤢" : "—";
    };

    // Smooth Viewport-Clamped Dragging
    const handle = document.getElementById("casioDragHandle");
    let dragPtr = null, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button, .casio-size-pill")) return;
      e.preventDefault();
      dragPtr = e.pointerId;
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}
      const r = el.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      el.style.bottom = "auto"; el.style.right = "auto";
      el.style.left = `${ox}px`; el.style.top = `${oy}px`;
    });
    handle.addEventListener("pointermove", (e) => {
      if (dragPtr === null || e.pointerId !== dragPtr) return;
      const r = el.getBoundingClientRect();
      const nx = Math.max(6, Math.min(window.innerWidth - r.width - 6, ox + (e.clientX - sx)));
      const ny = Math.max(6, Math.min(window.innerHeight - r.height - 6, oy + (e.clientY - sy)));
      state.posX = nx; state.posY = ny;
      el.style.left = `${nx}px`; el.style.top = `${ny}px`;
    });
    const endDrag = (e) => {
      if (dragPtr === null || e.pointerId !== dragPtr) return;
      try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
      dragPtr = null;
    };
    handle.addEventListener("pointerup", endDrag);
    handle.addEventListener("pointercancel", endDrag);

    // Smooth Free Corner Drag-to-Resize (Both Bottom-Right ⤡ and Bottom-Left ⤢)
    const bindResizeGrip = (gripEl, isSW) => {
      if (!gripEl) return;
      let rPtr = null, rx0 = 0, ry0 = 0, startW = 0, startH = 0, startScale = 0.85, anchorRight = 0, anchorTop = 0, anchorLeft = 0;
      gripEl.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        rPtr = e.pointerId;
        try { gripEl.setPointerCapture(e.pointerId); } catch (_) {}
        const r = el.getBoundingClientRect();
        rx0 = e.clientX;
        ry0 = e.clientY;
        startW = Math.max(120, r.width);
        startH = Math.max(160, r.height);
        startScale = state.scale;
        anchorLeft = r.left;
        anchorRight = r.right;
        anchorTop = r.top;
        el.style.bottom = "auto";
        el.style.right = "auto";
        el.style.left = `${anchorLeft}px`;
        el.style.top = `${anchorTop}px`;
      });
      gripEl.addEventListener("pointermove", (e) => {
        if (rPtr === null || e.pointerId !== rPtr) return;
        const dx = isSW ? (rx0 - e.clientX) : (e.clientX - rx0);
        const dy = e.clientY - ry0;
        const ratioW = (startW + dx) / startW;
        const ratioH = (startH + dy) / startH;
        const ratio = (ratioW * 0.65) + (ratioH * 0.35);
        applyScale(startScale * ratio, { skipClamp: isSW });
        if (isSW) {
          const nr = el.getBoundingClientRect();
          const newLeft = Math.max(6, Math.min(window.innerWidth - nr.width - 6, anchorRight - nr.width));
          const newTop = Math.max(6, Math.min(window.innerHeight - nr.height - 6, anchorTop));
          state.posX = newLeft;
          state.posY = newTop;
          el.style.left = `${newLeft}px`;
          el.style.top = `${newTop}px`;
        }
      });
      const endResize = (e) => {
        if (rPtr === null || e.pointerId !== rPtr) return;
        try { gripEl.releasePointerCapture(e.pointerId); } catch (_) {}
        rPtr = null;
      };
      gripEl.addEventListener("pointerup", endResize);
      gripEl.addEventListener("pointercancel", endResize);
    };
    bindResizeGrip(document.getElementById("casioGripSE"), false);
    bindResizeGrip(document.getElementById("casioGripSW"), true);

    // Desktop Physical Keyboard Support when Calculator is Open (ignoring active text inputs)
    window.addEventListener("keydown", (e) => {
      if (!state.open || state.minimized) return;
      const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      if (e.key >= "0" && e.key <= "9") { e.preventDefault(); pressKey(e.key); }
      else if (e.key === ".") { e.preventDefault(); pressKey("DOT"); }
      else if (e.key === "+") { e.preventDefault(); pressKey("ADD"); }
      else if (e.key === "-") { e.preventDefault(); pressKey("SUB"); }
      else if (e.key === "*") { e.preventDefault(); pressKey("MUL"); }
      else if (e.key === "/") { e.preventDefault(); pressKey("FRAC"); }
      else if (e.key === "^") { e.preventDefault(); pressKey("POW"); }
      else if (e.key === "(") { e.preventDefault(); pressKey("LPAREN"); }
      else if (e.key === ")") { e.preventDefault(); pressKey("RPAREN"); }
      else if (e.key === "x" || e.key === "X") { e.preventDefault(); insertToken("X"); }
      else if (e.key === "=") { e.preventDefault(); insertToken("="); }
      else if (e.key === "Enter") { e.preventDefault(); pressKey("EQ"); }
      else if (e.key === "Backspace") { e.preventDefault(); pressKey("DEL"); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); pressKey("LEFT"); }
      else if (e.key === "ArrowRight") { e.preventDefault(); pressKey("RIGHT"); }
      else if (e.key === "ArrowUp") { e.preventDefault(); pressKey("UP"); }
      else if (e.key === "ArrowDown") { e.preventDefault(); pressKey("DOWN"); }
      else if (e.key === "Escape") { e.preventDefault(); pressKey("AC"); }
    });

    refreshScreen();
    return el;
  }

  function toggleCalculator(forceState) {
    const el = ensureMounted();
    state.open = typeof forceState === "boolean" ? forceState : !state.open;
    el.classList.toggle("open", state.open);
    if (state.open) refreshScreen();
    toggleListeners.forEach(fn => { try { fn(state.open); } catch (_) {} });
  }

  window.CHEM101_CASIO = {
    toggleCalculator,
    isCalculatorOpen: () => state.open,
    onCalculatorToggle: (fn) => { if (typeof fn === "function") toggleListeners.push(fn); },
    setScale: (s) => { const el = ensureMounted(); return el._applyScale ? el._applyScale(s) : state.scale; },
    evaluateExpression,
    solveForX,
    pressKey,
    getState: () => state
  };

  // Seamlessly replace legacy calculator hooks on CHEM101_TOOLS so every button in the app opens Casio fx-991EX!
  if (window.CHEM101_TOOLS) {
    window.CHEM101_TOOLS.toggleCalculator = toggleCalculator;
    window.CHEM101_TOOLS.isCalculatorOpen = () => state.open;
    window.CHEM101_TOOLS.onCalculatorToggle = (fn) => { if (typeof fn === "function") toggleListeners.push(fn); };
  }
})();
