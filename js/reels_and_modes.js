/**
 * CHEM 101 Super-Platform — Reels Quiz Feed ("ريلز الأسئلة ⚡🎬"),
 * Challenge Modes (#6 Sudden Death, #7 Blitz 5m, #95 Friend Challenge URL),
 * Interactive 3D Flashcards (#23), Anki SM-2 Queue (#21/#25) & Mini Chem Lab
 */
(function () {
  "use strict";

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // =========================================================================
  // 1. REELS QUIZ FEED ("ريلز الأسئلة ⚡🎬")
  // =========================================================================
  const reelsState = {
    bank: "concise", // "concise" | "main" | "both"
    chapter: 0,      // 0 = all chapters 1..8, or 1..8
    pool: [],
    renderedCount: 0,
    answeredSlide: {}, // { [slideIdx]: chosenOptIdx }
    hintOpenSlide: {}, // { [slideIdx]: true }
    activeQuestion: null,
    observer: null
  };

  function buildReelsPool(chapters, conciseChapters) {
    let src = [];
    if (reelsState.bank === "concise") src = (conciseChapters || []).flatMap(c => c.questions);
    else if (reelsState.bank === "main") src = (chapters || []).flatMap(c => c.questions);
    else src = [...(conciseChapters || []).flatMap(c => c.questions), ...(chapters || []).flatMap(c => c.questions)];

    if (reelsState.chapter >= 1 && reelsState.chapter <= 8) {
      src = src.filter(q => q.chapter === reelsState.chapter);
    }
    reelsState.pool = shuffle(src);
    reelsState.renderedCount = 0;
    reelsState.answeredSlide = {};
    reelsState.hintOpenSlide = {};
    reelsState.activeQuestion = reelsState.pool[0] || null;
  }

  function renderSingleReelSlideHtml(q, slideIdx, state, formatChemHtml) {
    const isAnswered = reelsState.answeredSlide[slideIdx] !== undefined;
    const chosen = reelsState.answeredSlide[slideIdx];
    const isBookmarked = !!(state.bookmarks && state.bookmarks[q.id]);
    const hintOpen = !!reelsState.hintOpenSlide[slideIdx];
    const stars = window.CHEM101_WEAPONS ? window.CHEM101_WEAPONS.getQuestionImportanceStars(q) : 3;

    const optsHtml = (q.options || []).map((opt, idx) => {
      const ltr = String.fromCharCode(65 + idx);
      let cls = "option-btn";
      let icon = "";
      if (isAnswered) {
        if (idx === q.answer) { cls += " correct"; icon = "✓"; }
        else if (idx === chosen && idx !== q.answer) { cls += " wrong"; icon = "✗"; }
      }
      return `
        <button type="button" class="${cls}" data-reel-opt="${idx}" data-reel-slide="${slideIdx}" ${isAnswered ? "disabled" : ""}>
          <span class="opt-letter">${ltr}</span>
          <span class="opt-text">${formatChemHtml(opt)}</span>
          ${icon ? `<span class="opt-status">${icon}</span>` : ""}
        </button>`;
    }).join("");

    const hintText = window.CHEM101_TOOLS ? window.CHEM101_TOOLS.getSmartHint(q) : "";
    const IC = window.CHEM101_ICONS;
    const icoStar = IC ? IC.svg("star", 19) : "⭐";
    const icoBulb = IC ? IC.svg("lightbulb", 19) : "💡";
    const icoPen  = IC ? IC.svg("pen", 18) : "✏️";
    const icoBot  = IC ? IC.svg("bot", 19) : "🤖";
    const icoShare= IC ? IC.svg("share", 18) : "📤";

    return `
      <article class="reel-slide" data-slide-idx="${slideIdx}" data-qid="${escapeHtml(q.id)}">
        <div class="reel-side-rail">
          <button type="button" class="reel-rail-btn liquid-glass-icon pill ${isBookmarked ? "active tone-amber" : ""}" data-reel-bm="${escapeHtml(q.id)}" title="علّم السؤال ⭐">${icoStar}</button>
          <button type="button" class="reel-rail-btn liquid-glass-icon pill ${hintOpen ? "active tone-cyan" : ""}" data-reel-hint="${slideIdx}" title="تلميح بدون حرق 💡">${icoBulb}</button>
          <button type="button" class="reel-rail-btn liquid-glass-icon pill" data-reel-wb="${escapeHtml(q.id)}" title="فتح السؤال مع سبورة الحل الكاملة ✏️">${icoPen}</button>
          <button type="button" class="reel-rail-btn liquid-glass-icon pill tone-cyan" data-reel-ai="${escapeHtml(q.id)}" title="اسأل هايزنبيرج عن هذا السؤال 🤖">${icoBot}</button>
          <button type="button" class="reel-rail-btn liquid-glass-icon pill" data-reel-share="${escapeHtml(q.id)}" title="إنشاء رابط تحدي 15 سؤالاً للأصدقاء 📤">${icoShare}</button>
        </div>

        <div style="max-width:740px;width:100%;margin:0 auto;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
            <span class="ch-num">Ch ${q.chapter} • #${q.qnum}</span>
            ${q.isConcise ? `<span class="badge-concise">⚡ مختصر</span>` : ""}
            <span class="imp-stars" title="درجة الأهمية في الاختبارات">${"★".repeat(stars)}</span>
            <span style="font-size:11.5px;color:var(--text-muted);">اسحب للأعلى للسؤال التالي ↑</span>
          </div>

          <div class="q-text" style="font-size:18px;margin-bottom:14px;">${formatChemHtml(q.question)}</div>
          <div class="options-list">${optsHtml}</div>

          <div id="reelHint_${slideIdx}" style="display:${hintOpen && !isAnswered ? "block" : "none"};" class="hint-box">
            <div class="hint-box-title">💡 مفتاح الفكرة:</div>
            <div>${escapeHtml(hintText)}</div>
          </div>

          <div id="reelFeedback_${slideIdx}" style="display:${isAnswered ? "block" : "none"};">
            ${isAnswered ? renderReelFeedbackInner(q, chosen === q.answer) : ""}
          </div>
        </div>
      </article>
    `;
  }

  function renderReelFeedbackInner(q, ok) {
    const corrLtr = String.fromCharCode(65 + (q.answer || 0));
    return `
      <div class="feedback-box ${ok ? "ok" : "err"}" style="margin-top:12px;">
        <div class="feedback-banner">
          <span>${ok ? "✓ إجابة صحيحة — اسحب للسؤال التالي ↑" : "✗ إجابة خاطئة — أُضيفت لأخطائي"}</span>
          <span class="mono">الجواب: ${corrLtr}</span>
        </div>
        <div class="feedback-body" style="font-size:14px;">${escapeHtml(q.explanation_ar)}</div>
      </div>
    `;
  }

  function renderReelsViewHtml(ctx) {
    const { state, chapters, conciseChapters, formatChemHtml } = ctx;
    if (!reelsState.pool.length) {
      buildReelsPool(chapters, conciseChapters);
    }
    const combo = (state.gamification && state.gamification.combo) || 0;
    const initialBatch = reelsState.pool.slice(0, 14);
    reelsState.renderedCount = initialBatch.length;

    const slidesHtml = initialBatch.length > 0
      ? initialBatch.map((q, idx) => renderSingleReelSlideHtml(q, idx, state, formatChemHtml)).join("")
      : `<div style="padding:40px;text-align:center;">لا توجد أسئلة مطابقة للتصفية الحالية.</div>`;

    return `
      <div class="quiz-header" style="margin-bottom:10px;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <h2 style="margin:0;font-size:19px;">⚡🎬 ريلز الأسئلة السريع</h2>
          <span class="combo-Pill" id="reelsComboBadge">🔥 Combo: <span class="mono">${combo}</span></span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <select class="input" id="reelsBankSelect" style="width:auto;padding:5px 10px;font-size:12.5px;">
            <option value="concise" ${reelsState.bank === "concise" ? "selected" : ""}>⚡ البنوك المختصرة</option>
            <option value="main" ${reelsState.bank === "main" ? "selected" : ""}>📚 البنوك الشاملة</option>
            <option value="both" ${reelsState.bank === "both" ? "selected" : ""}>🔥 مدمج (الكل)</option>
          </select>
          <select class="input" id="reelsChapterSelect" style="width:auto;padding:5px 10px;font-size:12.5px;">
            <option value="0" ${reelsState.chapter === 0 ? "selected" : ""}>كل الشابترات (1–8)</option>
            ${[1,2,3,4,5,6,7,8].map(c => `<option value="${c}" ${reelsState.chapter === c ? "selected" : ""}>الشابتر ${c}</option>`).join("")}
          </select>
          <button type="button" class="btn btn-sm" id="btnReelsReshuffle" title="خلط عشوائي جديد">🔀 خلط</button>
          <button type="button" class="btn btn-sm" id="btnBackDash">→ الرئيسية</button>
        </div>
      </div>

      <div class="reels-viewport" id="reelsViewport">
        ${slidesHtml}
      </div>
    `;
  }

  function bindReelsEvents(ctx) {
    const { state, chapters, conciseChapters, questionMap, formatChemHtml, onAnswerRecorded, onOpenQuestionInRunner, onStartFriendChallengeShare, onRerender, showToast } = ctx;
    const vp = document.getElementById("reelsViewport");
    if (!vp) return;

    const bankSel = document.getElementById("reelsBankSelect");
    const chSel = document.getElementById("reelsChapterSelect");
    const btnShuffle = document.getElementById("btnReelsReshuffle");

    if (bankSel) {
      bankSel.onchange = () => {
        reelsState.bank = bankSel.value;
        buildReelsPool(chapters, conciseChapters);
        onRerender();
      };
    }
    if (chSel) {
      chSel.onchange = () => {
        reelsState.chapter = Number(chSel.value) || 0;
        buildReelsPool(chapters, conciseChapters);
        onRerender();
      };
    }
    if (btnShuffle) {
      btnShuffle.onclick = () => {
        buildReelsPool(chapters, conciseChapters);
        onRerender();
        showToast("🔀 تم خلط دفعة ريلز جديدة!");
      };
    }

    // Track active visible slide via IntersectionObserver for Heisenberg AI context
    if (reelsState.observer) reelsState.observer.disconnect();
    reelsState.observer = new IntersectionObserver((entries) => {
      entries.forEach(ent => {
        if (ent.isIntersecting && ent.intersectionRatio >= 0.55) {
          const qid = ent.target.getAttribute("data-qid");
          if (qid && questionMap[qid]) {
            reelsState.activeQuestion = questionMap[qid];
          }
        }
      });
    }, { root: vp, threshold: [0.6] });

    vp.querySelectorAll(".reel-slide").forEach(sl => reelsState.observer.observe(sl));

    // Infinite scroll append
    vp.addEventListener("scroll", () => {
      if (vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 420) {
        if (reelsState.renderedCount < reelsState.pool.length) {
          const nextSlice = reelsState.pool.slice(reelsState.renderedCount, reelsState.renderedCount + 10);
          const startIdx = reelsState.renderedCount;
          reelsState.renderedCount += nextSlice.length;
          const frag = document.createElement("div");
          frag.innerHTML = nextSlice.map((q, offset) => renderSingleReelSlideHtml(q, startIdx + offset, state, formatChemHtml)).join("");
          while (frag.firstElementChild) {
            const el = frag.firstElementChild;
            vp.appendChild(el);
            reelsState.observer.observe(el);
          }
        }
      }
    });

    // Event delegation on viewport so newly appended slides work automatically!
    vp.addEventListener("click", (e) => {
      const optBtn = e.target.closest("[data-reel-opt]");
      if (optBtn) {
        const slideIdx = Number(optBtn.getAttribute("data-reel-slide"));
        const chosen = Number(optBtn.getAttribute("data-reel-opt"));
        if (reelsState.answeredSlide[slideIdx] !== undefined) return;
        const q = reelsState.pool[slideIdx];
        if (!q) return;

        reelsState.answeredSlide[slideIdx] = chosen;
        reelsState.activeQuestion = q;
        const ok = chosen === q.answer;
        onAnswerRecorded(q, chosen, ok, 15);

        // Update slide buttons & feedback in-place without resetting scroll position!
        const slideEl = vp.querySelector(`.reel-slide[data-slide-idx="${slideIdx}"]`);
        if (slideEl) {
          slideEl.querySelectorAll("[data-reel-opt]").forEach(b => {
            const idx = Number(b.getAttribute("data-reel-opt"));
            b.disabled = true;
            if (idx === q.answer) {
              b.classList.add("correct");
              b.insertAdjacentHTML("beforeend", `<span class="opt-status">✓</span>`);
            } else if (idx === chosen && idx !== q.answer) {
              b.classList.add("wrong");
              b.insertAdjacentHTML("beforeend", `<span class="opt-status">✗</span>`);
            }
          });
          const hintEl = document.getElementById(`reelHint_${slideIdx}`);
          if (hintEl) hintEl.style.display = "none";
          const fbEl = document.getElementById(`reelFeedback_${slideIdx}`);
          if (fbEl) {
            fbEl.style.display = "block";
            fbEl.innerHTML = renderReelFeedbackInner(q, ok);
          }
        }
        const comboBadge = document.getElementById("reelsComboBadge");
        if (comboBadge && state.gamification) {
          comboBadge.innerHTML = `🔥 Combo: <span class="mono">${state.gamification.combo || 0}</span>`;
        }
        return;
      }

      const bmBtn = e.target.closest("[data-reel-bm]");
      if (bmBtn) {
        const qid = bmBtn.getAttribute("data-reel-bm");
        if (state.bookmarks[qid]) {
          delete state.bookmarks[qid];
          bmBtn.classList.remove("active");
          showToast("أُزيل من المعلّمة");
        } else {
          state.bookmarks[qid] = true;
          bmBtn.classList.add("active");
          showToast("⭐ تم تعليم السؤال للمراجعة");
        }
        ctx.persistState();
        return;
      }

      const hintBtn = e.target.closest("[data-reel-hint]");
      if (hintBtn) {
        const idx = Number(hintBtn.getAttribute("data-reel-hint"));
        reelsState.hintOpenSlide[idx] = !reelsState.hintOpenSlide[idx];
        hintBtn.classList.toggle("active", reelsState.hintOpenSlide[idx]);
        const box = document.getElementById(`reelHint_${idx}`);
        if (box) box.style.display = reelsState.hintOpenSlide[idx] ? "block" : "none";
        return;
      }

      const wbBtn = e.target.closest("[data-reel-wb]");
      if (wbBtn) {
        const qid = wbBtn.getAttribute("data-reel-wb");
        const q = questionMap[qid];
        if (q && onOpenQuestionInRunner) onOpenQuestionInRunner(q, true);
        return;
      }

      const aiBtn = e.target.closest("[data-reel-ai]");
      if (aiBtn) {
        const qid = aiBtn.getAttribute("data-reel-ai");
        if (qid && questionMap[qid]) reelsState.activeQuestion = questionMap[qid];
        if (window.CHEM101_AI) window.CHEM101_AI.toggleDrawer(true);
        return;
      }

      const shareBtn = e.target.closest("[data-reel-share]");
      if (shareBtn && onStartFriendChallengeShare) {
        onStartFriendChallengeShare();
      }
    });
  }

  // =========================================================================
  // 2. MINI CHEM LAB + 3D FLASHCARDS (#23) + ANKI SM-2 QUEUE (#21/#25)
  // =========================================================================
  const labState = {
    subTab: "flashcards", // "flashcards" | "balancer" | "orbitals" | "anki"
    fcChapter: 0,
    fcIndex: 0,
    fcFlipped: false,
    eqInput: "C4H10 + O2 -> CO2 + H2O",
    orbitalZ: 26 // Iron default
  };

  function renderLabAndCardsViewHtml(state, questionMap) {
    const W = window.CHEM101_WEAPONS;
    const deck = W ? W.FLASHCARDS_DECK.filter(c => labState.fcChapter === 0 || c.ch === labState.fcChapter) : [];
    if (labState.fcIndex >= deck.length) labState.fcIndex = 0;
    const curCard = deck[labState.fcIndex] || { ch: 1, front: "", back: "" };

    const ankiMap = state.anki || {};
    const now = Date.now();
    const dueIds = Object.keys(ankiMap).filter(id => questionMap[id] && (ankiMap[id].dueAt || 0) <= now);

    let bodyHtml = "";
    if (labState.subTab === "flashcards") {
      bodyHtml = `
        <div class="question-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <div>
              <h3 style="margin:0;font-size:16px;">🗂️ بطاقات القوانين والمفاهيم الذهبية (اضغط لقلب البطاقة)</h3>
              <span style="font-size:12px;color:var(--text-muted);">بطاقة ${labState.fcIndex + 1} من ${deck.length}</span>
            </div>
            <select class="input" id="fcChapterFilter" style="width:auto;padding:5px 10px;font-size:13px;">
              <option value="0" ${labState.fcChapter === 0 ? "selected" : ""}>كل الشابترات (1–8)</option>
              ${[1,2,3,4,5,6,7,8].map(c => `<option value="${c}" ${labState.fcChapter === c ? "selected" : ""}>الشابتر ${c}</option>`).join("")}
            </select>
          </div>

          <div class="flashcard-scene">
            <div class="flashcard-inner ${labState.fcFlipped ? "flipped" : ""}" id="flashcardBox" tabindex="0" role="button">
              <span class="ch-num" style="margin-bottom:10px;">Chapter ${curCard.ch} • ${labState.fcFlipped ? "الجواب والخلاصة ✓" : "السؤال / المفهوم — اضغط للقلب ↻"}</span>
              <div style="font-size:18px;font-weight:700;line-height:1.7;">
                ${escapeHtml(labState.fcFlipped ? curCard.back : curCard.front)}
              </div>
            </div>
          </div>

          <div style="display:flex;justify-content:center;gap:10px;margin-top:12px;">
            <button type="button" class="btn" id="btnFcPrev" ${labState.fcIndex === 0 ? "disabled" : ""}>→ السابقة</button>
            <button type="button" class="btn btn-primary" id="btnFcFlip">اقلب البطاقة ↻</button>
            <button type="button" class="btn" id="btnFcNext" ${labState.fcIndex + 1 >= deck.length ? "disabled" : ""}>التالية ←</button>
          </div>
        </div>
      `;
    } else if (labState.subTab === "balancer") {
      const res = W ? W.balanceChemicalEquation(labState.eqInput) : { ok: false, error: "" };
      bodyHtml = `
        <div class="question-card">
          <h3 style="margin:0 0 6px;font-size:16.5px;">⚖️ موازن المعادلات الكيميائية الجبري الفوري (Ch 3 & Ch 4)</h3>
          <p style="margin:0 0 12px;font-size:13px;color:var(--text-muted);">أدخل أي معادلة غير موزونة وسيحسب النظام أصغر معاملات صحيحة تلقائياً عبر الحذف الجاوسي للمصفوفات.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <input type="text" class="input mono" id="eqBalancerInput" dir="ltr" value="${escapeHtml(labState.eqInput)}" style="flex:1;min-width:240px;font-size:15px;" placeholder="FeS2 + O2 -> Fe2O3 + SO2" />
            <button type="button" class="btn btn-primary" id="btnDoBalance">وازن المعادلة ⚖️</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;" dir="ltr">
            ${[
              "C4H10 + O2 -> CO2 + H2O",
              "FeS2 + O2 -> Fe2O3 + SO2",
              "Al + H2SO4 -> Al2(SO4)3 + H2",
              "KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2",
              "NH3 + O2 -> NO + H2O"
            ].map(eq => `<button type="button" class="mm-chip" data-eq-preset="${eq}">${eq}</button>`).join("")}
          </div>
          <div id="eqBalancerOutput" style="padding:16px;border-radius:12px;background:var(--bg);border:1.5px solid ${res.ok ? "var(--green-border)" : "var(--red-border)"};text-align:center;font-size:18px;">
            ${res.ok ? res.balancedHtml : `<span style="font-size:13.5px;color:var(--red);">${escapeHtml(res.error)}</span>`}
          </div>
        </div>
      `;
    } else if (labState.subTab === "orbitals") {
      const orb = W ? W.buildOrbitalDiagram(labState.orbitalZ) : null;
      bodyHtml = orb ? `
        <div class="question-card">
          <h3 style="margin:0 0 6px;font-size:16.5px;">⚛️ راسم الأفلاك والتوزيع الإلكتروني (قاعدة أوفباو وهوند + الاستثناءات — Ch 7)</h3>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0 12px;">
            <label style="font-size:13px;font-weight:700;">العدد الذري (Z = 1..118):</label>
            <input type="number" min="1" max="118" class="input mono" id="orbZInput" value="${orb.z}" style="width:95px;" />
            <div style="display:flex;gap:6px;flex-wrap:wrap;" dir="ltr">
              ${[
                [6, "C (6)"], [8, "O (8)"], [17, "Cl (17)"], [24, "Cr (24) ★"], [26, "Fe (26)"], [29, "Cu (29) ★"], [47, "Ag (47) ★"]
              ].map(([z, lbl]) => `<button type="button" class="mm-chip" data-orb-z="${z}">${lbl}</button>`).join("")}
            </div>
          </div>

          <div style="padding:14px;border-radius:12px;background:var(--bg);border:1px solid var(--border);margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
              <strong style="font-size:16px;" class="chem-ltr">${orb.sym} — ${escapeHtml(orb.name)} (Z = ${orb.z})</strong>
              <span class="badge-ok">${orb.magnetic}</span>
            </div>
            <div class="chem-ltr mono" style="font-size:15px;color:var(--accent);margin-bottom:8px;">${orb.configHtml}</div>
            <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:13px;color:var(--text-soft);">
              <span>الإلكترونات المفردة (Unpaired): <strong class="mono" style="color:var(--amber);">${orb.unpaired}</strong></span>
              <span>إلكترونات التكافؤ (Valence): <strong class="mono">${orb.valence}</strong></span>
            </div>
          </div>

          <div class="orbital-boxes-row">
            ${orb.subshellBoxes.map(sb => `
              <div class="subshell-group">
                <div class="orbital-cells">
                  ${sb.boxes.map(arrow => `<div class="orbital-box">${arrow}</div>`).join("")}
                </div>
                <div class="mono" style="font-size:11px;color:var(--text-muted);">${sb.supText}</div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : "";
    } else {
      bodyHtml = `
        <div class="question-card">
          <h3 style="margin:0 0 6px;font-size:16.5px;">🧠 طابور التكرار المتباعد الذكي (Anki SM-2 — #21 & #25)</h3>
          <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-muted);">
            عندما تقيّم أي سؤال بعد حله بـ <strong>(صعب / متوسط / سهل)</strong>، يجدوله النظام تلقائياً ليظهر لك في الوقت المثالي قبل نسيانه!
          </p>
          <div style="display:flex;align-items:center;justify-content:space-between;padding:16px;border-radius:12px;background:var(--bg);border:1px solid var(--border);flex-wrap:wrap;gap:12px;">
            <div>
              <div style="font-size:15px;font-weight:700;">الأسئلة المستحقة للمراجعة الآن: <span class="mono" style="color:var(--accent);">${dueIds.length}</span></div>
              <div style="font-size:12.5px;color:var(--text-muted);">إجمالي الأسئلة المجدولة في ذاكرتك طويلة المدى: <span class="mono">${Object.keys(ankiMap).length}</span></div>
            </div>
            <button type="button" class="btn btn-primary" id="btnStartAnkiDueSession" ${dueIds.length === 0 ? "disabled" : ""}>
              ابدأ مراجعة المستحق الآن (${dueIds.length}) ←
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="quiz-header">
        <h2 style="margin:0;">🧪 المختبر الكيميائي والبطاقات الذكية</h2>
        <button type="button" class="btn btn-sm" id="btnBackDash">→ الرئيسية</button>
      </div>

      <div class="filter-tabs" style="margin-bottom:14px;">
        <button type="button" class="filter-tab ${labState.subTab === "flashcards" ? "active" : ""}" data-lab-tab="flashcards">🗂️ بطاقات القوانين (#23)</button>
        <button type="button" class="filter-tab ${labState.subTab === "balancer" ? "active" : ""}" data-lab-tab="balancer">⚖️ موازن المعادلات</button>
        <button type="button" class="filter-tab ${labState.subTab === "orbitals" ? "active" : ""}" data-lab-tab="orbitals">⚛️ راسم الأفلاك (Ch 7)</button>
        <button type="button" class="filter-tab ${labState.subTab === "anki" ? "active" : ""}" data-lab-tab="anki">🧠 التكرار المتباعد <span class="filter-count">${dueIds.length}</span></button>
      </div>

      ${bodyHtml}
    `;
  }

  function bindLabEvents(ctx) {
    const { state, questionMap, onRerender, onStartCustomQueue } = ctx;
    document.querySelectorAll("[data-lab-tab]").forEach(btn => {
      btn.onclick = () => {
        labState.subTab = btn.getAttribute("data-lab-tab");
        onRerender();
      };
    });

    const fcSel = document.getElementById("fcChapterFilter");
    if (fcSel) {
      fcSel.onchange = () => {
        labState.fcChapter = Number(fcSel.value) || 0;
        labState.fcIndex = 0;
        labState.fcFlipped = false;
        onRerender();
      };
    }
    const flip = () => { labState.fcFlipped = !labState.fcFlipped; onRerender(); };
    const fcBox = document.getElementById("flashcardBox");
    if (fcBox) fcBox.onclick = flip;
    const btnFlip = document.getElementById("btnFcFlip");
    if (btnFlip) btnFlip.onclick = flip;
    const btnPrev = document.getElementById("btnFcPrev");
    if (btnPrev) btnPrev.onclick = () => { labState.fcIndex = Math.max(0, labState.fcIndex - 1); labState.fcFlipped = false; onRerender(); };
    const btnNext = document.getElementById("btnFcNext");
    if (btnNext) btnNext.onclick = () => { labState.fcIndex++; labState.fcFlipped = false; onRerender(); };

    const eqInp = document.getElementById("eqBalancerInput");
    const btnBal = document.getElementById("btnDoBalance");
    if (eqInp && btnBal) {
      const runBal = () => { labState.eqInput = eqInp.value; onRerender(); };
      btnBal.onclick = runBal;
      eqInp.onkeydown = (e) => { if (e.key === "Enter") runBal(); };
    }
    document.querySelectorAll("[data-eq-preset]").forEach(chip => {
      chip.onclick = () => { labState.eqInput = chip.getAttribute("data-eq-preset"); onRerender(); };
    });

    const orbInp = document.getElementById("orbZInput");
    if (orbInp) {
      orbInp.oninput = () => {
        labState.orbitalZ = Math.max(1, Math.min(118, parseInt(orbInp.value, 10) || 1));
        onRerender();
      };
    }
    document.querySelectorAll("[data-orb-z]").forEach(chip => {
      chip.onclick = () => { labState.orbitalZ = Number(chip.getAttribute("data-orb-z")) || 26; onRerender(); };
    });

    const btnAnki = document.getElementById("btnStartAnkiDueSession");
    if (btnAnki && onStartCustomQueue) {
      btnAnki.onclick = () => {
        const ankiMap = state.anki || {};
        const dueQs = Object.keys(ankiMap)
          .filter(id => questionMap[id] && (ankiMap[id].dueAt || 0) <= Date.now())
          .map(id => questionMap[id]);
        if (dueQs.length > 0) onStartCustomQueue("🧠 مراجعة التكرار المتباعد المستحقة", dueQs, "anki");
      };
    }
  }

  // =========================================================================
  // 3. FRIEND CHALLENGE URL (#95: ?challenge=...) & DAILY QUEST (#59)
  // =========================================================================
  function encodeChallengeLink(questionsPool) {
    const sample = shuffle(questionsPool).slice(0, 15).map(q => q.id);
    const code = btoa(sample.join(","));
    const base = window.location.origin + window.location.pathname;
    return { url: `${base}?challenge=${encodeURIComponent(code)}`, ids: sample };
  }

  function decodeChallengeFromUrl(questionMap) {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get("challenge");
      if (!raw) return null;
      const ids = atob(raw).split(",").map(s => s.trim()).filter(id => !!questionMap[id]);
      return ids.length > 0 ? ids.map(id => questionMap[id]) : null;
    } catch (e) {
      return null;
    }
  }

  function getDailyQuestInfo(state) {
    const F = window.CHEM101_FOCUS;
    const today = F ? F.getTodayKeyRiyadh() : "2026-12-04";
    const daySeed = Number(today.slice(-2)) || 4;
    const quests = [
      { id: "solve_10", title: "حل 10 أسئلة اليوم في أي شابتر", target: 10, progress: (state.gamification && state.gamification.dailyCounts && state.gamification.dailyCounts[today]) || 0 },
      { id: "combo_4", title: "حقق سلسلة 4 إجابات صحيحة متتالية 🔥", target: 4, progress: (state.gamification && state.gamification.bestCombo) || 0 },
      { id: "solve_15", title: "حل 15 سؤالاً لتعزيز جاهزية الفاينل", target: 15, progress: (state.gamification && state.gamification.dailyCounts && state.gamification.dailyCounts[today]) || 0 }
    ];
    const q = quests[daySeed % quests.length];
    return {
      title: q.title,
      done: q.progress >= q.target,
      progress: Math.min(q.target, q.progress),
      target: q.target
    };
  }

  window.CHEM101_MODES = {
    reelsState,
    buildReelsPool,
    renderReelsViewHtml,
    bindReelsEvents,
    labState,
    renderLabAndCardsViewHtml,
    bindLabEvents,
    encodeChallengeLink,
    decodeChallengeFromUrl,
    getDailyQuestInfo
  };
})();
