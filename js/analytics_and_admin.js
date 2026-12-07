/**
 * CHEM 101 Super-Platform — Deep Analytics (#41–#50) & Password-Protected Admin Panel (🔒)
 * - Analytics: 8-Chapter SVG Radar, Topic Weakness Heatmap, Predicted Final Score /40,
 *   Time vs Accuracy Diagnostic, Mock History SVG Trend, GitHub Activity Heatmap,
 *   Weakest 3 Concepts, Coverage vs Mastery Dual Bars, Printable Report + M5 Rescue Sheet.
 * - Admin Panel: SHA-256 Password Auth (Zero Plaintext), Live AI Config & Connection Tester,
 *   Non-Destructive Question CRUD + Updated JS Exporter, Student Error Reports (#97),
 *   Top Announcement Banner & Feature Toggles.
 */
(function () {
  "use strict";

  const MOCK_DIST = { 1: 1, 2: 4, 3: 5, 4: 3, 5: 3, 6: 4, 7: 10, 8: 10 };

  // =========================================================================
  // PURE-JS + WEB CRYPTO SHA-256 (Guaranteed across HTTPS & Localhost)
  // =========================================================================
  // Default Admin Password Hash (SHA-256 hex digest — zero plaintext stored in source!)
  const DEFAULT_ADMIN_HASH = "06c202e5c3d646afea06520454120f5c36db8671d4e68882ece18286f06594dd";

  function sha256PureJs(asciiBytes) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];

    const l = asciiBytes.length;
    const bitLenHi = Math.floor((l * 8) / 0x100000000);
    const bitLenLo = (l * 8) >>> 0;
    const padLen = ((l + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(asciiBytes);
    buf[l] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, bitLenHi, false);
    dv.setUint32(padLen - 4, bitLenLo, false);

    const W = new Uint32Array(64);
    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(7, W[i - 15]) ^ rotr(18, W[i - 15]) ^ (W[i - 15] >>> 3);
        const s1 = rotr(17, W[i - 2]) ^ rotr(19, W[i - 2]) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(v => v.toString(16).padStart(8, "0")).join("");
  }

  async function computeSha256Hex(str) {
    const bytes = new TextEncoder().encode(String(str || ""));
    try {
      if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
        const digest = await window.crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
      }
    } catch (e) {}
    return sha256PureJs(bytes);
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // =========================================================================
  // PART 1: DEEP ANALYTICS ENGINE (#41 – #50)
  // =========================================================================
  const CONCEPT_BUCKETS = [
    { id: "sig_units", label: "التحويلات والكثافة والأرقام المعنوية (Ch 1)", re: /significant|density|celsius|kelvin|fahrenheit|homogeneous|heterogeneous|si unit/i },
    { id: "atoms_naming", label: "الذرات والنظائر والتسمية الكيميائية (Ch 2)", re: /isotope|proton|neutron|anion|cation|formula of|named|empirical/i },
    { id: "stoich_limiting", label: "المولات والمتفاعل المحدّد ونسبة المردود (Ch 3)", re: /limiting|yield|moles|avogadro|combustion|grams of|percent composition/i },
    { id: "aq_redox", label: "المحاليل المائية والمعايرة والأكسدة والاختزال (Ch 4)", re: /oxidation|redox|reducing|oxidizing|titrat|precipitat|electrolyte|spectator|dilut/i },
    { id: "gases", label: "قوانين الغازات والضغط الجزئي والتدفق (Ch 5)", re: /pressure|atm|mmhg|torr|ideal gas|effusion|diffusion|partial|stp|rms/i },
    { id: "thermo", label: "الكيمياء الحرارية والمسعرات وقانون هس (Ch 6)", re: /enthalpy|Δh|Δe|specific heat|calorimet|exothermic|endothermic|internal energy|work/i },
    { id: "quantum", label: "أعداد الكم والفوتونات والتوزيع الإلكتروني (Ch 7)", re: /quantum|orbital|wavelength|frequency|photon|electron configuration|unpaired|paramagnetic/i },
    { id: "colligative", label: "الخواص التجميعية والمولالية والضغط الأسموزي (Ch 8)", re: /molality|molal|freezing|boiling|osmotic|vapor pressure|mole fraction|solubility/i }
  ];

  function getWeakestThreeConcepts(state, questionMap) {
    const counts = {};
    CONCEPT_BUCKETS.forEach(b => { counts[b.id] = { bucket: b, wrong: 0, sampleCh: Number(b.id === "sig_units" ? 1 : 3) }; });

    const badIds = new Set([
      ...Object.keys((state && state.mistakes) || {}),
      ...Object.keys((state && state.answered) || {}).filter(id => state.answered[id] && !state.answered[id].correct)
    ]);

    badIds.forEach(id => {
      const q = questionMap[id];
      if (!q) return;
      let matched = false;
      for (let b of CONCEPT_BUCKETS) {
        if (b.re.test(q.question || "")) {
          counts[b.id].wrong++;
          counts[b.id].sampleCh = q.chapter;
          matched = true;
          break;
        }
      }
      if (!matched) {
        const fallbackIdx = Math.max(0, Math.min(7, (q.chapter || 1) - 1));
        const fb = CONCEPT_BUCKETS[fallbackIdx];
        counts[fb.id].wrong++;
        counts[fb.id].sampleCh = q.chapter || 1;
      }
    });

    return Object.values(counts)
      .filter(x => x.wrong > 0)
      .sort((a, b) => b.wrong - a.wrong)
      .slice(0, 3);
  }

  function computeFullAnalytics(state, chapters, conciseChapters, questionMap, shathaChapters) {
    const perChapter = {};
    let totalBankQs = 0;
    let totalSolvedQs = 0;
    let totalMasteredQs = 0;

    for (let c = 1; c <= 8; c++) {
      const mainCh = (chapters || []).find(x => x.chapter === c);
      const conCh = (conciseChapters || []).find(x => x.chapter === c);
      const shaCh = (shathaChapters || []).find(x => x.chapter === c);
      const allQs = [
        ...((mainCh && mainCh.questions) || []),
        ...((conCh && conCh.questions) || []),
        ...((shaCh && shaCh.questions) || [])
      ];
      let solved = 0, correct = 0, mistakes = 0;
      allQs.forEach(q => {
        totalBankQs++;
        const ans = state.answered && state.answered[q.id];
        const inMistakes = !!(state.mistakes && state.mistakes[q.id]);
        if (ans) {
          solved++;
          totalSolvedQs++;
          if (ans.correct) correct++;
          if (ans.correct && !inMistakes) totalMasteredQs++;
        }
        if (inMistakes) mistakes++;
      });
      const accPct = solved > 0 ? Math.round((correct / solved) * 100) : null;
      perChapter[c] = {
        chapter: c,
        titleAr: mainCh ? mainCh.title_ar : `الشابتر ${c}`,
        total: allQs.length,
        solved,
        correct,
        mistakes,
        accPct
      };
    }

    // #43 Predicted Final Score / 40 weighted by official distribution (1,4,5,3,3,4,10,10)
    let weightedExpected = 0;
    for (let c = 1; c <= 8; c++) {
      const weight = MOCK_DIST[c];
      const st = perChapter[c];
      // Smoothed Bayesian accuracy (prior: 2 virtual attempts at 55% if untouched)
      const pSmooth = (st.correct + 1.1) / (st.solved + 2);
      weightedExpected += weight * pSmooth;
    }
    if (Array.isArray(state.mockHistory) && state.mockHistory.length > 0) {
      const recentMocks = state.mockHistory.slice(0, 3);
      const avgMock40 = recentMocks.reduce((acc, m) => acc + ((m.score / (m.total || 40)) * 40), 0) / recentMocks.length;
      weightedExpected = weightedExpected * 0.65 + avgMock40 * 0.35;
    }
    const predictedScore = Math.max(0, Math.min(40, Math.round(weightedExpected * 10) / 10));
    const predPct = Math.round((predictedScore / 40) * 100);
    const gradeLetter = predPct >= 95 ? "A+" : predPct >= 90 ? "A" : predPct >= 85 ? "B+" : predPct >= 80 ? "B" : predPct >= 75 ? "C+" : predPct >= 70 ? "C" : predPct >= 60 ? "D" : "تحتاج تعزيز";

    // #44 Time vs Accuracy Diagnostic (from state.questionTimings)
    const timings = Object.values((state && state.questionTimings) || {});
    const rightTimes = timings.filter(t => t && t.correct && t.sec > 0).map(t => t.sec);
    const wrongTimes = timings.filter(t => t && !t.correct && t.sec > 0).map(t => t.sec);
    const avg = arr => arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
    const avgRightSec = avg(rightTimes);
    const avgWrongSec = avg(wrongTimes);

    let speedDiagnosis = "حل بضعة أسئلة إضافية ليقيس النظام إيقاع سرعتك مقابل دقتك تلقائياً.";
    if (wrongTimes.length >= 2) {
      if (avgWrongSec < 25) {
        speedDiagnosis = "⚡ تشخيص السرعة: أغلب أخطائك تحدث في أقل من 25 ثانية — سببها الرئيسي «التسرّع في قراءة المطلوب أو الوحدات»!";
      } else if (avgWrongSec > 95) {
        speedDiagnosis = "⏳ تشخيص السرعة: تقضي وقتاً طويلاً على الأسئلة الخاطئة (> 95 ثانية) — استعمل قاعدة الـ 120 ثانية وتجاوز السؤال الصعب ثم عد إليه.";
      } else {
        speedDiagnosis = "✅ إيقاعك الزمني متوازن جداً (ضمن المعدل المثالي لاختبار الفاينل: 90–120 ثانية للسؤال).";
      }
    }

    const coveragePct = totalBankQs > 0 ? Math.round((totalSolvedQs / totalBankQs) * 100) : 0;
    const masteryPct = totalBankQs > 0 ? Math.round((totalMasteredQs / totalBankQs) * 100) : 0;

    return {
      perChapter,
      totalBankQs,
      totalSolvedQs,
      totalMasteredQs,
      coveragePct,
      masteryPct,
      predictedScore,
      predPct,
      gradeLetter,
      avgRightSec,
      avgWrongSec,
      speedDiagnosis,
      weakConcepts: getWeakestThreeConcepts(state, questionMap)
    };
  }

  function renderAnalyticsRadarSvg(perChapter) {
    const cx = 175, cy = 160, maxR = 104;
    const rings = [0.25, 0.5, 0.75, 1.0];
    const polar = (idx, frac) => {
      const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / 8;
      return [cx + maxR * frac * Math.cos(ang), cy + maxR * frac * Math.sin(ang)];
    };
    let polys = "";
    rings.forEach(r => {
      const pts = Array.from({ length: 8 }, (_, i) => polar(i, r).map(v => v.toFixed(1)).join(",")).join(" ");
      polys += `<polygon points="${pts}" fill="none" stroke="var(--border-strong)" stroke-width="0.9" stroke-dasharray="${r < 1 ? "3,3" : "none"}" />`;
    });
    let axes = "", labels = "", dots = "";
    const dataPts = [];
    for (let i = 0; i < 8; i++) {
      const ch = perChapter[i + 1];
      const frac = ch && ch.accPct !== null ? ch.accPct / 100 : 0.05;
      const [ax, ay] = polar(i, 1);
      axes += `<line x1="${cx}" y1="${cy}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="var(--border)" />`;
      const [dx, dy] = polar(i, Math.max(0.06, frac));
      dataPts.push(`${dx.toFixed(1)},${dy.toFixed(1)}`);
      const col = ch.accPct === null ? "var(--text-muted)" : ch.accPct >= 75 ? "var(--green)" : ch.accPct >= 50 ? "var(--amber)" : "var(--red)";
      dots += `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="4.5" fill="${col}" />`;
      const [lx, ly] = polar(i, 1.25);
      labels += `<text x="${lx.toFixed(1)}" y="${(ly - 4).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="700">Ch ${i + 1}</text>
                 <text x="${lx.toFixed(1)}" y="${(ly + 10).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="10" font-family="JetBrains Mono, monospace">${ch.accPct !== null ? ch.accPct + "%" : "—"}</text>`;
    }
    return `<svg viewBox="0 0 350 320" class="radar-svg-wrap">${polys}${axes}<polygon points="${dataPts.join(" ")}" fill="var(--accent-bg)" stroke="var(--accent)" stroke-width="2.2"/>${dots}${labels}</svg>`;
  }

  function renderMockTrendSvg(mockHistory) {
    const hist = (mockHistory || []).slice(0, 10).reverse();
    if (hist.length === 0) {
      return `<div style="padding:26px;text-align:center;color:var(--text-muted);font-size:13px;">لم تُجرِ أي اختبار فاينل تجريبي بعد — ابدأ أول محاولة ليظهر منحنى تطور درجاتك هنا 📈</div>`;
    }
    const w = 440, h = 160, padX = 36, padY = 22;
    const plotW = w - padX * 2, plotH = h - padY * 2;
    const pts = hist.map((m, i) => {
      const x = hist.length === 1 ? w / 2 : padX + (i / (hist.length - 1)) * plotW;
      const ratio = Math.max(0, Math.min(1, (m.score || 0) / (m.total || 40)));
      const y = padY + plotH * (1 - ratio);
      return { x, y, score: m.score, total: m.total || 40 };
    });
    const linePts = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const circles = pts.map((p, idx) => `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="var(--accent)" />
      <text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-family="JetBrains Mono, monospace">${p.score}/40</text>
      <text x="${p.x.toFixed(1)}" y="${h - 4}" text-anchor="middle" fill="var(--text-muted)" font-size="9.5">#${idx + 1}</text>
    `).join("");

    return `
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;max-height:185px;">
        <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--border)" stroke-dasharray="3,3" />
        <line x1="${padX}" y1="${padY + plotH / 2}" x2="${w - padX}" y2="${padY + plotH / 2}" stroke="var(--border)" stroke-dasharray="3,3" />
        <line x1="${padX}" y1="${padY + plotH}" x2="${w - padX}" y2="${padY + plotH}" stroke="var(--border)" />
        ${pts.length > 1 ? `<polyline points="${linePts}" fill="none" stroke="var(--accent)" stroke-width="2.5" />` : ""}
        ${circles}
      </svg>`;
  }

  function renderActivityHeatmapHtml(state) {
    const counts = (state.gamification && state.gamification.dailyCounts) || {};
    const cells = [];
    const now = Date.now();
    for (let d = 27; d >= 0; d--) {
      const dt = new Date(now - d * 86400000 + 3 * 3600000);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
      const c = counts[key] || 0;
      const lv = c >= 30 ? "lv3" : c >= 12 ? "lv2" : c >= 1 ? "lv1" : "";
      cells.push(`<div class="heat-cell ${lv}" title="${key}: ${c} سؤال محلول"></div>`);
    }
    return `<div class="activity-heatmap">${cells.join("")}</div>`;
  }

  function renderAnalyticsViewHtml(state, chapters, conciseChapters, questionMap, shathaChapters) {
    const data = computeFullAnalytics(state, chapters, conciseChapters, questionMap, shathaChapters);
    const m4Diag = window.CHEM101_WEAPONS
      ? window.CHEM101_WEAPONS.getMistakeDiagnosisSummary(state.mistakeReasons || {})
      : { total: 0, topReason: null };

    // #42 Weakness Heatmap cards
    let heatmapCards = "";
    for (let c = 1; c <= 8; c++) {
      const ch = data.perChapter[c];
      let bg = "var(--bg-card)", border = "var(--border)", badgeTxt = "لم يُبدأ";
      if (ch.accPct !== null) {
        if (ch.accPct >= 80) { bg = "rgba(34,197,94,0.12)"; border = "var(--green-border)"; badgeTxt = `${ch.accPct}% متقن 🟢`; }
        else if (ch.accPct >= 55) { bg = "rgba(245,158,11,0.12)"; border = "var(--amber-border)"; badgeTxt = `${ch.accPct}% متوسط 🟡`; }
        else { bg = "rgba(239,68,68,0.14)"; border = "var(--red-border)"; badgeTxt = `${ch.accPct}% يحتاج إنقاذ 🔴`; }
      }
      heatmapCards += `
        <button type="button" class="section-card" data-open-chapter="${c}" data-bank-type="main"
          style="background:${bg};border-color:${border};padding:13px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong class="mono">Ch ${c}</strong>
            <span style="font-size:11.5px;font-weight:700;">${badgeTxt}</span>
          </div>
          <div style="font-size:13px;font-weight:600;margin:4px 0;">${escapeHtml(ch.titleAr)}</div>
          <div style="font-size:11.5px;color:var(--text-muted);" class="mono">محلول: ${ch.solved}/${ch.total} • أخطاء: ${ch.mistakes}</div>
        </button>`;
    }

    const weakHtml = data.weakConcepts.length > 0
      ? data.weakConcepts.map(w => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:9px;background:var(--red-bg);border:1px solid var(--red-border);margin-bottom:7px;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:13.5px;">🎯 ${escapeHtml(w.bucket.label)}</strong>
              <div style="font-size:12px;color:var(--text-muted);">عدد نقاط التعثر المسجلة: ${w.wrong}</div>
            </div>
            <button type="button" class="btn btn-sm" data-open-chapter="${w.sampleCh}" data-bank-type="concise">تدريب مكثف ⚡</button>
          </div>`).join("")
      : `<div style="padding:14px;border-radius:10px;background:var(--green-bg);border:1px solid var(--green-border);color:var(--green);font-size:13.5px;">✨ سجلّك نظيف من نقاط الضعف المتكررة حالياً — استمر في الحل!</div>`;

    return `
      <div class="quiz-header">
        <div>
          <h2 style="margin:0;">📊 لوحة التحليلات العميقة وتوقع درجة الفاينل</h2>
          <p style="margin:3px 0 0;font-size:13px;color:var(--text-muted);">تشخيص حي لمستواك عبر ${data.totalBankQs.toLocaleString("en-US")} سؤالاً (الشاملة + المختصرة ⚡ + بنوك شذى 🌸)</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">
          <button type="button" class="btn btn-sm btn-primary" id="btnExportRescueM5">📄 ورقة الإنقاذ الشخصية PDF (M5)</button>
          <button type="button" class="btn btn-sm" id="btnPrintAnalytics">🖨️ طباعة تقرير الأداء (#50)</button>
          <button type="button" class="btn btn-sm" id="btnBackDash">→ الرئيسية</button>
        </div>
      </div>

      <!-- Top Row: #43 Predicted Score /40 + #49 Coverage vs Mastery + #44 Speed vs Accuracy -->
      <div class="dashboard-grid" style="margin-bottom:16px;">
        <div class="question-card" style="margin:0;display:flex;align-items:center;justify-content:space-between;gap:14px;">
          <div>
            <span class="ch-num">توقع الذكاء الإحصائي (#43)</span>
            <h3 style="margin:8px 0 4px;font-size:17px;">درجتك المتوقعة في الفاينل الرسمي</h3>
            <p style="margin:0;font-size:12.5px;color:var(--text-muted);">موزونة بالتوزيع المعتمد (Ch7 & Ch8 = 50% من الاختبار)</p>
            <div style="margin-top:8px;font-size:13px;font-weight:700;color:var(--accent);">التقدير المتوقع: ${data.gradeLetter} (${data.predPct}%)</div>
          </div>
          <div class="score-circle" style="flex-shrink:0;">${data.predictedScore}<span style="font-size:14px;">/40</span></div>
        </div>

        <div class="question-card" style="margin:0;">
          <h3 style="margin:0 0 10px;font-size:15.5px;">📈 التغطية مقابل الإتقان الحقيقي (#49)</h3>
          <div style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
              <span>نسبة التغطية (المحلول من إجمالي البنوك)</span>
              <strong class="mono">${data.totalSolvedQs} / ${data.totalBankQs} (${data.coveragePct}%)</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${data.coveragePct}%;background:var(--accent);"></div></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
              <span>نسبة الإتقان الصافي (صحيح وبدون أخطاء نشطة)</span>
              <strong class="mono" style="color:var(--green);">${data.totalMasteredQs} / ${data.totalBankQs} (${data.masteryPct}%)</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${data.masteryPct}%;background:var(--green);"></div></div>
          </div>
        </div>
      </div>

      <!-- Radar (#41) + Weakest 3 Concepts (#48) & M4 Root Cause -->
      <div class="radar-section-grid" style="margin-bottom:16px;">
        <div class="radar-card">
          <h3 style="margin:0 0 6px;font-size:15px;text-align:center;">🕸️ رادار الشابترات الثمانية الشامل (#41)</h3>
          ${renderAnalyticsRadarSvg(data.perChapter)}
        </div>
        <div class="diagnostic-card">
          <h3 style="margin:0 0 10px;font-size:15px;">🚨 أضعف 3 مفاهيم تحتاج تركيزك الآن (#48)</h3>
          ${weakHtml}
          <div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--bg);border:1px solid var(--border);font-size:12.5px;">
            <strong>⏱ تحليل السرعة مقابل الدقة (#44):</strong>
            <div style="margin-top:4px;color:var(--text-soft);">${escapeHtml(data.speedDiagnosis)}</div>
            ${(data.avgRightSec || data.avgWrongSec) ? `<div class="mono" style="margin-top:5px;color:var(--text-muted);">متوسط زمن الإجابة الصحيحة: ${data.avgRightSec}s &nbsp;|&nbsp; الخاطئة: ${data.avgWrongSec}s</div>` : ""}
          </div>
          ${m4Diag.topReason ? `
            <div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--amber-bg);border:1px solid var(--amber-border);font-size:12.5px;">
              <strong>🧠 تشخيص جذور أخطائك (M4):</strong> أكثر سبب تكرر لديك هو <strong>${escapeHtml(m4Diag.topReason.label)}</strong> (${m4Diag.topCount} مرات).
            </div>` : ""}
        </div>
      </div>

      <!-- #42 Chapter Weakness Heatmap -->
      <div class="question-card" style="margin-bottom:16px;">
        <h3 style="margin:0 0 10px;font-size:15.5px;">🗺️ خريطة الحرارة للشابترات الثمانية (#42 — اضغط للانتقال)</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">
          ${heatmapCards}
        </div>
      </div>

      <!-- #45 Mock Trend + #47 GitHub Activity Heatmap -->
      <div class="dashboard-grid">
        <div class="question-card" style="margin:0;">
          <h3 style="margin:0 0 8px;font-size:15px;">📉 منحنى تطور درجاتك في الفاينل التجريبي (#45)</h3>
          ${renderMockTrendSvg(state.mockHistory)}
        </div>
        <div class="question-card" style="margin:0;">
          <h3 style="margin:0 0 8px;font-size:15px;">🟩 خريطة الالتزام اليومي (آخر 28 يوماً — #47)</h3>
          <p style="margin:0 0 10px;font-size:12px;color:var(--text-muted);">كل مربع يمثل يوماً دراسياً بتوقيت الرياض — يزداد اخضراراً كلما حللت أسئلة أكثر.</p>
          ${renderActivityHeatmapHtml(state)}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // PART 2: PASSWORD-PROTECTED ADMIN PANEL (🔒) + NON-DESTRUCTIVE CRUD
  // =========================================================================
  const ADMIN_SETTINGS_KEY = "chem101_admin_settings_v1";
  const ADMIN_OVERRIDES_KEY = "chem101_admin_overrides_v1";
  const ERROR_REPORTS_KEY = "chem101_error_reports_v1";

  let adminUnlocked = false;
  let activeAdminTab = "ai"; // "ai" | "questions" | "reports" | "site"
  let adminSearchQuery = "";
  let adminSearchBank = "all"; // "all" | "main" | "concise"
  let editingQuestionId = null;

  let adminSettings = {
    passwordHash: DEFAULT_ADMIN_HASH,
    announcementText: "",
    announcementEnabled: false,
    signatureName: "سعد",
    features: {
      reels: true,
      aiTutor: true,
      prayerBar: true,
      finalCountdown: true,
      gamification: true
    }
  };

  let adminOverrides = {
    edited: {},   // { [qid]: { question, options, answer, explanation_ar } }
    added: [],    // [{ id, chapter, isConcise, question, options, answer, explanation_ar }]
    deleted: {}   // { [qid]: true }
  };

  let errorReports = []; // [{ id, qid, chapter, questionPreview, note, deviceId, createdAt, resolved }]

  try {
    const sRaw = window.localStorage.getItem(ADMIN_SETTINGS_KEY);
    if (sRaw) {
      const p = JSON.parse(sRaw);
      if (p && typeof p === "object") {
        adminSettings = Object.assign({}, adminSettings, p, {
          features: Object.assign({}, adminSettings.features, p.features || {})
        });
      }
    }
  } catch (e) {}

  try {
    const oRaw = window.localStorage.getItem(ADMIN_OVERRIDES_KEY);
    if (oRaw) {
      const p = JSON.parse(oRaw);
      if (p && typeof p === "object") {
        adminOverrides = {
          edited: p.edited || {},
          added: Array.isArray(p.added) ? p.added : [],
          deleted: p.deleted || {}
        };
      }
    }
  } catch (e) {}

  try {
    const rRaw = window.localStorage.getItem(ERROR_REPORTS_KEY);
    if (rRaw) {
      const p = JSON.parse(rRaw);
      if (Array.isArray(p)) errorReports = p;
    }
  } catch (e) {}

  function saveAdminSettings() {
    try { window.localStorage.setItem(ADMIN_SETTINGS_KEY, JSON.stringify(adminSettings)); } catch (e) {}
  }
  function saveAdminOverrides() {
    try { window.localStorage.setItem(ADMIN_OVERRIDES_KEY, JSON.stringify(adminOverrides)); } catch (e) {}
  }
  function saveErrorReports() {
    try { window.localStorage.setItem(ERROR_REPORTS_KEY, JSON.stringify(errorReports)); } catch (e) {}
  }

  /**
   * Applies Admin Panel runtime overrides onto in-memory question views without mutating disk files!
   */
  function applyOverridesToRuntime(chapters, conciseChapters, questionMap, shathaChapters) {
    // Keep pristine backup snapshot of original fields on first call so "Restore Original" works!
    const allCols = [...(chapters || []), ...(conciseChapters || []), ...(shathaChapters || [])];
    allCols.forEach(ch => {
      if (!ch._baseQuestions) {
        ch._baseQuestions = ch.questions.map(q => ({
          ref: q,
          orig: {
            question: q.question,
            options: (q.options || []).slice(),
            answer: q.answer,
            explanation_ar: q.explanation_ar
          }
        }));
      }
      // Rebuild active questions list from pristine base + overrides + added - deleted
      const rebuilt = [];
      ch._baseQuestions.forEach(({ ref, orig }) => {
        if (adminOverrides.deleted[ref.id]) {
          delete questionMap[ref.id];
          return;
        }
        const ov = adminOverrides.edited[ref.id];
        ref.question = ov && ov.question !== undefined ? ov.question : orig.question;
        ref.options = ov && Array.isArray(ov.options) ? ov.options.slice() : orig.options.slice();
        ref.answer = ov && typeof ov.answer === "number" ? ov.answer : orig.answer;
        ref.explanation_ar = ov && ov.explanation_ar !== undefined ? ov.explanation_ar : orig.explanation_ar;
        questionMap[ref.id] = ref;
        rebuilt.push(ref);
      });

      // Append admin-added questions for this chapter & bank
      adminOverrides.added.forEach(aq => {
        if (Number(aq.chapter) === ch.chapter && !!aq.isConcise === !!ch.isConcise && !adminOverrides.deleted[aq.id]) {
          const obj = {
            id: aq.id,
            chapter: Number(aq.chapter),
            qnum: rebuilt.length + 1,
            question: aq.question,
            options: aq.options.slice(),
            optionLetters: ["A", "B", "C", "D"],
            answer: Number(aq.answer) || 0,
            explanation_ar: aq.explanation_ar || "",
            isConcise: !!aq.isConcise,
            isAdminAdded: true
          };
          questionMap[obj.id] = obj;
          rebuilt.push(obj);
        }
      });

      ch.questions = rebuilt;
      ch.count = rebuilt.length;
    });
  }

  function submitQuestionReport(q, note, deviceId) {
    if (!q) return false;
    const cleanNote = String(note || "").trim();
    if (!cleanNote) return false;
    errorReports.unshift({
      id: "REP-" + Date.now(),
      qid: q.id,
      chapter: q.chapter,
      isConcise: !!q.isConcise,
      questionPreview: String(q.question || "").slice(0, 110),
      note: cleanNote,
      deviceId: deviceId || "DEV",
      createdAt: new Date().toLocaleString("ar-SA"),
      resolved: false
    });
    saveErrorReports();
    return true;
  }

  function exportUpdatedBankJs(bankKind, chapters, conciseChapters) {
    if (bankKind === "concise") {
      const outObj = {};
      (conciseChapters || []).forEach(ch => {
        const key = "ch" + ch.chapter;
        outObj[key] = ch.questions.map(q => ({
          id: q.id,
          chapter: q.chapter,
          question: q.question,
          options: {
            A: q.options[0] || "",
            B: q.options[1] || "",
            C: q.options[2] || "",
            D: q.options[3] || ""
          },
          correct: ["A", "B", "C", "D"][q.answer] || "A",
          explanation_ar: q.explanation_ar || ""
        }));
      });
      const content = "window.CONCISE_BANKS = " + JSON.stringify(outObj, null, 2) + ";\n";
      downloadTextFile("concise_data.js", content);
    } else {
      const outArr = (chapters || []).map(ch => ({
        chapter: ch.chapter,
        key: ch.key,
        title_ar: ch.title_ar,
        title_en: ch.title_en,
        count: ch.questions.length,
        questions: ch.questions.map((q, idx) => ({
          id: q.id,
          chapter: q.chapter,
          qnum: idx + 1,
          question: q.question,
          options: q.options,
          answer: q.answer,
          explanation_ar: q.explanation_ar
        }))
      }));
      const content = "window.CHEM101_CHAPTERS = " + JSON.stringify(outArr, null, 2) + ";\n";
      downloadTextFile("questions_data.js", content);
    }
  }

  function downloadTextFile(filename, content) {
    const blob = new Blob([content], { type: "application/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // =========================================================================
  // ADMIN MODAL UI & INTERACTIVE HANDLERS
  // =========================================================================
  let adminModalEl = null;
  let appCallbacks = {
    onApplyChanges: null,
    onToast: null,
    getCollections: () => ({ chapters: [], conciseChapters: [], questionMap: {} })
  };

  function ensureAdminModal() {
    if (adminModalEl) return adminModalEl;
    const backdrop = document.createElement("div");
    backdrop.id = "adminPanelModal";
    backdrop.className = "modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML = `<div class="modal-box modal-box-wide" id="adminModalInner" style="max-width:880px;max-height:90vh;overflow-y:auto;"></div>`;
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeAdminModal();
    });
    document.body.appendChild(backdrop);
    adminModalEl = backdrop;
    return backdrop;
  }

  function openAdminModal() {
    ensureAdminModal();
    renderAdminModalContents();
    adminModalEl.classList.add("open");
    const pwInp = document.getElementById("adminPassInput");
    if (pwInp) setTimeout(() => pwInp.focus(), 60);
  }

  function closeAdminModal() {
    if (adminModalEl) adminModalEl.classList.remove("open");
  }

  function renderAdminModalContents() {
    const box = document.getElementById("adminModalInner");
    if (!box) return;

    if (!adminUnlocked) {
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h3 style="margin:0;">🔒 بوابة إدارة المنصة (Admin Panel)</h3>
          <button type="button" class="btn btn-sm" id="btnAdminClose">إغلاق ✕</button>
        </div>
        <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-muted);">
          هذه اللوحة محمية بتشفير <strong>SHA-256</strong> ومخصصة لمالك المنصة فقط لإدارة وكيل الذكاء الاصطناعي وتعديل الأسئلة ومراجعة بلاغات الطلاب.
        </p>
        <form id="adminLoginForm" style="display:flex;flex-direction:column;gap:10px;max-width:420px;">
          <label style="font-size:13px;font-weight:700;">أدخل الرمز السري للأدمن:</label>
          <input type="password" class="input mono" id="adminPassInput" placeholder="••••••••" autocomplete="current-password" required />
          <div id="adminAuthError" style="display:none;color:var(--red);font-size:13px;font-weight:600;padding:8px 10px;border-radius:8px;background:var(--red-bg);border:1px solid var(--red-border);"></div>
          <div style="display:flex;gap:8px;margin-top:4px;">
            <button type="submit" class="btn btn-primary">دخول لوحة التحكم ←</button>
          </div>
        </form>
      `;
      document.getElementById("btnAdminClose").onclick = closeAdminModal;
      document.getElementById("adminLoginForm").onsubmit = async (ev) => {
        ev.preventDefault();
        const val = document.getElementById("adminPassInput").value;
        const hash = await computeSha256Hex(val);
        if (hash === adminSettings.passwordHash) {
          adminUnlocked = true;
          renderAdminModalContents();
          if (appCallbacks.onToast) appCallbacks.onToast("🔓 مرحباً بك في لوحة تحكم الأدمن");
        } else {
          const errEl = document.getElementById("adminAuthError");
          errEl.style.display = "block";
          errEl.textContent = "❌ الرمز السري غير صحيح — تم رفض الوصول.";
        }
      };
      return;
    }

    const unresolvedCount = errorReports.filter(r => !r.resolved).length;
    const aiCfg = window.CHEM101_AI ? window.CHEM101_AI.getAiConfig() : { enabled: true, mode: "auto", proxyUrl: "", apiKey: "", model: "gemini-3.5-flash" };
    const { chapters, conciseChapters } = appCallbacks.getCollections();

    let tabBodyHtml = "";

    // ---------------- TAB 1: AI TUTOR MANAGEMENT ----------------
    if (activeAdminTab === "ai") {
      tabBodyHtml = `
        <div style="display:grid;gap:12px;">
          <div style="padding:12px 14px;border-radius:11px;background:var(--accent-bg);border:1px solid var(--accent-border);font-size:13px;">
            <strong>🤖 إعدادات الوكيل الذكي «هايزنبيرج» (Gemini API):</strong><br/>
            • ليعمل الـ AI عند <strong>أصدقائك وزوار الرابط العام</strong> بأمان تام بدون كشف مفتاحك، ضع رابط الـ <code>Cloudflare Worker Proxy URL</code>.<br/>
            • أو يمكنك وضع <code>Gemini API Key</code> محلياً ليُحفظ في متصفح جهازك أنت فقط.
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">حالة الوكيل:</label>
              <select class="input" id="admAiEnabled">
                <option value="true" ${aiCfg.enabled !== false ? "selected" : ""}>مفعّل ومتاح للطلاب ✅</option>
                <option value="false" ${aiCfg.enabled === false ? "selected" : ""}>متوقف مؤقتاً ⏸</option>
              </select>
            </div>
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">وضع الاتصال:</label>
              <select class="input" id="admAiMode">
                <option value="auto" ${aiCfg.mode === "auto" ? "selected" : ""}>تلقائي ذكي (Auto)</option>
                <option value="proxy" ${aiCfg.mode === "proxy" ? "selected" : ""}>الوسيط السحابي العام (Proxy URL)</option>
                <option value="direct" ${aiCfg.mode === "direct" ? "selected" : ""}>مفتاح محلي مباشر (Direct Key)</option>
              </select>
            </div>
            <div>
              <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">نموذج Gemini:</label>
              <select class="input mono" id="admAiModel">
                <option value="gemini-3.5-flash" ${aiCfg.model === "gemini-3.5-flash" ? "selected" : ""}>gemini-3.5-flash (سريع وذكي — موصى به)</option>
                <option value="gemini-3.5-flash-lite" ${aiCfg.model === "gemini-3.5-flash-lite" ? "selected" : ""}>gemini-3.5-flash-lite (فائق السرعة)</option>
                <option value="gemini-3.1-pro-preview" ${aiCfg.model === "gemini-3.1-pro-preview" ? "selected" : ""}>gemini-3.1-pro-preview</option>
              </select>
            </div>
          </div>

          <div>
            <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">رابط الوسيط السحابي الآمن للأصدقاء (Serverless Proxy URL):</label>
            <input type="url" class="input mono" id="admAiProxyUrl" dir="ltr" value="${escapeHtml(aiCfg.proxyUrl || "")}" placeholder="https://chem101-heisenberg-proxy.<subdomain>.workers.dev" />
          </div>

          <div>
            <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">مفتاح Gemini API الشخصي (يُحفظ في متصفحك فقط ولا يُنشر للكود العام):</label>
            <input type="password" class="input mono" id="admAiKey" dir="ltr" value="${escapeHtml(aiCfg.apiKey || "")}" placeholder="AIzaSy..." autocomplete="off" />
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-primary" id="btnSaveAiCfg">حفظ إعدادات الـ AI ✓</button>
            <button type="button" class="btn" id="btnTestAiLive">🔌 اختبار اتصال الـ AI الآن</button>
          </div>

          <div id="admAiTestResult" style="display:none;padding:12px;border-radius:10px;border:1px solid var(--border);font-size:13px;"></div>
        </div>
      `;
    }
    // ---------------- TAB 2: QUESTION & EXPLANATION CRUD ----------------
    else if (activeAdminTab === "questions") {
      const allQs = [
        ...(adminSearchBank !== "concise" ? chapters.flatMap(c => c.questions) : []),
        ...(adminSearchBank !== "main" ? conciseChapters.flatMap(c => c.questions) : [])
      ];
      const qTerm = adminSearchQuery.trim().toLowerCase();
      const matched = qTerm
        ? allQs.filter(q =>
            q.id.toLowerCase().includes(qTerm) ||
            String(q.question || "").toLowerCase().includes(qTerm) ||
            String(q.explanation_ar || "").toLowerCase().includes(qTerm)
          ).slice(0, 25)
        : allQs.slice(0, 12);

      const editTarget = editingQuestionId ? allQs.find(x => x.id === editingQuestionId) : null;

      tabBodyHtml = `
        <div style="display:grid;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="font-size:13px;color:var(--text-muted);">
              إجمالي الأسئلة الفعالة: <strong class="mono">${allQs.length}</strong> • التعديلات المحفوظة: <strong class="mono">${Object.keys(adminOverrides.edited).length}</strong> • المضافة: <strong class="mono">${adminOverrides.added.length}</strong>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" id="btnAddNewQuestionModal">+ إضافة سؤال جديد</button>
              <button type="button" class="btn btn-sm" id="btnExportMainJs">⬇ تصدير questions_data.js</button>
              <button type="button" class="btn btn-sm" id="btnExportConciseJs">⬇ تصدير concise_data.js</button>
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" class="input" id="admQSearch" value="${escapeHtml(adminSearchQuery)}" placeholder="ابحث برقم المعرّف (مثل ch3_q012) أو نص السؤال الإنجليزي أو الشرح العربي..." style="flex:1;min-width:220px;" />
            <select class="input" id="admQBankFilter" style="width:170px;">
              <option value="all" ${adminSearchBank === "all" ? "selected" : ""}>كل البنوك</option>
              <option value="main" ${adminSearchBank === "main" ? "selected" : ""}>البنوك الأساسية</option>
              <option value="concise" ${adminSearchBank === "concise" ? "selected" : ""}>البنوك المختصرة ⚡</option>
            </select>
          </div>

          <div id="admEditFormSlot">
            ${editTarget ? renderQuestionEditFormHtml(editTarget, false) : ""}
          </div>

          <div style="max-height:300px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;">
            ${matched.map(q => `
              <div style="padding:10px 12px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;">
                <div style="min-width:0;flex:1;">
                  <div style="font-size:11.5px;color:var(--accent);" class="mono">${escapeHtml(q.id)} • Ch ${q.chapter} ${q.isConcise ? "⚡ مختصر" : ""}${adminOverrides.edited[q.id] ? " • [معدّل ✏️]" : ""}</div>
                  <div style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:ltr;text-align:left;">${escapeHtml(q.question)}</div>
                </div>
                <div style="display:flex;gap:5px;flex-shrink:0;">
                  <button type="button" class="btn btn-sm" data-adm-edit="${escapeHtml(q.id)}">تعديل ✏️</button>
                  <button type="button" class="btn btn-sm" data-adm-del="${escapeHtml(q.id)}" style="color:var(--red);">حذف</button>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }
    // ---------------- TAB 3: STUDENT ERROR REPORTS (#97) ----------------
    else if (activeAdminTab === "reports") {
      tabBodyHtml = errorReports.length === 0
        ? `<div style="padding:28px;text-align:center;color:var(--text-muted);">✨ صندوق البلاغات فارغ — لا توجد أخطاء مبلّغ عنها حالياً.</div>`
        : `<div style="display:grid;gap:8px;max-height:400px;overflow-y:auto;">
            ${errorReports.map(rep => `
              <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid ${rep.resolved ? "var(--border)" : "var(--amber-border)"};">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="mono" style="font-size:12px;color:var(--accent);">${escapeHtml(rep.qid)} (Ch ${rep.chapter}) • ${escapeHtml(rep.deviceId)} • ${escapeHtml(rep.createdAt)}</span>
                  <span style="font-size:11.5px;font-weight:700;color:${rep.resolved ? "var(--green)" : "var(--amber)"};">${rep.resolved ? "✓ تمت المعالجة" : "⏳ قيد المراجعة"}</span>
                </div>
                <div style="font-size:12.5px;color:var(--text-muted);direction:ltr;text-align:left;margin:4px 0;">${escapeHtml(rep.questionPreview)}</div>
                <div style="font-size:13.5px;margin:6px 0;"><strong>ملاحظة الطالب:</strong> ${escapeHtml(rep.note)}</div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-sm" data-rep-jump="${escapeHtml(rep.qid)}">فتح وتعديل السؤال ✏️</button>
                  ${!rep.resolved ? `<button type="button" class="btn btn-sm btn-primary" data-rep-resolve="${escapeHtml(rep.id)}">تمت المعالجة ✓</button>` : ""}
                </div>
              </div>
            `).join("")}
          </div>`;
    }
    // ---------------- TAB 4: ANNOUNCEMENT, FEATURES & PASSWORD ----------------
    else {
      const f = adminSettings.features;
      tabBodyHtml = `
        <div style="display:grid;gap:14px;">
          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border);">
            <h4 style="margin:0 0 8px;font-size:14px;">📢 شريط الإعلانات العلوي للطلاب</h4>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:8px;cursor:pointer;">
              <input type="checkbox" id="admAnnEnabled" ${adminSettings.announcementEnabled ? "checked" : ""} />
              إظهار شريط الإعلان أعلى المنصة
            </label>
            <input type="text" class="input" id="admAnnText" value="${escapeHtml(adminSettings.announcementText)}" placeholder="مثال: بالتوفيق يا أبطال CHEM 101! تم تحديث مراجعة الشابتر 7 و 8 🔥" />
          </div>

          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border);">
            <h4 style="margin:0 0 8px;font-size:14px;">🎛️ تفعيل / إخفاء أقسام المنصة والتوقيع</h4>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;font-size:13px;margin-bottom:10px;">
              <label><input type="checkbox" id="admFeatAi" ${f.aiTutor !== false ? "checked" : ""}/> زر هايزنبيرج الذكي 🤖</label>
              <label><input type="checkbox" id="admFeatPrayer" ${f.prayerBar !== false ? "checked" : ""}/> شريط صلاة الرياض 🕌</label>
              <label><input type="checkbox" id="admFeatCountdown" ${f.finalCountdown !== false ? "checked" : ""}/> عدّاد الفاينل 17 ديسمبر 📅</label>
              <label><input type="checkbox" id="admFeatGamif" ${f.gamification !== false ? "checked" : ""}/> نظام الـ Streak والـ XP 🔥</label>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <label style="font-size:12.5px;font-weight:700;">اسم التوقيع في الفوتر:</label>
              <input type="text" class="input" id="admSigName" value="${escapeHtml(adminSettings.signatureName || "سعد")}" style="max-width:200px;" />
            </div>
            <div style="margin-top:10px;">
              <button type="button" class="btn btn-primary btn-sm" id="btnSaveSiteSettings">حفظ إعدادات الواجهة ✓</button>
            </div>
          </div>

          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border);">
            <h4 style="margin:0 0 8px;font-size:14px;">🔑 تغيير الرمز السري للأدمن (SHA-256)</h4>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input type="password" class="input mono" id="admNewPass" placeholder="الرمز السري الجديد..." style="max-width:240px;" />
              <button type="button" class="btn btn-sm" id="btnChangeAdminPass">تحديث الرمز السري</button>
            </div>
          </div>
        </div>
      `;
    }

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="badge-ok">🔓 وضع الأدمن مفعّل</span>
          <h3 style="margin:0;">لوحة تحكم مالك المنصة</h3>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm" id="btnAdminLock">قفل اللوحة 🔒</button>
          <button type="button" class="btn btn-sm" id="btnAdminClose">إغلاق ✕</button>
        </div>
      </div>

      <div class="filter-tabs" style="margin-bottom:14px;">
        <button type="button" class="filter-tab ${activeAdminTab === "ai" ? "active" : ""}" data-adm-tab="ai">🤖 وكيل الـ AI</button>
        <button type="button" class="filter-tab ${activeAdminTab === "questions" ? "active" : ""}" data-adm-tab="questions">📝 إدارة الأسئلة</button>
        <button type="button" class="filter-tab ${activeAdminTab === "reports" ? "active" : ""}" data-adm-tab="reports">🚩 البلاغات <span class="filter-count">${unresolvedCount}</span></button>
        <button type="button" class="filter-tab ${activeAdminTab === "site" ? "active" : ""}" data-adm-tab="site">📢 الإعلانات والميزات</button>
      </div>

      ${tabBodyHtml}
    `;

    bindAdminModalEvents();
  }

  function renderQuestionEditFormHtml(q, isNew) {
    const opts = q.options || ["", "", "", ""];
    return `
      <div style="padding:14px;border-radius:12px;background:var(--bg);border:1.5px solid var(--accent);margin-bottom:10px;display:grid;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>${isNew ? "➕ إضافة سؤال جديد للبنك" : `✏️ تعديل السؤال (${escapeHtml(q.id)})`}</strong>
          <button type="button" class="btn btn-sm" id="btnCancelEditQ">إلغاء</button>
        </div>
        ${isNew ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select class="input" id="eqChapter" style="width:150px;">
              ${[1,2,3,4,5,6,7,8].map(c => `<option value="${c}">الشابتر ${c}</option>`).join("")}
            </select>
            <select class="input" id="eqBank" style="width:180px;">
              <option value="main">البنك الأساسي</option>
              <option value="concise">البنك المختصر ⚡</option>
            </select>
          </div>
        ` : ""}
        <label style="font-size:12px;font-weight:700;">نص السؤال (Question):</label>
        <textarea class="input" id="eqText" dir="ltr" style="min-height:64px;">${escapeHtml(q.question || "")}</textarea>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;" dir="ltr">
          <input type="text" class="input" id="eqOpt0" value="${escapeHtml(opts[0] || "")}" placeholder="Option A" />
          <input type="text" class="input" id="eqOpt1" value="${escapeHtml(opts[1] || "")}" placeholder="Option B" />
          <input type="text" class="input" id="eqOpt2" value="${escapeHtml(opts[2] || "")}" placeholder="Option C" />
          <input type="text" class="input" id="eqOpt3" value="${escapeHtml(opts[3] || "")}" placeholder="Option D" />
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <label style="font-size:12px;font-weight:700;">الإجابة الصحيحة:</label>
          <select class="input mono" id="eqAns" style="width:110px;">
            ${["A", "B", "C", "D"].map((ltr, idx) => `<option value="${idx}" ${Number(q.answer) === idx ? "selected" : ""}>${ltr}</option>`).join("")}
          </select>
        </div>
        <label style="font-size:12px;font-weight:700;">الشرح العربي المفصّل:</label>
        <textarea class="input" id="eqExp" style="min-height:64px;">${escapeHtml(q.explanation_ar || "")}</textarea>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-primary btn-sm" id="btnSaveQuestionForm" data-is-new="${isNew ? "1" : "0"}" data-qid="${escapeHtml(q.id || "")}">حفظ التعديلات ✓</button>
        </div>
      </div>
    `;
  }

  function bindAdminModalEvents() {
    const closeBtn = document.getElementById("btnAdminClose");
    if (closeBtn) closeBtn.onclick = closeAdminModal;
    const lockBtn = document.getElementById("btnAdminLock");
    if (lockBtn) lockBtn.onclick = () => { adminUnlocked = false; renderAdminModalContents(); };

    document.querySelectorAll("[data-adm-tab]").forEach(btn => {
      btn.onclick = () => {
        activeAdminTab = btn.getAttribute("data-adm-tab");
        editingQuestionId = null;
        renderAdminModalContents();
      };
    });

    // Tab 1: AI Save & Live Test
    const btnSaveAi = document.getElementById("btnSaveAiCfg");
    if (btnSaveAi && window.CHEM101_AI) {
      const readFormCfg = () => ({
        enabled: document.getElementById("admAiEnabled").value === "true",
        mode: document.getElementById("admAiMode").value,
        model: document.getElementById("admAiModel").value,
        proxyUrl: document.getElementById("admAiProxyUrl").value.trim(),
        apiKey: document.getElementById("admAiKey").value.trim()
      });

      btnSaveAi.onclick = () => {
        window.CHEM101_AI.saveAiConfig(readFormCfg());
        if (appCallbacks.onApplyChanges) appCallbacks.onApplyChanges();
        if (appCallbacks.onToast) appCallbacks.onToast("تم حفظ إعدادات هايزنبيرج بنجاح ✓");
      };

      const btnTest = document.getElementById("btnTestAiLive");
      if (btnTest) {
        btnTest.onclick = async () => {
          const resBox = document.getElementById("admAiTestResult");
          resBox.style.display = "block";
          resBox.style.borderColor = "var(--accent)";
          resBox.innerHTML = "⏳ جاري الاتصال الفعلي بـ Gemini API واختبار الاستجابة...";
          const cfg = readFormCfg();
          window.CHEM101_AI.saveAiConfig(cfg);
          const result = await window.CHEM101_AI.testConnectionNow(cfg);
          if (result.ok) {
            resBox.style.borderColor = "var(--green)";
            resBox.style.background = "var(--green-bg)";
            resBox.innerHTML = `✅ <strong>نجح الاتصال الحقيقي (${result.latencyMs}ms • ${result.model} عبر ${result.via}):</strong><br/>"${escapeHtml(result.reply)}"`;
          } else {
            resBox.style.borderColor = "var(--red)";
            resBox.style.background = "var(--red-bg)";
            resBox.innerHTML = `❌ <strong>فشل الاختبار:</strong> ${escapeHtml(result.error)}`;
          }
        };
      }
    }

    // Tab 2: Questions CRUD
    const qSearch = document.getElementById("admQSearch");
    if (qSearch) {
      qSearch.oninput = (e) => {
        adminSearchQuery = e.target.value;
        const pos = e.target.selectionStart;
        renderAdminModalContents();
        const el = document.getElementById("admQSearch");
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      };
    }
    const qBankSel = document.getElementById("admQBankFilter");
    if (qBankSel) {
      qBankSel.onchange = (e) => {
        adminSearchBank = e.target.value;
        renderAdminModalContents();
      };
    }

    document.querySelectorAll("[data-adm-edit]").forEach(btn => {
      btn.onclick = () => {
        editingQuestionId = btn.getAttribute("data-adm-edit");
        renderAdminModalContents();
      };
    });

    document.querySelectorAll("[data-adm-del]").forEach(btn => {
      btn.onclick = () => {
        const qid = btn.getAttribute("data-adm-del");
        adminOverrides.deleted[qid] = true;
        saveAdminOverrides();
        if (appCallbacks.onApplyChanges) appCallbacks.onApplyChanges();
        renderAdminModalContents();
        if (appCallbacks.onToast) appCallbacks.onToast(`تم إخفاء/حذف السؤال (${qid}) من العرض`);
      };
    });

    const btnAddNew = document.getElementById("btnAddNewQuestionModal");
    if (btnAddNew) {
      btnAddNew.onclick = () => {
        const slot = document.getElementById("admEditFormSlot");
        if (slot) {
          slot.innerHTML = renderQuestionEditFormHtml({ question: "", options: ["", "", "", ""], answer: 0, explanation_ar: "" }, true);
          bindQuestionFormSave();
        }
      };
    }
    bindQuestionFormSave();

    const btnExpMain = document.getElementById("btnExportMainJs");
    if (btnExpMain) {
      btnExpMain.onclick = () => {
        const { chapters, conciseChapters } = appCallbacks.getCollections();
        exportUpdatedBankJs("main", chapters, conciseChapters);
      };
    }
    const btnExpConcise = document.getElementById("btnExportConciseJs");
    if (btnExpConcise) {
      btnExpConcise.onclick = () => {
        const { chapters, conciseChapters } = appCallbacks.getCollections();
        exportUpdatedBankJs("concise", chapters, conciseChapters);
      };
    }

    // Tab 3: Reports
    document.querySelectorAll("[data-rep-jump]").forEach(btn => {
      btn.onclick = () => {
        editingQuestionId = btn.getAttribute("data-rep-jump");
        activeAdminTab = "questions";
        adminSearchQuery = editingQuestionId;
        renderAdminModalContents();
      };
    });
    document.querySelectorAll("[data-rep-resolve]").forEach(btn => {
      btn.onclick = () => {
        const rid = btn.getAttribute("data-rep-resolve");
        const rep = errorReports.find(x => x.id === rid);
        if (rep) rep.resolved = true;
        saveErrorReports();
        renderAdminModalContents();
      };
    });

    // Tab 4: Site settings & password change
    const btnSaveSite = document.getElementById("btnSaveSiteSettings");
    if (btnSaveSite) {
      btnSaveSite.onclick = () => {
        adminSettings.announcementEnabled = document.getElementById("admAnnEnabled").checked;
        adminSettings.announcementText = document.getElementById("admAnnText").value.trim();
        adminSettings.signatureName = document.getElementById("admSigName").value.trim() || "سعد";
        adminSettings.features = {
          aiTutor: document.getElementById("admFeatAi").checked,
          prayerBar: document.getElementById("admFeatPrayer").checked,
          finalCountdown: document.getElementById("admFeatCountdown").checked,
          gamification: document.getElementById("admFeatGamif").checked
        };
        saveAdminSettings();
        if (appCallbacks.onApplyChanges) appCallbacks.onApplyChanges();
        if (appCallbacks.onToast) appCallbacks.onToast("تم تحديث إعدادات المنصة بنجاح ✓");
      };
    }

    const btnChangePass = document.getElementById("btnChangeAdminPass");
    if (btnChangePass) {
      btnChangePass.onclick = async () => {
        const np = document.getElementById("admNewPass").value;
        if (!np || np.length < 4) {
          if (appCallbacks.onToast) appCallbacks.onToast("اختر رمزاً سرياً لا يقل عن 4 خانات");
          return;
        }
        adminSettings.passwordHash = await computeSha256Hex(np);
        saveAdminSettings();
        document.getElementById("admNewPass").value = "";
        if (appCallbacks.onToast) appCallbacks.onToast("🔐 تم تشفير وحفظ الرمز السري الجديد بنجاح");
      };
    }
  }

  function bindQuestionFormSave() {
    const cancel = document.getElementById("btnCancelEditQ");
    if (cancel) cancel.onclick = () => { editingQuestionId = null; renderAdminModalContents(); };

    const saveBtn = document.getElementById("btnSaveQuestionForm");
    if (saveBtn) {
      saveBtn.onclick = () => {
        const isNew = saveBtn.getAttribute("data-is-new") === "1";
        const qText = document.getElementById("eqText").value.trim();
        const opts = [
          document.getElementById("eqOpt0").value.trim(),
          document.getElementById("eqOpt1").value.trim(),
          document.getElementById("eqOpt2").value.trim(),
          document.getElementById("eqOpt3").value.trim()
        ];
        const ans = Number(document.getElementById("eqAns").value) || 0;
        const exp = document.getElementById("eqExp").value.trim();
        if (!qText || opts.some(o => !o)) {
          if (appCallbacks.onToast) appCallbacks.onToast("يرجى تعبئة نص السؤال والخيارات الأربعة");
          return;
        }
        if (isNew) {
          const chNum = Number(document.getElementById("eqChapter").value) || 1;
          const isConcise = document.getElementById("eqBank").value === "concise";
          const newId = (isConcise ? `c_ch${chNum}_adm_` : `ch${chNum}_adm_`) + Date.now().toString(36);
          adminOverrides.added.push({
            id: newId,
            chapter: chNum,
            isConcise,
            question: qText,
            options: opts,
            answer: ans,
            explanation_ar: exp
          });
        } else {
          const qid = saveBtn.getAttribute("data-qid");
          adminOverrides.edited[qid] = {
            question: qText,
            options: opts,
            answer: ans,
            explanation_ar: exp
          };
        }
        saveAdminOverrides();
        editingQuestionId = null;
        if (appCallbacks.onApplyChanges) appCallbacks.onApplyChanges();
        renderAdminModalContents();
        if (appCallbacks.onToast) appCallbacks.onToast("تم حفظ السؤال وتحديث البنك فوراً ✓");
      };
    }
  }

  window.CHEM101_ANALYTICS = {
    getWeakestThreeConcepts,
    computeFullAnalytics,
    renderAnalyticsViewHtml
  };

  window.CHEM101_ADMIN = {
    computeSha256Hex,
    getSettings: () => adminSettings,
    applyOverridesToRuntime,
    submitQuestionReport,
    openAdminModal,
    closeAdminModal,
    configureCallbacks: (cbs) => { Object.assign(appCallbacks, cbs || {}); }
  };
})();
