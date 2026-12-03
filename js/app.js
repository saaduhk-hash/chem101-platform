(function () {
  "use strict";

  const CHAPTERS = window.CHEM101_CHAPTERS || [];
  const RAW_CONCISE_BANKS = window.CONCISE_BANKS || {};
  const ELEMENTS = window.CHEM101_ELEMENTS || [];
  const WB = window.CHEM101_WB;
  const TOOLS = window.CHEM101_TOOLS;
  const MOCK_DISTRIBUTION = { 1: 1, 2: 4, 3: 5, 4: 3, 5: 3, 6: 4, 7: 10, 8: 10 };

  // Build flat lookup map by question ID (Read-Only reference to both Main & Concise banks)
  const QUESTION_MAP = {};
  const CHAPTER_INDEX_MAP = {}; // { qid: indexInMainChapter }
  const CONCISE_INDEX_MAP = {}; // { qid: indexInConciseChapter }
  let TOTAL_MAIN_QUESTIONS = 0;
  let TOTAL_CONCISE_QUESTIONS = 0;

  CHAPTERS.forEach(ch => {
    ch.questions.forEach((q, idx) => {
      QUESTION_MAP[q.id] = q;
      CHAPTER_INDEX_MAP[q.id] = idx;
      TOTAL_MAIN_QUESTIONS++;
    });
  });

  // Build normalized read-only view of window.CONCISE_BANKS without mutating source data
  const CONCISE_CHAPTERS = [];
  for (let chNum = 1; chNum <= 8; chNum++) {
    const chKey = "ch" + chNum;
    const rawArr = Array.isArray(RAW_CONCISE_BANKS[chKey]) ? RAW_CONCISE_BANKS[chKey] : [];
    const meta = CHAPTERS.find(c => c.chapter === chNum) || {
      chapter: chNum,
      key: chKey,
      title_ar: "الشابتر " + chNum,
      title_en: "Chapter " + chNum
    };
    const normQs = rawArr.map((rq, idx) => {
      const optKeys = Object.keys(rq.options || {}).sort();
      const optsArr = optKeys.map(k => rq.options[k]);
      const corrLetter = String(rq.correct || "A").trim().toUpperCase();
      const ansIdx = Math.max(0, optKeys.indexOf(corrLetter));
      const normQ = {
        id: rq.id,
        chapter: Number(rq.chapter) || chNum,
        qnum: idx + 1,
        question: rq.question,
        options: optsArr,
        optionLetters: optKeys,
        answer: ansIdx,
        explanation_ar: rq.explanation_ar,
        isConcise: true
      };
      QUESTION_MAP[normQ.id] = normQ;
      CONCISE_INDEX_MAP[normQ.id] = idx;
      TOTAL_CONCISE_QUESTIONS++;
      return normQ;
    });
    CONCISE_CHAPTERS.push({
      chapter: chNum,
      key: "c_" + chKey,
      title_ar: meta.title_ar,
      title_en: meta.title_en,
      count: normQs.length,
      isConcise: true,
      questions: normQs
    });
  }
  const TOTAL_QUESTIONS = TOTAL_MAIN_QUESTIONS;

  // ========================================================
  // Persistence: localStorage (try/catch) + IndexedDB backup
  // ========================================================
  const LS_KEY = "chem101_platform_state_v1";
  const IDB_NAME = "chem101_platform_db";
  const IDB_STORE = "state_store";

  function generateDeviceId() {
    const n = Math.floor(1000 + Math.random() * 9000);
    return "DEV-" + n;
  }

  function createDefaultState() {
    return {
      bankVersion: 2,
      deviceId: generateDeviceId(),
      theme: "dark",
      answered: {},           // { qid: { chosen: idx, correct: bool } }
      mistakes: {},           // { qid: true }
      mistakeStreak: {},      // { qid: 0 | 1 } consecutive correct solves in Smart Mastery Mode
      smartMistakeMode: true, // true = 2 consecutive solves required, false = 1 solve removes
      bookmarks: {},          // { qid: true }
      activeBankTab: "main",  // "main" | "concise"
      lastChapterPos: {},     // { [chNum]: { qId, qnum, allIdx, ts } }
      lastConcisePos: {},     // { [chNum]: { qId, qnum, allIdx, ts } }
      mockHistory: [],        // [{ date, score, total, mode, source, durationSec, perChapter }]
      activeMockSession: null,// Persisted active mock exam across browser Refresh!
      lastActiveView: "dashboard"
    };
  }

  function migrateState(st) {
    if (!st.bankVersion || st.bankVersion < 2) {
      ["answered", "mistakes", "bookmarks"].forEach(bucket => {
        if (st[bucket]) {
          Object.keys(st[bucket]).forEach(k => {
            if (k.startsWith("ch1_") || k.startsWith("ch2_")) delete st[bucket][k];
          });
        }
      });
      st.bankVersion = 2;
    }
    if (!st.mistakeStreak || typeof st.mistakeStreak !== "object") st.mistakeStreak = {};
    if (typeof st.smartMistakeMode !== "boolean") st.smartMistakeMode = true;
    if (!st.lastChapterPos || typeof st.lastChapterPos !== "object") st.lastChapterPos = {};
    if (!st.lastConcisePos || typeof st.lastConcisePos !== "object") st.lastConcisePos = {};
    if (st.activeBankTab !== "concise" && st.activeBankTab !== "main") st.activeBankTab = "main";
    if (!Array.isArray(st.mockHistory)) st.mockHistory = [];
    return st;
  }

  let state = createDefaultState();

  function loadFromLocalStorage() {
    try {
      const raw = window.localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.deviceId) return parsed;
      }
    } catch (e) {}
    return null;
  }

  function saveToLocalStorage(st) {
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify(st));
    } catch (e) {}
  }

  function openIDB() {
    return new Promise((resolve, reject) => {
      try {
        if (!window.indexedDB) return reject(new Error("no idb"));
        const req = window.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e); }
    });
  }

  function saveToIDB(st) {
    openIDB().then(db => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(st, "main");
    }).catch(() => {});
  }

  function loadFromIDB() {
    return openIDB().then(db => new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get("main");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    })).catch(() => null);
  }

  function persistState() {
    saveToLocalStorage(state);
    saveToIDB(state);
  }

  // ========================================================
  // UI State
  // ========================================================
  const ui = {
    view: "dashboard",     // dashboard | chapter | mistakes | bookmarks | mock | mock_result
    chapterBank: "main",   // "main" | "concise"
    chapterNum: 1,
    filter: "all",         // all | unanswered | mistakes | bookmarked
    sourceFilter: "all",   // all | main | concise (inside mistakes / bookmarks)
    qIndex: 0,
    selectedOpt: null,
    checked: false,
    pinnedQuestion: null,  // Keeps just-checked question visible even if removed from filter list
    lastMasteryStatus: null, // { type: "progress"|"mastered_smart"|"mastered_normal", streak: 1|2 }
    hintOpen: false,
    wbOpen: false,
    wbHideSavedPeek: false,
    activeTool: null,      // null | "pt" | "conv"
    ptQuery: "",
    ptSelectedZ: 6,
    mmFormula: "",         // Shared Instant Molar Mass input across PT & Conversions
    tempC: "25",
    tempK: "298.15",
    tempF: "77.00",
    // Mock exam setup & runtime state
    setupMockMode: "real", // "real" | "practice"
    setupMockSource: "main", // "main" | "concise"
    setupDurationMin: 120,
    mockMode: "real",      // "real" | "practice"
    mockSource: "main",    // "main" | "concise"
    mockDurationMin: 120,
    mockStartedAtMs: 0,
    mockEndTimeMs: 0,
    mockRemainingSec: 7200,
    mockQuestions: [],
    mockAnswers: {},       // { idx: chosenOptIdx }
    mockChecked: {},       // { idx: true } (used in Practice Mode)
    mockFlagged: {},       // { idx: true } (exam review flag)
    mockIdx: 0,
    mockResult: null
  };

  let mockTimerInterval = null;

  function stopMockTimer() {
    if (mockTimerInterval) {
      clearInterval(mockTimerInterval);
      mockTimerInterval = null;
    }
  }

  function formatDurationClock(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = n => String(n).padStart(2, "0");
    return hrs > 0
      ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
      : `${pad(mins)}:${pad(secs)}`;
  }

  function syncActiveMockToState() {
    if (ui.view !== "mock" || !ui.mockQuestions.length) return;
    state.activeMockSession = {
      mode: ui.mockMode,
      source: ui.mockSource || "main",
      durationMin: ui.mockDurationMin,
      startedAtMs: ui.mockStartedAtMs,
      endTimeMs: ui.mockEndTimeMs,
      qIds: ui.mockQuestions.map(q => q.id),
      answers: ui.mockAnswers,
      checked: ui.mockChecked,
      flagged: ui.mockFlagged,
      idx: ui.mockIdx
    };
    state.lastActiveView = "mock";
    persistState();
  }

  function restoreMockFromSession(sess) {
    if (!sess || !Array.isArray(sess.qIds) || sess.qIds.length === 0) return false;
    const qs = sess.qIds.map(id => QUESTION_MAP[id]).filter(Boolean);
    if (qs.length === 0) return false;

    ui.mockMode = sess.mode === "practice" ? "practice" : "real";
    ui.mockSource = sess.source === "concise" ? "concise" : "main";
    ui.mockDurationMin = Number(sess.durationMin) || 120;
    ui.mockStartedAtMs = Number(sess.startedAtMs) || Date.now();
    ui.mockEndTimeMs = Number(sess.endTimeMs) || (Date.now() + ui.mockDurationMin * 60000);
    ui.mockQuestions = qs;
    ui.mockAnswers = Object.assign({}, sess.answers || {});
    ui.mockChecked = Object.assign({}, sess.checked || {});
    ui.mockFlagged = Object.assign({}, sess.flagged || {});
    ui.mockIdx = Math.max(0, Math.min(qs.length - 1, Number(sess.idx) || 0));
    ui.wbOpen = false;
    ui.hintOpen = false;
    ui.view = "mock";

    if (ui.mockMode === "real") {
      const rem = Math.max(0, Math.ceil((ui.mockEndTimeMs - Date.now()) / 1000));
      ui.mockRemainingSec = rem;
      if (rem <= 0) {
        finishMockExam(true);
        return true;
      }
      startMockCountdown();
    } else {
      stopMockTimer();
    }
    return true;
  }

  function startMockCountdown() {
    stopMockTimer();
    if (ui.mockMode !== "real") return;
    mockTimerInterval = setInterval(() => {
      if (ui.view !== "mock" || ui.mockMode !== "real") {
        stopMockTimer();
        return;
      }
      const rem = Math.max(0, Math.ceil((ui.mockEndTimeMs - Date.now()) / 1000));
      ui.mockRemainingSec = rem;
      const timerBadge = document.getElementById("mockTimerBadge");
      if (timerBadge) {
        timerBadge.textContent = `⏱ ${formatDurationClock(rem)}`;
        timerBadge.classList.toggle("warn", rem <= 900 && rem > 300);
        timerBadge.classList.toggle("critical", rem <= 300);
      }
      if (rem <= 0) {
        stopMockTimer();
        showToast("⏰ انتهى وقت الاختبار! تم تسليم إجاباتك تلقائياً.");
        finishMockExam(true);
      }
    }, 1000);
  }

  // Initialize state from localStorage / IndexedDB
  const lsLoaded = loadFromLocalStorage();
  if (lsLoaded) {
    state = migrateState(Object.assign(createDefaultState(), lsLoaded));
    saveToLocalStorage(state);
  } else {
    saveToLocalStorage(state);
    loadFromIDB().then(idbState => {
      if (idbState && idbState.deviceId) {
        state = migrateState(Object.assign(createDefaultState(), idbState));
        saveToLocalStorage(state);
        if (state.lastActiveView === "mock" && state.activeMockSession) {
          restoreMockFromSession(state.activeMockSession);
        }
        applyTheme();
        updateTopbar();
        render();
      } else {
        saveToIDB(state);
      }
    });
  }

  if (state.lastActiveView === "mock" && state.activeMockSession) {
    restoreMockFromSession(state.activeMockSession);
  }

  if (WB && typeof WB.onHydrate === "function") {
    WB.onHydrate(() => {
      if (ui.view !== "dashboard") render();
    });
  }
  if (TOOLS && typeof TOOLS.onCalculatorToggle === "function") {
    TOOLS.onCalculatorToggle((isOpen) => {
      const btn = document.getElementById("btnToggleSciCalc");
      if (btn) btn.classList.toggle("btn-primary", isOpen);
      const topBtn = document.getElementById("btnTopCalc");
      if (topBtn) topBtn.classList.toggle("btn-primary", isOpen);
    });
  }

  // ========================================================
  // Helpers
  // ========================================================
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatChemHtml(str) {
    let s = escapeHtml(str);
    s = s.replace(/([A-Za-z\)])(\d+)(?![A-Za-z]*=)/g, "$1<sub>$2</sub>");
    s = s.replace(/10\^(-?\d+)/g, "10<sup>$1</sup>");
    return s;
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme || "dark");
    const btn = document.getElementById("btnTheme");
    if (btn) btn.textContent = state.theme === "dark" ? "الوضع النهاري ☀️" : "الوضع الليلي 🌙";
    if (WB && typeof WB.refreshTheme === "function") WB.refreshTheme();
  }

  function updateTopbar() {
    const badge = document.getElementById("deviceBadge");
    if (badge) badge.textContent = state.deviceId;
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function getChapterStats(ch) {
    let answeredCount = 0;
    let correctCount = 0;
    let mistakeCount = 0;
    let bookmarkedCount = 0;
    ch.questions.forEach(q => {
      if (state.answered[q.id]) {
        answeredCount++;
        if (state.answered[q.id].correct) correctCount++;
      }
      if (state.mistakes[q.id]) mistakeCount++;
      if (state.bookmarks[q.id]) bookmarkedCount++;
    });
    const unansweredCount = ch.questions.length - answeredCount;
    return { answeredCount, unansweredCount, correctCount, mistakeCount, bookmarkedCount, total: ch.questions.length };
  }

  function getActiveChaptersCollection() {
    return ui.chapterBank === "concise" ? CONCISE_CHAPTERS : CHAPTERS;
  }

  function getFilteredList() {
    if (ui.view === "mistakes" || ui.view === "bookmarks") {
      const bucket = ui.view === "mistakes" ? state.mistakes : state.bookmarks;
      const items = Object.keys(bucket).map(id => QUESTION_MAP[id]).filter(Boolean);
      if (ui.sourceFilter === "concise") return items.filter(q => !!q.isConcise);
      if (ui.sourceFilter === "main") return items.filter(q => !q.isConcise);
      return items;
    }
    const collection = getActiveChaptersCollection();
    const ch = collection.find(c => c.chapter === ui.chapterNum);
    if (!ch) return [];
    return ch.questions.filter(q => {
      if (ui.filter === "unanswered") return !state.answered[q.id];
      if (ui.filter === "mistakes") return !!state.mistakes[q.id];
      if (ui.filter === "bookmarked") return !!state.bookmarks[q.id];
      return true;
    });
  }

  /**
   * Records the student's current position in a Main or Concise chapter independently for "متابعة من حيث توقفت".
   */
  function recordChapterPosition(q) {
    if (!q || ui.view !== "chapter") return;
    const isConcise = !!q.isConcise;
    const allIdx = isConcise ? CONCISE_INDEX_MAP[q.id] : CHAPTER_INDEX_MAP[q.id];
    if (typeof allIdx !== "number") return;
    const posStore = isConcise ? state.lastConcisePos : state.lastChapterPos;
    // Only update if index > 0 or no saved position yet (so merely opening Q1 doesn't overwrite Q42!)
    const existing = posStore[q.chapter];
    if (allIdx === 0 && existing && existing.allIdx > 0) return;
    posStore[q.chapter] = {
      qId: q.id,
      qnum: q.qnum,
      allIdx,
      ts: Date.now()
    };
    persistState();
  }

  /**
   * Computes the Smart Resume target for a Main or Concise chapter:
   * Uses explicitly saved position if > 0; otherwise finds the first unanswered question after answered ones.
   */
  function getChapterResumeTarget(ch) {
    if (!ch) return null;
    const posStore = ch.isConcise ? state.lastConcisePos : state.lastChapterPos;
    const saved = posStore[ch.chapter];
    if (saved && typeof saved.allIdx === "number" && saved.allIdx > 0 && saved.allIdx < ch.questions.length) {
      return { allIdx: saved.allIdx, qnum: ch.questions[saved.allIdx].qnum, source: "saved" };
    }
    // Fallback: if some questions are answered, find first unanswered question
    let anyAnswered = false;
    let firstUnansweredIdx = -1;
    for (let i = 0; i < ch.questions.length; i++) {
      if (state.answered[ch.questions[i].id]) {
        anyAnswered = true;
      } else if (firstUnansweredIdx === -1) {
        firstUnansweredIdx = i;
      }
    }
    if (anyAnswered && firstUnansweredIdx > 0) {
      return { allIdx: firstUnansweredIdx, qnum: ch.questions[firstUnansweredIdx].qnum, source: "unanswered" };
    }
    return null;
  }

  /**
   * Smart Mistake Mastery handler when answering a question:
   * - Wrong answer -> adds to state.mistakes and resets streak to 0.
   * - Correct answer on a question in state.mistakes:
   *   * Smart Mode (default): increments streak (0 -> 1 -> 2). Removed only at 2/2 consecutive!
   *   * Normal Mode: removed immediately on 1st correct solve.
   */
  function applyMistakeMasteryOnAnswer(qid, isCorrect) {
    const wasInMistakes = !!state.mistakes[qid];
    if (!isCorrect) {
      state.mistakes[qid] = true;
      state.mistakeStreak[qid] = 0;
      return { wasInMistakes, status: "wrong", streak: 0 };
    }

    if (!wasInMistakes) {
      return { wasInMistakes: false, status: "clean", streak: 0 };
    }

    if (state.smartMistakeMode) {
      const nextStreak = (Number(state.mistakeStreak[qid]) || 0) + 1;
      if (nextStreak >= 2) {
        delete state.mistakes[qid];
        delete state.mistakeStreak[qid];
        return { wasInMistakes: true, status: "mastered_smart", streak: 2 };
      } else {
        state.mistakes[qid] = true;
        state.mistakeStreak[qid] = nextStreak;
        return { wasInMistakes: true, status: "progress", streak: nextStreak };
      }
    } else {
      delete state.mistakes[qid];
      delete state.mistakeStreak[qid];
      return { wasInMistakes: true, status: "mastered_normal", streak: 1 };
    }
  }

  function resetQuestionTransientState() {
    ui.selectedOpt = null;
    ui.checked = false;
    ui.pinnedQuestion = null;
    ui.lastMasteryStatus = null;
    ui.hintOpen = false;
    ui.wbHideSavedPeek = false;
  }

  // ========================================================
  // Mock Final Exam Setup & Lifecycle (40 Qs: 1,4,5,3,3,4,10,10)
  // ========================================================
  function openMockSetupModal() {
    const modal = document.getElementById("mockSetupModal");
    if (!modal) return;

    const resumeBanner = document.getElementById("resumeMockBanner");
    if (resumeBanner) {
      if (state.activeMockSession && Array.isArray(state.activeMockSession.qIds) && state.activeMockSession.qIds.length === 40) {
        const s = state.activeMockSession;
        const ansCnt = Object.keys(s.answers || {}).length;
        const modeTxt = s.mode === "practice" ? "وضع التدريب" : "وضع الاختبار الحقيقي";
        resumeBanner.style.display = "flex";
        resumeBanner.innerHTML = `
          <div>
            <strong style="font-size:14px;">لديك اختبار فاينل غير مكتمل (${modeTxt})</strong>
            <div style="font-size:12.5px;color:var(--text-soft);">تم حل ${ansCnt} من 40 سؤالاً — محفوظ تلقائياً على جهازك</div>
          </div>
          <button type="button" class="btn btn-sm btn-primary" id="btnResumeSavedMock">استكمال الاختبار ↩</button>
        `;
        const btnRes = document.getElementById("btnResumeSavedMock");
        if (btnRes) {
          btnRes.onclick = () => {
            modal.classList.remove("open");
            if (restoreMockFromSession(state.activeMockSession)) {
              render();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          };
        }
      } else {
        resumeBanner.style.display = "none";
      }
    }

    syncMockSetupCards();
    modal.classList.add("open");
  }

  function syncMockSetupCards() {
    document.querySelectorAll("[data-mock-mode-card]").forEach(card => {
      const m = card.getAttribute("data-mock-mode-card");
      card.classList.toggle("selected", m === ui.setupMockMode);
    });
    document.querySelectorAll("[data-mock-source]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-mock-source") === ui.setupMockSource);
    });
    const durInput = document.getElementById("mockDurationInput");
    if (durInput) durInput.value = ui.setupDurationMin;
    document.querySelectorAll("[data-min-preset]").forEach(chip => {
      chip.classList.toggle("active", Number(chip.getAttribute("data-min-preset")) === Number(ui.setupDurationMin));
    });
  }

  function startNewMockExam(mode, durationMin, sourceBank) {
    stopMockTimer();
    const useConcise = sourceBank === "concise" && CONCISE_CHAPTERS.length === 8;
    const bankCollection = useConcise ? CONCISE_CHAPTERS : CHAPTERS;
    const picked = [];
    for (let chNum = 1; chNum <= 8; chNum++) {
      const need = MOCK_DISTRIBUTION[chNum];
      const ch = bankCollection.find(c => c.chapter === chNum);
      if (ch) {
        const shuffled = shuffleArray(ch.questions);
        picked.push(...shuffled.slice(0, need));
      }
    }

    const dur = Math.max(5, Math.min(300, Number(durationMin) || 120));
    const now = Date.now();

    ui.mockMode = mode === "practice" ? "practice" : "real";
    ui.mockSource = useConcise ? "concise" : "main";
    ui.mockDurationMin = dur;
    ui.mockStartedAtMs = now;
    ui.mockEndTimeMs = now + dur * 60 * 1000;
    ui.mockRemainingSec = dur * 60;
    ui.mockQuestions = shuffleArray(picked);
    ui.mockAnswers = {};
    ui.mockChecked = {};
    ui.mockFlagged = {};
    ui.mockIdx = 0;
    ui.mockResult = null;
    ui.activeTool = null;
    ui.wbOpen = false;
    ui.hintOpen = false;
    ui.view = "mock";

    syncActiveMockToState();
    if (ui.mockMode === "real") {
      startMockCountdown();
    }
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function requestSubmitMockExam() {
    if (ui.mockMode === "practice") {
      finishMockExam(true);
      return;
    }
    const answeredCount = Object.keys(ui.mockAnswers).length;
    const unanswered = ui.mockQuestions.length - answeredCount;
    const confirmModal = document.getElementById("submitConfirmModal");
    const confirmText = document.getElementById("submitConfirmText");
    if (unanswered > 0 && confirmModal && confirmText) {
      confirmText.textContent = `لديك ${unanswered} سؤال لم تتم الإجابة عليه من أصل ${ui.mockQuestions.length} سؤالاً. هل أنت متأكد من تسليم الاختبار الآن؟`;
      confirmModal.classList.add("open");
      return;
    }
    finishMockExam(true);
  }

  function finishMockExam(force) {
    if (!force) return requestSubmitMockExam();
    stopMockTimer();
    const confirmModal = document.getElementById("submitConfirmModal");
    if (confirmModal) confirmModal.classList.remove("open");

    let score = 0;
    const perChapter = {};
    for (let c = 1; c <= 8; c++) {
      perChapter[c] = { correct: 0, total: MOCK_DISTRIBUTION[c] };
    }

    const details = ui.mockQuestions.map((q, idx) => {
      const chosen = ui.mockAnswers[idx] !== undefined ? ui.mockAnswers[idx] : null;
      const isCorrect = chosen === q.answer;
      const alreadyRecordedInPractice = ui.mockMode === "practice" && !!ui.mockChecked[idx];

      if (isCorrect) {
        score++;
        perChapter[q.chapter].correct++;
        if (!alreadyRecordedInPractice) {
          applyMistakeMasteryOnAnswer(q.id, true);
        }
      } else {
        if (!alreadyRecordedInPractice) {
          applyMistakeMasteryOnAnswer(q.id, false);
        }
      }
      if (chosen !== null) {
        state.answered[q.id] = { chosen, correct: isCorrect };
      }
      return { q, chosen, isCorrect };
    });

    const elapsedSec = Math.max(1, Math.round((Date.now() - (ui.mockStartedAtMs || Date.now())) / 1000));

    const rec = {
      date: new Date().toLocaleString("ar-SA"),
      score,
      total: ui.mockQuestions.length,
      mode: ui.mockMode,
      source: ui.mockSource || "main",
      elapsedSec,
      perChapter
    };
    state.mockHistory.unshift(rec);
    if (state.mockHistory.length > 20) state.mockHistory.pop();
    state.activeMockSession = null;
    state.lastActiveView = "dashboard";
    persistState();

    ui.mockResult = {
      score,
      total: ui.mockQuestions.length,
      mode: ui.mockMode,
      source: ui.mockSource || "main",
      elapsedSec,
      perChapter,
      details
    };
    ui.wbOpen = false;
    ui.view = "mock_result";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ========================================================
  // Render Helper Toolbar (Periodic Table + Molar Mass + Conversions + Sci Calc)
  // ========================================================
  function renderToolsHtml() {
    const ptOpen = ui.activeTool === "pt";
    const convOpen = ui.activeTool === "conv";
    const calcOpen = TOOLS && TOOLS.isCalculatorOpen();
    const isOpen = ptOpen || convOpen;

    const qLower = ui.ptQuery.trim().toLowerCase();
    const selEl = ELEMENTS.find(e => e[0] === ui.ptSelectedZ) || ELEMENTS[5];

    let ptCells = "";
    ELEMENTS.forEach(el => {
      const [z, sym, name, mass, row, col, cat] = el;
      const matched = qLower && (
        sym.toLowerCase().includes(qLower) ||
        name.toLowerCase().includes(qLower) ||
        String(z) === qLower
      );
      const dim = qLower && !matched;
      ptCells += `
        <button type="button" class="el-cell cat-${cat} ${matched ? "match" : ""} ${dim ? "dim" : ""}"
          data-el-z="${z}" data-el-sym="${sym}" style="grid-row:${row};grid-column:${col};"
          title="${name} (${mass} g/mol) — اضغط لإضافته لحاسبة الكتلة المولية">
          <div class="el-z">${z}</div>
          <div class="el-sym">${sym}</div>
          <div class="el-mass">${mass}</div>
        </button>`;
    });

    const mmPtHtml = TOOLS ? TOOLS.renderMolarMassWidgetHtml(ui.mmFormula, "PT") : "";
    const mmConvHtml = TOOLS ? TOOLS.renderMolarMassWidgetHtml(ui.mmFormula, "Conv") : "";

    return `
      <div class="tools-panel">
        <div class="tools-bar ${isOpen ? "open" : ""}">
          <span class="tools-bar-label">الأدوات المساعدة:</span>
          <button type="button" class="btn btn-sm ${ptOpen ? "btn-primary" : ""}" data-tool-toggle="pt">
            🧪 الجدول الدوري وحاسبة الكتلة المولية
          </button>
          <button type="button" class="btn btn-sm ${convOpen ? "btn-primary" : ""}" data-tool-toggle="conv">
            📐 التحويلات والثوابت ومحوّل الحرارة
          </button>
          <button type="button" class="btn btn-sm ${calcOpen ? "btn-primary" : ""}" id="btnToggleSciCalc">
            🧮 الآلة الحاسبة العلمية
          </button>
        </div>

        <div class="tool-content ${ptOpen ? "active" : ""}">
          ${mmPtHtml}
          <div class="pt-search-row">
            <input type="text" class="input" id="ptSearchInput" value="${escapeHtml(ui.ptQuery)}"
              placeholder="ابحث بالرمز أو الاسم أو العدد الذري (مثال: Fe أو Oxygen أو 17)..." style="flex:1;min-width:220px;" />
            <span style="font-size:12px;color:var(--text-muted);">💡 اضغط على أي عنصر في الجدول لإضافته للصيغة أعلاه</span>
          </div>
          <div class="pt-detail">
            <div class="brand-icon" style="width:44px;height:44px;font-size:17px;">${selEl[1]}</div>
            <div style="flex:1;">
              <div style="font-weight:700;font-size:15px;">${selEl[2]} (${selEl[1]})</div>
              <div style="font-size:13px;color:var(--text-muted);" class="mono">
                Atomic Number (Z) = ${selEl[0]} &nbsp;|&nbsp; Molar Mass = ${selEl[3]} g/mol
              </div>
            </div>
          </div>
          <div class="pt-scroll">
            <div class="pt-grid">${ptCells}</div>
          </div>
        </div>

        <div class="tool-content ${convOpen ? "active" : ""}">
          ${mmConvHtml}
          <div class="conv-grid">
            <div class="conv-card">
              <h4>🌡️ محوّل الحرارة الفوري وقوانينها</h4>
              <div class="temp-calc">
                <div class="temp-field">
                  <label>°C (سيليزيوس)</label>
                  <input type="number" step="any" class="input" id="calcC" value="${escapeHtml(ui.tempC)}" />
                </div>
                <div class="temp-field">
                  <label>K (كلفن)</label>
                  <input type="number" step="any" class="input" id="calcK" value="${escapeHtml(ui.tempK)}" />
                </div>
                <div class="temp-field">
                  <label>°F (فهرنهايت)</label>
                  <input type="number" step="any" class="input" id="calcF" value="${escapeHtml(ui.tempF)}" />
                </div>
              </div>
              <ul class="conv-list">
                <li>K = °C + 273.15</li>
                <li>°F = (9/5)°C + 32</li>
                <li>°C = (5/9)(°F − 32)</li>
                <li>K = (5/9)(°F − 32) + 273.15</li>
              </ul>
            </div>
            <div class="conv-card">
              <h4>⚖️ الحجم والكتلة والضغط والطاقة</h4>
              <ul class="conv-list">
                <li>1 L = 1000 mL = 1000 cm³</li>
                <li>1 kg = 1000 g &nbsp;|&nbsp; 1 g = 1000 mg</li>
                <li>1 atm = 760 mmHg = 760 torr = 101.325 kPa</li>
                <li>1 cal = 4.184 J &nbsp;|&nbsp; 1 L·atm = 101.325 J</li>
              </ul>
            </div>
            <div class="conv-card" style="grid-column:1 / -1;">
              <h4>🔬 الثوابت الفيزيائية والكيميائية</h4>
              <ul class="conv-list" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:6px;">
                <li>R = 0.08206 L·atm/(mol·K)</li>
                <li>R = 8.314 J/(mol·K)</li>
                <li>N_A = 6.022 × 10²³ mol⁻¹</li>
                <li>h = 6.626 × 10⁻³⁴ J·s</li>
                <li>c = 3.00 × 10⁸ m/s</li>
                <li>R_H = 2.18 × 10⁻¹⁸ J</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ========================================================
  // Render Question Stage with Smart Transparent Whiteboard
  // ========================================================
  function renderWhiteboardButtonHtml(qid) {
    const hasSaved = WB ? WB.hasDrawing(qid) : false;
    return `
      <button type="button" class="btn btn-sm btn-wb ${ui.wbOpen ? "active" : ""}" id="btnToggleWhiteboard">
        <span>سبورة الحل ✏️</span>
        ${hasSaved ? `<span class="wb-saved-badge" id="wbSavedBadge">محفوظة ✓</span>` : `<span class="wb-saved-badge" id="wbSavedBadge" style="display:none;">محفوظة ✓</span>`}
      </button>
    `;
  }

  function renderQuestionStageHtml(q, optsHtml) {
    const hasSaved = WB ? WB.hasDrawing(q.id) : false;
    const showPeek = !ui.wbOpen && hasSaved && !ui.wbHideSavedPeek;
    const showCanvasOverlay = ui.wbOpen || showPeek;

    return `
      ${ui.wbOpen && WB ? WB.renderToolbarHtml(q.id) : ""}
      <div class="wb-stage ${ui.wbOpen ? "wb-open" : ""}" id="wbStage" data-wb-qid="${q.id}">
        <div class="wb-underlay">
          <div class="q-text">${formatChemHtml(q.question)}</div>
          <div class="options-list">${optsHtml}</div>
          <div class="wb-extra-space"></div>
        </div>
        ${showCanvasOverlay ? `
          <div class="wb-overlay ${ui.wbOpen ? "interactive" : "peek"}" id="wbOverlay">
            <canvas class="wb-canvas" id="wbCanvas"></canvas>
          </div>
        ` : ""}
      </div>
    `;
  }

  // ========================================================
  // Render Dashboard (11 Sections in 2-Column Grid)
  // ========================================================
  function renderDashboard() {
    const isConciseTab = state.activeBankTab === "concise";
    let mainAnswered = 0, mainCorrect = 0;
    let conciseAnswered = 0, conciseCorrect = 0;

    Object.keys(state.answered).forEach(qid => {
      const q = QUESTION_MAP[qid];
      if (!q) return;
      const ans = state.answered[qid];
      if (q.isConcise) {
        conciseAnswered++;
        if (ans && ans.correct) conciseCorrect++;
      } else {
        mainAnswered++;
        if (ans && ans.correct) mainCorrect++;
      }
    });

    const mistakesKeys = Object.keys(state.mistakes).filter(id => !!QUESTION_MAP[id]);
    const mistakesCount = mistakesKeys.length;
    const conciseMistakesCount = mistakesKeys.filter(id => QUESTION_MAP[id].isConcise).length;

    const bookmarksKeys = Object.keys(state.bookmarks).filter(id => !!QUESTION_MAP[id]);
    const bookmarksCount = bookmarksKeys.length;
    const conciseBookmarksCount = bookmarksKeys.filter(id => QUESTION_MAP[id].isConcise).length;

    const bestMock = state.mockHistory.length
      ? Math.max(...state.mockHistory.map(m => m.score)) + "/40"
      : "—";

    const activeChapters = isConciseTab ? CONCISE_CHAPTERS : CHAPTERS;
    let cardsHtml = "";

    activeChapters.forEach(ch => {
      const st = getChapterStats(ch);
      const pct = st.total ? Math.round((st.answeredCount / st.total) * 100) : 0;
      const resumeInfo = getChapterResumeTarget(ch);
      const bankType = ch.isConcise ? "concise" : "main";

      cardsHtml += `
        <button type="button" class="section-card ${ch.isConcise ? "concise-card" : ""}"
          data-open-chapter="${ch.chapter}" data-bank-type="${bankType}">
          <div class="card-top">
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <span class="ch-num">Chapter ${ch.chapter}</span>
              ${ch.isConcise ? `<span class="badge-concise">مختصر ⚡ (${st.total} سؤالاً)</span>` : ""}
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              ${resumeInfo ? `<span class="ch-num" style="background:var(--purple-bg);color:var(--purple);">سؤال #${resumeInfo.qnum} ↩</span>` : ""}
              ${st.mistakeCount > 0
                ? `<span class="badge-err">أخطاء: ${st.mistakeCount}</span>`
                : `<span class="badge-ok">${pct}% منجز</span>`}
            </div>
          </div>
          <div>
            <h3 class="card-title">${escapeHtml(ch.title_ar)}</h3>
            <div class="card-en">${escapeHtml(ch.title_en)}</div>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="card-meta">
            <span>التقدم المستقل: <strong class="mono">${st.answeredCount} / ${st.total}</strong></span>
            <span>صحيح: <strong class="mono">${st.correctCount}</strong></span>
          </div>
        </button>`;
    });

    // 9: Mistakes Bank (Unified: Main + Concise)
    cardsHtml += `
      <button type="button" class="section-card special-mistakes" data-open-view="mistakes">
        <div class="card-top">
          <span class="ch-num" style="background:var(--red-bg);color:var(--red);">قسم 9</span>
          <div style="display:flex;gap:6px;align-items:center;">
            ${conciseMistakesCount > 0 ? `<span class="badge-concise">${conciseMistakesCount} مختصر ⚡</span>` : ""}
            <span class="badge-err">${mistakesCount} سؤال</span>
          </div>
        </div>
        <div>
          <h3 class="card-title">🔴 أخطائي — نظام الإتقان الذكي</h3>
          <div class="card-en">${state.smartMistakeMode ? "الوضع الذكي مفعّل: يتطلب الحل الصحيح مرتين متتاليتين (2/2) لإتقان السؤال (شامل + مختصر)" : "الوضع العادي مفعّل: يُحذف السؤال بعد حله صحيحاً مرة واحدة"}</div>
        </div>
        <div class="card-meta">
          <span>اضغط لمراجعة وإتقان الأخطاء</span>
          <strong class="mono">${mistakesCount} متبقي</strong>
        </div>
      </button>`;

    // 10: Bookmarks (Unified: Main + Concise)
    cardsHtml += `
      <button type="button" class="section-card special-bookmarks" data-open-view="bookmarks">
        <div class="card-top">
          <span class="ch-num" style="background:var(--amber-bg);color:var(--amber);">قسم 10</span>
          <div style="display:flex;gap:6px;align-items:center;">
            ${conciseBookmarksCount > 0 ? `<span class="badge-concise">${conciseBookmarksCount} مختصر ⚡</span>` : ""}
            <span class="badge-ok" style="background:var(--amber-bg);color:var(--amber);border-color:var(--amber-border);">${bookmarksCount} سؤال</span>
          </div>
        </div>
        <div>
          <h3 class="card-title">⭐ الأسئلة المعلّمة (Bookmarked)</h3>
          <div class="card-en">جميع الأسئلة التي علّمتها للمراجعة السريعة من البنوك الأساسية والمختصرة</div>
        </div>
        <div class="card-meta">
          <span>اضغط لفتح قائمة المراجعة</span>
          <strong class="mono">${bookmarksCount} محفوظ</strong>
        </div>
      </button>`;

    // 11: Mock Final Exam
    const hasUnfinishedMock = !!(state.activeMockSession && state.activeMockSession.qIds && state.activeMockSession.qIds.length === 40);
    cardsHtml += `
      <button type="button" class="section-card special-mock" id="btnStartMock">
        <div class="card-top">
          <span class="ch-num">قسم 11 — محاكاة الفاينل (وضعان للاختبار)</span>
          <div style="display:flex;gap:6px;align-items:center;">
            ${hasUnfinishedMock ? `<span class="badge-streak">اختبار جارٍ محفوظ ↩</span>` : ""}
            <span class="badge-ok">أعلى درجة: ${bestMock}</span>
          </div>
        </div>
        <div>
          <h3 class="card-title" style="font-size:18px;">🎯 اختبار فاينل تجريبي (Mock Final Exam — 40 سؤالاً / 40 درجة)</h3>
          <div class="card-en" style="direction:rtl;text-align:right;margin-top:4px;">
            اختر بين <strong>وضع الاختبار الحقيقي</strong> (مؤقت 120 دقيقة + إخفاء النتائج + شريط 40 سؤالاً + مخطط رادار للشابترات) أو <strong>وضع التدريب</strong> (تصحيح وشرح عربي فوري بعد كل سؤال) — بالتوزيع الرسمي: Ch1(1) • Ch2(4) • Ch3(5) • Ch4(3) • Ch5(3) • Ch6(4) • Ch7(10) • Ch8(10).
          </div>
        </div>
        <div class="card-meta">
          <span>عدد المحاولات السابقة: <strong class="mono">${state.mockHistory.length}</strong></span>
          <span style="color:var(--accent);font-weight:700;">${hasUnfinishedMock ? "استكمل أو ابدأ محاولة جديدة ←" : "اختر الوضع وابدأ الآن ←"}</span>
        </div>
      </button>`;

    const heroSolvedTxt = isConciseTab
      ? `${conciseAnswered}/${TOTAL_CONCISE_QUESTIONS}`
      : `${mainAnswered}/${TOTAL_MAIN_QUESTIONS}`;
    const heroCorrectTxt = isConciseTab ? conciseCorrect : mainCorrect;

    return `
      <section class="hero-panel">
        <div>
          <h1 class="hero-title">بنك أسئلة الكيمياء العامة (CHEM 101)</h1>
          <p class="hero-desc">
            ${isConciseTab
              ? `البنوك المختصرة ⚡ (${TOTAL_CONCISE_QUESTIONS} سؤالاً مكثفاً بأفكار غير مكررة) للمراجعة السريعة والمركّزة مع السبورة الذكية وكامل الأدوات.`
              : `البنوك الأساسية الشاملة (${TOTAL_MAIN_QUESTIONS} سؤالاً) + البنوك المختصرة ⚡ (${TOTAL_CONCISE_QUESTIONS} سؤالاً) مع السبورة الذكية والحفظ التلقائي.`}
          </p>
        </div>
        <div class="stats-row">
          <div class="stat-pill">
            <div class="stat-num" style="color:${isConciseTab ? "var(--amber)" : "var(--accent)"};">${heroSolvedTxt}</div>
            <div class="stat-label">${isConciseTab ? "محلول (المختصر ⚡)" : "محلول (الأساسي)"}</div>
          </div>
          <div class="stat-pill">
            <div class="stat-num" style="color:var(--green);">${heroCorrectTxt}</div>
            <div class="stat-label">${isConciseTab ? "صحيح (المختصر ⚡)" : "إجابات صحيحة"}</div>
          </div>
          <div class="stat-pill">
            <div class="stat-num" style="color:var(--red);">${mistakesCount}</div>
            <div class="stat-label">في أخطائي</div>
          </div>
        </div>
      </section>

      <nav class="bank-switcher-wrap" aria-label="التبديل بين البنوك الأساسية والبنوك المختصرة">
        <div class="bank-switcher-tabs">
          <button type="button" id="tabBankMain"
            class="bank-switch-btn ${!isConciseTab ? "active-main" : ""}"
            data-switch-bank="main">
            <div>
              <div class="bank-switch-title">📚 البنوك الأساسية (الشاملة)</div>
              <span class="bank-switch-sub">جميع أسئلة التست بانك الكاملة للشابترات الثمانية</span>
            </div>
            <span class="bank-count-pill">${mainAnswered} / ${TOTAL_MAIN_QUESTIONS}</span>
          </button>

          <button type="button" id="tabBankConcise"
            class="bank-switch-btn ${isConciseTab ? "active-concise" : ""}"
            data-switch-bank="concise">
            <div>
              <div class="bank-switch-title">⚡ البنوك المختصرة (مراجعة سريعة بدون تكرار)</div>
              <span class="bank-switch-sub">أسئلة مركّزة بأفكار غير مكررة مع شروحات الحل التفصيلية</span>
            </div>
            <span class="bank-count-pill">${conciseAnswered} / ${TOTAL_CONCISE_QUESTIONS}</span>
          </button>
        </div>
      </nav>

      <section class="dashboard-grid">${cardsHtml}</section>
    `;
  }

  // ========================================================
  // Render Chapter / Mistakes / Bookmarks Quiz Runner
  // ========================================================
  function renderQuizRunner() {
    const rawList = getFilteredList();
    let headerTitle = "";
    const chObj = getActiveChaptersCollection().find(c => c.chapter === ui.chapterNum);
    const isConciseChapter = ui.view === "chapter" && ui.chapterBank === "concise";

    if (ui.view === "mistakes") headerTitle = "🔴 أخطائي (Mistakes Bank)";
    else if (ui.view === "bookmarks") headerTitle = "⭐ الأسئلة المعلّمة (Bookmarked)";
    else headerTitle = chObj ? chObj.title_ar : "";

    // Feature 6: Fast Filters + Prominent Smart Resume Bar inside Chapters (Main & Concise)
    let topSubBarHtml = "";
    if (ui.view === "chapter" && chObj) {
      const st = getChapterStats(chObj);
      const resumeTarget = getChapterResumeTarget(chObj);
      const showResumeBtn = resumeTarget && !(ui.filter === "all" && ui.qIndex === resumeTarget.allIdx);

      topSubBarHtml = `
        <div class="chapter-toolbar-row">
          <div class="filter-tabs">
            <button type="button" class="filter-tab ${ui.filter === "all" ? "active" : ""}" data-filter="all">
              الكل <span class="filter-count">${st.total}</span>
            </button>
            <button type="button" class="filter-tab ${ui.filter === "unanswered" ? "active" : ""}" data-filter="unanswered">
              غير المحلولة <span class="filter-count">${st.unansweredCount}</span>
            </button>
            <button type="button" class="filter-tab ${ui.filter === "mistakes" ? "active" : ""}" data-filter="mistakes">
              أخطاء هذا الشابتر <span class="filter-count">${st.mistakeCount}</span>
            </button>
            <button type="button" class="filter-tab ${ui.filter === "bookmarked" ? "active" : ""}" data-filter="bookmarked">
              المعلّمة ⭐ <span class="filter-count">${st.bookmarkedCount}</span>
            </button>
          </div>
          ${resumeTarget ? `
            <button type="button" class="btn btn-sm btn-resume-smart" id="btnSmartResume"
              data-resume-idx="${resumeTarget.allIdx}"
              ${!showResumeBtn ? 'title="أنت الآن عند موضع التوقف المحفوظ"' : ""}>
              متابعة من حيث توقفت (سؤال #${resumeTarget.qnum}) ↩
            </button>
          ` : ""}
        </div>`;
    }

    // Source Filter Pills for Mistakes / Bookmarks (All | Main | Concise)
    let sourceTabsHtml = "";
    if (ui.view === "mistakes" || ui.view === "bookmarks") {
      const bucket = ui.view === "mistakes" ? state.mistakes : state.bookmarks;
      const allBucketItems = Object.keys(bucket).map(id => QUESTION_MAP[id]).filter(Boolean);
      const mainCnt = allBucketItems.filter(x => !x.isConcise).length;
      const conCnt = allBucketItems.filter(x => !!x.isConcise).length;
      if (allBucketItems.length > 0) {
        sourceTabsHtml = `
          <div class="filter-tabs" style="margin-bottom:14px;">
            <button type="button" class="filter-tab ${ui.sourceFilter === "all" ? "active" : ""}" data-source-filter="all">
              الكل <span class="filter-count">${allBucketItems.length}</span>
            </button>
            <button type="button" class="filter-tab ${ui.sourceFilter === "main" ? "active" : ""}" data-source-filter="main">
              البنوك الأساسية <span class="filter-count">${mainCnt}</span>
            </button>
            <button type="button" class="filter-tab ${ui.sourceFilter === "concise" ? "active" : ""}" data-source-filter="concise">
              البنوك المختصرة ⚡ <span class="filter-count">${conCnt}</span>
            </button>
          </div>`;
      }
    }

    // Feature 7: Smart Mistake Mastery Toggle Bar inside Mistakes view
    if (ui.view === "mistakes") {
      topSubBarHtml = `
        <div class="mastery-mode-bar">
          <div class="mastery-info">
            <strong>نظام إتقان الأخطاء:</strong>
            <span>${state.smartMistakeMode
              ? "الوضع الذكي مفعّل — لا يُحذف السؤال إلا بعد حله صحيحاً <strong>مرتين متتاليتين (2/2)</strong> لضمان الفهم الحقيقي."
              : "الوضع العادي مفعّل — يُحذف السؤال فور حله بشكل صحيح مرة واحدة."}</span>
          </div>
          <div class="mastery-segmented" role="group" aria-label="وضع إتقان الأخطاء">
            <button type="button" class="mastery-seg-btn ${state.smartMistakeMode ? "active" : ""}" data-mastery-mode="smart">
              الوضع الذكي (2/2) 🧠
            </button>
            <button type="button" class="mastery-seg-btn ${!state.smartMistakeMode ? "active" : ""}" data-mastery-mode="normal">
              الوضع العادي (1/1) ⚡
            </button>
          </div>
        </div>
        ${sourceTabsHtml}`;
    } else if (ui.view === "bookmarks") {
      topSubBarHtml = sourceTabsHtml;
    }

    // Use pinnedQuestion when checked so a newly mastered question stays visible with its feedback until Next
    const list = rawList;
    if (list.length === 0 && !ui.pinnedQuestion) {
      return `
        <div class="quiz-header">
          <div class="quiz-title-group" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <h2>${escapeHtml(headerTitle)}</h2>
            ${isConciseChapter ? `<span class="badge-concise">⚡ البنك المختصر</span>` : ""}
          </div>
          <button type="button" class="btn btn-sm" id="btnBackDash">→ العودة للرئيسية</button>
        </div>
        ${topSubBarHtml}
        <div class="question-card" style="text-align:center;padding:42px 20px;">
          <div style="font-size:36px;margin-bottom:8px;">✨</div>
          <h3 style="margin:0 0 6px;">لا توجد أسئلة في هذه القائمة حالياً</h3>
          <p style="color:var(--text-muted);margin:0 0 16px;">أحسنت! يمكنك العودة للرئيسية أو اختيار تصفية أخرى.</p>
          <button type="button" class="btn btn-primary" id="btnBackDashEmpty">العودة للرئيسية</button>
        </div>
      `;
    }

    let q = ui.pinnedQuestion;
    let displayCounter = "";
    if (!q) {
      if (ui.qIndex >= list.length) ui.qIndex = list.length - 1;
      if (ui.qIndex < 0) ui.qIndex = 0;
      q = list[ui.qIndex];
      displayCounter = `سؤال ${ui.qIndex + 1} / ${list.length}`;
    } else {
      const idxInNow = list.findIndex(item => item.id === q.id);
      displayCounter = idxInNow >= 0
        ? `سؤال ${idxInNow + 1} / ${list.length}`
        : `تم إتقان السؤال ✓ (متبقي ${list.length})`;
    }

    recordChapterPosition(q);

    const isBookmarked = !!state.bookmarks[q.id];
    const isMistake = !!state.mistakes[q.id];
    const curStreak = Number(state.mistakeStreak[q.id]) || 0;
    const hasSavedWb = WB ? WB.hasDrawing(q.id) : false;

    // Streak / Mastery Badge
    let mistakeBadgeHtml = "";
    if (ui.lastMasteryStatus && (ui.lastMasteryStatus.status === "mastered_smart" || ui.lastMasteryStatus.status === "mastered_normal")) {
      mistakeBadgeHtml = `<span class="badge-streak mastered">إتقان كامل ✓</span>`;
    } else if (isMistake) {
      if (state.smartMistakeMode) {
        mistakeBadgeHtml = `<span class="badge-streak" title="تحتاج لحل السؤال صحيحاً مرتين متتاليتين لإزالته من أخطائي">إتقان: ${curStreak}/2</span>`;
      } else {
        mistakeBadgeHtml = `<span class="badge-err">في أخطائي</span>`;
      }
    }

    let optsHtml = "";
    q.options.forEach((opt, idx) => {
      const ltr = (q.optionLetters && q.optionLetters[idx]) || String.fromCharCode(65 + idx);
      let cls = "option-btn";
      let statusIcon = "";
      if (ui.checked) {
        if (idx === q.answer) {
          cls += " correct";
          statusIcon = "✓";
        } else if (idx === ui.selectedOpt && idx !== q.answer) {
          cls += " wrong";
          statusIcon = "✗";
        }
      } else if (idx === ui.selectedOpt) {
        cls += " selected";
      }
      optsHtml += `
        <button type="button" class="${cls}" data-opt-idx="${idx}" ${ui.checked ? "disabled" : ""}>
          <span class="opt-letter">${ltr}</span>
          <span class="opt-text">${formatChemHtml(opt)}</span>
          ${statusIcon ? `<span class="opt-status">${statusIcon}</span>` : ""}
        </button>`;
    });

    // Smart Hint Box (Feature 4 — before checking answer)
    const hintBoxHtml = (!ui.checked && ui.hintOpen && TOOLS) ? `
      <div class="hint-box" id="smartHintBox">
        <div class="hint-box-title">
          <span>💡 مفتاح الحل والفكرة الأساسية (بدون حرق الإجابة):</span>
        </div>
        <div>${escapeHtml(TOOLS.getSmartHint(q))}</div>
      </div>
    ` : "";

    let feedbackHtml = "";
    if (ui.checked) {
      const ok = ui.selectedOpt === q.answer;
      const correctLtr = (q.optionLetters && q.optionLetters[q.answer]) || String.fromCharCode(65 + q.answer);
      let masteryNote = "";
      if (ui.lastMasteryStatus) {
        if (ui.lastMasteryStatus.status === "progress") {
          masteryNote = ` • تقدّم الإتقان الذكي: 1/2 (حلّه صحيحاً مرة ثانية لإتقانه بالكامل)`;
        } else if (ui.lastMasteryStatus.status === "mastered_smart") {
          masteryNote = ` • ✓ إتقان كامل (2/2) — أُزيل من أخطائي!`;
        } else if (ui.lastMasteryStatus.status === "mastered_normal") {
          masteryNote = ` • ✓ أُزيل من أخطائي!`;
        }
      }
      feedbackHtml = `
        <div class="feedback-box ${ok ? "ok" : "err"}">
          <div class="feedback-banner">
            <span>${ok ? "✓ إجابة صحيحة" : "✗ إجابة خاطئة"}${masteryNote}</span>
            <span class="mono" style="font-size:13px;">الإجابة الصحيحة: ${correctLtr}</span>
          </div>
          <div class="feedback-body">
            <div class="feedback-body-title">
              ${ok ? "شرح الحل:" : "شرح الحل — لماذا أخطأت وكيف جاء الحل الصحيح:"}
            </div>
            <div>${escapeHtml(q.explanation_ar)}</div>
          </div>
        </div>`;
    }

    const canAdvance = ui.pinnedQuestion
      ? list.length > 0
      : ui.qIndex + 1 < list.length;

    return `
      <div class="quiz-header">
        <div class="quiz-title-group" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <h2>${escapeHtml(headerTitle)}</h2>
          ${isConciseChapter ? `<span class="badge-concise">⚡ البنك المختصر</span>` : ""}
        </div>
        <div class="quiz-controls">
          <button type="button" class="btn btn-sm" id="btnBackDash">→ العودة للرئيسية</button>
        </div>
      </div>
      ${topSubBarHtml}
      <div class="question-card">
        <div class="q-meta-bar">
          <div class="q-counter">
            <span>${displayCounter}</span>
            <span style="opacity:0.4;">|</span>
            <span>Ch ${q.chapter} • #${q.qnum}</span>
            ${q.isConcise ? `<span class="badge-concise">⚡ مختصر</span>` : ""}
            ${mistakeBadgeHtml}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${renderWhiteboardButtonHtml(q.id)}
            ${(!ui.wbOpen && hasSavedWb) ? `
              <button type="button" class="btn btn-sm" id="btnToggleWbPeek" title="إظهار أو إخفاء خطوات حلك المرسومة فوق السؤال">
                ${ui.wbHideSavedPeek ? "👁 إظهار الرسمة" : "🙈 إخفاء الرسمة"}
              </button>
            ` : ""}
            <button type="button" class="btn btn-sm ${isBookmarked ? "btn-amber" : ""}" id="btnToggleBookmark">
              ${isBookmarked ? "تم التعليم ⭐" : "علّم السؤال ⭐"}
            </button>
          </div>
        </div>

        ${renderQuestionStageHtml(q, optsHtml)}

        <div class="action-bar">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${!ui.checked
              ? `
                <button type="button" class="btn btn-primary" id="btnCheckAnswer" ${ui.selectedOpt === null ? "disabled" : ""}>تحقق ←</button>
                <button type="button" class="btn btn-hint ${ui.hintOpen ? "active" : ""}" id="btnToggleHint">تلميح 💡</button>
              `
              : `
                <button type="button" class="btn btn-primary" id="btnNextQ">${canAdvance ? "السؤال التالي ←" : "إنهاء والعودة للرئيسية"}</button>
                <button type="button" class="btn" id="btnRetryQ">${(ui.lastMasteryStatus && ui.lastMasteryStatus.status === "progress") ? "اختبر الإتقان (المحاولة 2/2) ↻" : "إعادة المحاولة ↻"}</button>
              `}
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm" id="btnPrevQ" ${ui.qIndex === 0 && !ui.pinnedQuestion ? "disabled" : ""}>→ السابق</button>
            <button type="button" class="btn btn-sm" id="btnNextQNav" ${!canAdvance ? "disabled" : ""}>التالي ←</button>
          </div>
        </div>

        ${hintBoxHtml}
        ${feedbackHtml}

        ${list.length > 0 ? `
          <div class="q-jump-row">
            <span style="font-size:13px;color:var(--text-muted);">الانتقال السريع لسؤال رقم:</span>
            <input type="number" min="1" max="${list.length}" value="${Math.min(list.length, ui.qIndex + 1)}" class="input q-jump-input" id="jumpInput" />
            <button type="button" class="btn btn-sm" id="btnJumpGo">انتقال</button>
          </div>
        ` : ""}
      </div>
      ${renderToolsHtml()}
    `;
  }

  // ========================================================
  // Render Mock Final Exam (Practice Mode & Real Exam Mode)
  // ========================================================
  function renderMockExam() {
    const q = ui.mockQuestions[ui.mockIdx];
    const isPractice = ui.mockMode === "practice";
    const answeredCount = Object.keys(ui.mockAnswers).length;
    const chosen = ui.mockAnswers[ui.mockIdx];
    const isQChecked = isPractice && !!ui.mockChecked[ui.mockIdx];
    const isFlagged = !!ui.mockFlagged[ui.mockIdx];
    const isBookmarked = !!state.bookmarks[q.id];
    const hasSavedWb = WB ? WB.hasDrawing(q.id) : false;

    // 40-Question Quick Navigator Strip
    let navPillsHtml = "";
    ui.mockQuestions.forEach((mq, idx) => {
      let cls = "exam-nav-pill";
      if (idx === ui.mockIdx) cls += " current";
      if (isPractice && ui.mockChecked[idx]) {
        cls += ui.mockAnswers[idx] === mq.answer ? " ok" : " err";
      } else if (ui.mockAnswers[idx] !== undefined) {
        cls += " solved";
      }
      if (ui.mockFlagged[idx] || state.bookmarks[mq.id]) cls += " flagged";
      navPillsHtml += `<button type="button" class="${cls}" data-mock-jump="${idx}" title="سؤال ${idx + 1} (Ch ${mq.chapter})">${idx + 1}</button>`;
    });

    let optsHtml = "";
    q.options.forEach((opt, idx) => {
      const ltr = (q.optionLetters && q.optionLetters[idx]) || String.fromCharCode(65 + idx);
      let cls = "option-btn";
      let statusIcon = "";
      if (isQChecked) {
        if (idx === q.answer) {
          cls += " correct";
          statusIcon = "✓";
        } else if (idx === chosen && idx !== q.answer) {
          cls += " wrong";
          statusIcon = "✗";
        }
      } else if (chosen === idx) {
        cls += " selected";
      }
      optsHtml += `
        <button type="button" class="${cls}" data-mock-opt="${idx}" ${isQChecked ? "disabled" : ""}>
          <span class="opt-letter">${ltr}</span>
          <span class="opt-text">${formatChemHtml(opt)}</span>
          ${statusIcon ? `<span class="opt-status">${statusIcon}</span>` : ""}
        </button>`;
    });

    const hintHtml = (isPractice && !isQChecked && ui.hintOpen && TOOLS) ? `
      <div class="hint-box">
        <div class="hint-box-title">💡 مفتاح الحل (وضع التدريب):</div>
        <div>${escapeHtml(TOOLS.getSmartHint(q))}</div>
      </div>
    ` : "";

    let practiceFeedbackHtml = "";
    if (isQChecked) {
      const ok = chosen === q.answer;
      const correctLtr = (q.optionLetters && q.optionLetters[q.answer]) || String.fromCharCode(65 + q.answer);
      practiceFeedbackHtml = `
        <div class="feedback-box ${ok ? "ok" : "err"}">
          <div class="feedback-banner">
            <span>${ok ? "✓ إجابة صحيحة" : "✗ إجابة خاطئة"}</span>
            <span class="mono" style="font-size:13px;">الإجابة الصحيحة: ${correctLtr}</span>
          </div>
          <div class="feedback-body">
            <div class="feedback-body-title">شرح الحل العربي:</div>
            <div>${escapeHtml(q.explanation_ar)}</div>
          </div>
        </div>
      `;
    }

    const rem = ui.mockRemainingSec;
    const timerCls = rem <= 300 ? "critical" : rem <= 900 ? "warn" : "";

    return `
      <div class="quiz-header">
        <div class="quiz-title-group">
          <h2>🎯 اختبار فاينل تجريبي — ${isPractice ? "وضع التدريب الفوري" : "وضع الاختبار الحقيقي"}</h2>
        </div>
        <div class="quiz-controls">
          ${!isPractice ? `<span class="exam-timer-badge ${timerCls}" id="mockTimerBadge">⏱ ${formatDurationClock(rem)}</span>` : `<span class="mode-pill mode-pill-practice">وضع التدريب ✓</span>`}
          <span class="badge-ok mono">تم حل ${answeredCount} / 40</span>
          <button type="button" class="btn btn-sm btn-primary" id="btnSubmitMock">تسليم الاختبار ✓</button>
          <button type="button" class="btn btn-sm" id="btnExitMockSave" title="حفظ التقدم والعودة للرئيسية">خروج وحفظ</button>
        </div>
      </div>

      <div class="exam-nav-panel">
        <div class="exam-nav-top">
          <strong>شريط التنقل السريع (40 سؤالاً):</strong>
          <div class="exam-nav-legend">
            <span class="legend-item"><span class="legend-dot" style="background:var(--accent-bg);border-color:var(--accent);"></span> محلول (${answeredCount})</span>
            <span class="legend-item"><span class="legend-dot" style="background:var(--bg);"></span> متبقي (${40 - answeredCount})</span>
            <span class="legend-item"><span class="legend-dot" style="background:var(--amber);border-color:var(--amber);border-radius:999px;"></span> معلّم للمراجعة</span>
          </div>
        </div>
        <div class="exam-nav-grid">${navPillsHtml}</div>
      </div>

      <div class="question-card">
        <div class="q-meta-bar">
          <div class="q-counter">
            <span>سؤال ${ui.mockIdx + 1} / 40</span>
            <span style="opacity:0.4;">|</span>
            <span>Chapter ${q.chapter}</span>
            ${q.isConcise ? `<span class="badge-concise">⚡ مختصر</span>` : ""}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${renderWhiteboardButtonHtml(q.id)}
            ${(!ui.wbOpen && hasSavedWb) ? `
              <button type="button" class="btn btn-sm" id="btnToggleWbPeek">
                ${ui.wbHideSavedPeek ? "👁 إظهار الرسمة" : "🙈 إخفاء الرسمة"}
              </button>
            ` : ""}
            <button type="button" class="btn btn-sm ${isFlagged ? "btn-amber" : ""}" id="btnToggleMockFlag" title="تعليم السؤال للرجوع إليه قبل التسليم">
              ${isFlagged ? "معلّم للرجوع 🚩" : "علّم للرجوع 🚩"}
            </button>
            <button type="button" class="btn btn-sm ${isBookmarked ? "btn-amber" : ""}" id="btnToggleBookmark" title="حفظ في قائمة الأسئلة المعلّمة الدائمة">
              ${isBookmarked ? "⭐ محفوظ" : "⭐"}
            </button>
          </div>
        </div>

        ${renderQuestionStageHtml(q, optsHtml)}

        <div class="action-bar">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${isPractice && !isQChecked ? `
              <button type="button" class="btn btn-primary" id="btnCheckMockPractice" ${chosen === undefined ? "disabled" : ""}>تحقق من الإجابة ←</button>
              <button type="button" class="btn btn-hint ${ui.hintOpen ? "active" : ""}" id="btnToggleHint">تلميح 💡</button>
            ` : ""}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn" id="btnMockPrev" ${ui.mockIdx === 0 ? "disabled" : ""}>→ السؤال السابق</button>
            ${ui.mockIdx < 39
              ? `<button type="button" class="btn btn-primary" id="btnMockNext">السؤال التالي ←</button>`
              : `<button type="button" class="btn btn-primary" id="btnSubmitMockBottom">إنهاء وتسليم الاختبار ✓</button>`}
          </div>
        </div>

        ${hintHtml}
        ${practiceFeedbackHtml}
      </div>
      ${renderToolsHtml()}
    `;
  }

  // ========================================================
  // Render SVG Octagonal Radar Chart for 8 Chapters
  // ========================================================
  function renderChapterRadarSvg(perChapter) {
    const cx = 180, cy = 165, maxR = 108;
    const rings = [0.25, 0.5, 0.75, 1.0];
    const numAxes = 8;

    function polarToXY(angleIdx, radiusFrac) {
      const angle = -Math.PI / 2 + (angleIdx * 2 * Math.PI) / numAxes;
      return [
        cx + maxR * radiusFrac * Math.cos(angle),
        cy + maxR * radiusFrac * Math.sin(angle)
      ];
    }

    let gridPolygons = "";
    rings.forEach(r => {
      const pts = [];
      for (let i = 0; i < numAxes; i++) {
        const [x, y] = polarToXY(i, r);
        pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
      gridPolygons += `<polygon points="${pts.join(" ")}" fill="none" stroke="var(--border-strong)" stroke-width="${r === 1 ? 1.4 : 0.9}" stroke-dasharray="${r < 1 ? "3,3" : "none"}" opacity="0.65" />`;
    });

    let axesLines = "";
    let labelsSvg = "";
    const dataPts = [];
    let dotsSvg = "";

    for (let i = 0; i < numAxes; i++) {
      const chNum = i + 1;
      const b = perChapter[chNum] || { correct: 0, total: 1 };
      const pct = b.total > 0 ? b.correct / b.total : 0;
      const [axX, axY] = polarToXY(i, 1);
      axesLines += `<line x1="${cx}" y1="${cy}" x2="${axX.toFixed(1)}" y2="${axY.toFixed(1)}" stroke="var(--border)" stroke-width="1" />`;

      const visualFrac = Math.max(0.06, pct);
      const [dx, dy] = polarToXY(i, visualFrac);
      dataPts.push(`${dx.toFixed(1)},${dy.toFixed(1)}`);

      const dotColor = pct >= 0.75 ? "var(--green)" : pct >= 0.5 ? "var(--amber)" : "var(--red)";
      dotsSvg += `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="4.8" fill="${dotColor}" stroke="var(--bg-card)" stroke-width="1.8" />`;

      const [lx, ly] = polarToXY(i, 1.27);
      const pctRound = Math.round(pct * 100);
      labelsSvg += `
        <text x="${lx.toFixed(1)}" y="${(ly - 5).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="11.5" font-weight="700" font-family="Inter, sans-serif">Ch ${chNum}</text>
        <text x="${lx.toFixed(1)}" y="${(ly + 9).toFixed(1)}" text-anchor="middle" fill="${dotColor}" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace">${pctRound}%</text>
      `;
    }

    return `
      <svg viewBox="0 0 360 330" class="radar-svg-wrap" role="img" aria-label="مخطط رادار أداء الشابترات الثمانية">
        ${gridPolygons}
        ${axesLines}
        <polygon points="${dataPts.join(" ")}" fill="var(--accent-bg)" stroke="var(--accent)" stroke-width="2.4" />
        ${dotsSvg}
        ${labelsSvg}
      </svg>
    `;
  }

  // ========================================================
  // Render Mock Final Results & Full Review
  // ========================================================
  function renderMockResult() {
    const res = ui.mockResult;
    const pct = Math.round((res.score / res.total) * 100);
    const weakChapters = [];
    let barsHtml = "";

    for (let c = 1; c <= 8; c++) {
      const b = res.perChapter[c];
      const chPct = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
      if (chPct < 70) weakChapters.push(c);
      const barColor = chPct >= 75 ? "var(--green)" : chPct >= 50 ? "var(--amber)" : "var(--red)";
      barsHtml += `
        <div class="ch-bar-row">
          <span style="font-weight:600;">الشابتر ${c}</span>
          <div class="ch-bar-track">
            <div class="ch-bar-fill" style="width:${chPct}%;background:${barColor};"></div>
          </div>
          <span class="mono" style="text-align:left;font-weight:700;color:${barColor};">${b.correct}/${b.total} (${chPct}%)</span>
        </div>`;
    }

    const weakLinksHtml = weakChapters.length > 0
      ? `
        <div style="margin-top:14px;padding:11px 13px;border-radius:10px;background:var(--red-bg);border:1px solid var(--red-border);font-size:13.5px;">
          <strong style="color:var(--red);">🎯 توصية المراجعة الذكية (نقاط تحتاج لتقوية):</strong>
          <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
            ${weakChapters.map(c => `<button type="button" class="btn btn-sm" data-open-chapter="${c}" data-bank-type="${res.source || "main"}">مراجعة الشابتر ${c} ←</button>`).join("")}
          </div>
        </div>`
      : `
        <div style="margin-top:14px;padding:11px 13px;border-radius:10px;background:var(--green-bg);border:1px solid var(--green-border);font-size:13.5px;color:var(--green);font-weight:600;">
          🏆 أداء استثنائي متوازن في جميع الشابترات الثمانية! استمر بهذا المستوى.
        </div>`;

    let reviewHtml = "";
    res.details.forEach((d, idx) => {
      const chosenLtr = d.chosen !== null ? ((d.q.optionLetters && d.q.optionLetters[d.chosen]) || String.fromCharCode(65 + d.chosen)) : "";
      const corrLtr = (d.q.optionLetters && d.q.optionLetters[d.q.answer]) || String.fromCharCode(65 + d.q.answer);
      const chosenTxt = d.chosen !== null ? `${chosenLtr}) ${d.q.options[d.chosen]}` : "لم تُجب";
      const corrTxt = `${corrLtr}) ${d.q.options[d.q.answer]}`;
      reviewHtml += `
        <div class="review-item ${d.isCorrect ? "ok" : "err"}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <strong class="mono">سؤال ${idx + 1} (Ch ${d.q.chapter} • #${d.q.qnum})</strong>
              ${d.q.isConcise ? `<span class="badge-concise">⚡ مختصر</span>` : ""}
            </div>
            <span class="${d.isCorrect ? "badge-ok" : "badge-err"}">${d.isCorrect ? "✓ صحيح" : "✗ خطأ (أُضيف لأخطائي)"}</span>
          </div>
          <div class="q-text" style="font-size:16px;margin-bottom:8px;">${formatChemHtml(d.q.question)}</div>
          <div style="font-size:14px;margin-bottom:8px;direction:ltr;text-align:left;font-family:var(--font-en);">
            <div><strong>Your answer:</strong> ${formatChemHtml(chosenTxt)}</div>
            <div style="color:var(--green);"><strong>Correct answer:</strong> ${formatChemHtml(corrTxt)}</div>
          </div>
          <div style="font-size:15px;color:var(--text-soft);background:var(--bg-card);padding:10px 13px;border-radius:8px;border:1px solid var(--border);">
            <strong>شرح الحل:</strong> ${escapeHtml(d.q.explanation_ar)}
          </div>
        </div>`;
    });

    return `
      <div class="summary-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
          <div>
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap;">
              <span class="mode-pill ${res.mode === "practice" ? "mode-pill-practice" : "mode-pill-real"}">
                ${res.mode === "practice" ? "وضع التدريب" : "وضع الاختبار الحقيقي"}
              </span>
              ${res.elapsedSec ? `<span class="ch-num mono">الزمن: ${formatDurationClock(res.elapsedSec)}</span>` : ""}
            </div>
            <h2 style="margin:0 0 4px;">تقرير نتيجة الفاينل التجريبي التفصيلي</h2>
            <p style="margin:0;color:var(--text-muted);font-size:14px;">تمت إضافة الأسئلة الخاطئة تلقائياً إلى قائمة «أخطائي» لإتقانها.</p>
          </div>
          <div style="text-align:center;">
            <div class="score-circle">${res.score} / ${res.total}</div>
            <div style="font-size:15px;font-weight:700;color:var(--text-soft);" class="mono">${pct}%</div>
          </div>
        </div>

        <div class="radar-section-grid">
          <div class="radar-card">
            <h3 style="margin:0 0 6px;font-size:15px;text-align:center;">📊 رادار الأداء عبر الشابترات الثمانية</h3>
            ${renderChapterRadarSvg(res.perChapter)}
          </div>
          <div class="diagnostic-card">
            <h3 style="margin:0 0 6px;font-size:15px;">تحليل الدرجات ونقاط القوة والضعف:</h3>
            <div class="ch-bar-list">${barsHtml}</div>
            ${weakLinksHtml}
          </div>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px;">
          <button type="button" class="btn btn-primary" id="btnRetakeMock">محاولة فاينل جديدة ↻</button>
          <button type="button" class="btn" data-open-view="mistakes">مراجعة أخطائي الآن 🔴</button>
          <button type="button" class="btn" id="btnBackDash">العودة للرئيسية</button>
        </div>

        <h3 style="margin:20px 0 8px;font-size:16px;">مراجعة جميع الأسئلة مع الشرح العربي (40 سؤالاً):</h3>
        ${reviewHtml}
      </div>
    `;
  }

  // ========================================================
  // Main Render & Event Wiring
  // ========================================================
  function render() {
    if (WB) WB.unmountActive();

    const main = document.getElementById("appMain");
    if (ui.view === "dashboard") main.innerHTML = renderDashboard();
    else if (ui.view === "mock") main.innerHTML = renderMockExam();
    else if (ui.view === "mock_result") main.innerHTML = renderMockResult();
    else main.innerHTML = renderQuizRunner();

    bindViewEvents();
    mountWhiteboardIfPresent();
  }

  function mountWhiteboardIfPresent() {
    if (!WB) return;
    const stageEl = document.getElementById("wbStage");
    const canvasEl = document.getElementById("wbCanvas");
    const overlayEl = document.getElementById("wbOverlay");
    if (!stageEl || !canvasEl) return;

    const qid = stageEl.getAttribute("data-wb-qid");
    WB.mount({
      qid,
      stageEl,
      canvasEl,
      overlayEl,
      isInteractive: ui.wbOpen,
      onClose: () => {
        ui.wbOpen = false;
        render();
      },
      onStateChange: ({ hasDrawing }) => {
        const badge = document.getElementById("wbSavedBadge");
        if (badge) badge.style.display = hasDrawing ? "inline-flex" : "none";
      },
      onToast: showToast
    });
  }

  function appendElementSymbolToFormula(current, sym) {
    const cur = String(current || "").trim();
    const esc = sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const tailRe = new RegExp(`${esc}(\\d*)$`);
    const m = cur.match(tailRe);
    if (m) {
      const prevCount = m[1] ? parseInt(m[1], 10) : 1;
      return cur.slice(0, cur.length - m[0].length) + sym + String(prevCount + 1);
    }
    return cur + sym;
  }

  function refreshMolarMassOutputsOnly(excludeInputEl) {
    if (!TOOLS) return;
    ["PT", "Conv"].forEach(sfx => {
      const inp = document.getElementById(`mmInput_${sfx}`);
      if (inp && inp !== excludeInputEl) {
        inp.value = ui.mmFormula;
      }
      const container = document.querySelector(`[data-mm-widget="${sfx}"]`);
      if (container) {
        // Re-render output section cleanly without touching focused input
        const tmp = document.createElement("div");
        tmp.innerHTML = TOOLS.renderMolarMassWidgetHtml(ui.mmFormula, sfx);
        const freshOut = tmp.querySelector(`[data-mm-output="${sfx}"]`);
        const curOut = container.querySelector(`[data-mm-output="${sfx}"]`);
        if (freshOut && curOut) {
          curOut.innerHTML = freshOut.innerHTML;
        }
      }
    });
  }

  function bindViewEvents() {
    // Dashboard Bank Switcher ([البنوك الأساسية] ⇄ [البنوك المختصرة ⚡])
    document.querySelectorAll("[data-switch-bank]").forEach(btn => {
      btn.addEventListener("click", () => {
        const b = btn.getAttribute("data-switch-bank");
        state.activeBankTab = b === "concise" ? "concise" : "main";
        persistState();
        render();
      });
    });

    // Dashboard / Result chapter openers (Main & Concise)
    document.querySelectorAll("[data-open-chapter]").forEach(btn => {
      btn.addEventListener("click", () => {
        stopMockTimer();
        const bankAttr = btn.getAttribute("data-bank-type");
        ui.chapterBank = bankAttr === "concise" ? "concise" : (bankAttr === "main" ? "main" : state.activeBankTab);
        state.activeBankTab = ui.chapterBank;
        ui.chapterNum = Number(btn.getAttribute("data-open-chapter"));
        ui.view = "chapter";
        ui.filter = "all";
        ui.qIndex = 0;
        ui.wbOpen = false;
        ui.activeTool = null;
        state.lastActiveView = "chapter";
        persistState();
        resetQuestionTransientState();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    document.querySelectorAll("[data-open-view]").forEach(btn => {
      btn.addEventListener("click", () => {
        stopMockTimer();
        ui.view = btn.getAttribute("data-open-view");
        ui.sourceFilter = "all";
        ui.qIndex = 0;
        ui.wbOpen = false;
        ui.activeTool = null;
        state.lastActiveView = ui.view;
        persistState();
        resetQuestionTransientState();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    const btnStartMock = document.getElementById("btnStartMock");
    if (btnStartMock) btnStartMock.addEventListener("click", openMockSetupModal);

    const btnRetakeMock = document.getElementById("btnRetakeMock");
    if (btnRetakeMock) btnRetakeMock.addEventListener("click", openMockSetupModal);

    ["btnBackDash", "btnBackDashEmpty"].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("click", () => {
          stopMockTimer();
          ui.wbOpen = false;
          ui.view = "dashboard";
          state.lastActiveView = "dashboard";
          persistState();
          render();
        });
      }
    });

    const btnExitMockSave = document.getElementById("btnExitMockSave");
    if (btnExitMockSave) {
      btnExitMockSave.addEventListener("click", () => {
        syncActiveMockToState();
        stopMockTimer();
        ui.wbOpen = false;
        ui.view = "dashboard";
        state.lastActiveView = "dashboard";
        persistState();
        showToast("تم حفظ تقدم الاختبار مؤقتاً — يمكنك استكماله في أي وقت ✓");
        render();
      });
    }

    // Feature 6: Filter tabs + Source Filter tabs + Smart Resume button
    document.querySelectorAll("[data-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        ui.filter = btn.getAttribute("data-filter");
        ui.qIndex = 0;
        ui.wbOpen = false;
        resetQuestionTransientState();
        render();
      });
    });

    document.querySelectorAll("[data-source-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        ui.sourceFilter = btn.getAttribute("data-source-filter") || "all";
        ui.qIndex = 0;
        ui.wbOpen = false;
        resetQuestionTransientState();
        render();
      });
    });

    const btnSmartResume = document.getElementById("btnSmartResume");
    if (btnSmartResume) {
      btnSmartResume.addEventListener("click", () => {
        const targetIdx = Number(btnSmartResume.getAttribute("data-resume-idx")) || 0;
        ui.filter = "all";
        ui.qIndex = targetIdx;
        ui.wbOpen = false;
        resetQuestionTransientState();
        render();
        showToast(`تم الانتقال إلى آخر سؤال توقفت عنده (#${targetIdx + 1}) ↩`);
      });
    }

    // Feature 7: Smart Mistake Mastery Mode Toggle
    document.querySelectorAll("[data-mastery-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        const m = btn.getAttribute("data-mastery-mode");
        state.smartMistakeMode = m === "smart";
        persistState();
        showToast(state.smartMistakeMode
          ? "تم تفعيل الوضع الذكي (يتطلب الحل الصحيح مرتين متتاليتين 2/2) 🧠"
          : "تم تفعيل الوضع العادي (يُحذف الخطأ من أول إجابة صحيحة) ⚡");
        render();
      });
    });

    // Feature 1: Smart Whiteboard Toggle & Peek Toggle
    const btnWb = document.getElementById("btnToggleWhiteboard");
    if (btnWb) {
      btnWb.addEventListener("click", () => {
        ui.wbOpen = !ui.wbOpen;
        if (ui.wbOpen) ui.wbHideSavedPeek = false;
        render();
      });
    }
    const btnWbPeek = document.getElementById("btnToggleWbPeek");
    if (btnWbPeek) {
      btnWbPeek.addEventListener("click", () => {
        ui.wbHideSavedPeek = !ui.wbHideSavedPeek;
        render();
      });
    }

    // Feature 4: Smart Hint Toggle
    const btnHint = document.getElementById("btnToggleHint");
    if (btnHint) {
      btnHint.addEventListener("click", () => {
        ui.hintOpen = !ui.hintOpen;
        render();
      });
    }

    // Option selection (normal quiz)
    document.querySelectorAll("[data-opt-idx]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (ui.checked) return;
        ui.selectedOpt = Number(btn.getAttribute("data-opt-idx"));
        render();
      });
    });

    // Check answer (normal quiz)
    const btnCheck = document.getElementById("btnCheckAnswer");
    if (btnCheck) {
      btnCheck.addEventListener("click", () => {
        const list = getFilteredList();
        const q = ui.pinnedQuestion || list[ui.qIndex];
        if (!q || ui.selectedOpt === null) return;
        ui.checked = true;
        ui.hintOpen = false;
        ui.pinnedQuestion = q;

        const isCorrect = ui.selectedOpt === q.answer;
        state.answered[q.id] = { chosen: ui.selectedOpt, correct: isCorrect };
        const masteryRes = applyMistakeMasteryOnAnswer(q.id, isCorrect);
        ui.lastMasteryStatus = masteryRes;

        if (masteryRes.status === "progress") {
          showToast("أحسنت! تقدّم الإتقان 1/2 — حلّه صحيحاً مرة أخرى لحذفه من أخطائي");
        } else if (masteryRes.status === "mastered_smart") {
          showToast("🎉 إتقان كامل (2/2)! تم حذف السؤال من قائمة أخطائي");
        }

        persistState();
        render();
      });
    }

    function advanceNormalQuiz(delta) {
      const prevPinned = ui.pinnedQuestion;
      const list = getFilteredList();
      if (list.length === 0) {
        resetQuestionTransientState();
        ui.wbOpen = false;
        if (delta > 0 && ui.view === "mistakes") {
          showToast("🎉 مبروك! أتقنت جميع الأسئلة في قائمة أخطائي");
        }
        render();
        return;
      }

      if (prevPinned) {
        const stillIdx = list.findIndex(item => item.id === prevPinned.id);
        if (stillIdx === -1) {
          // The question was removed from current filtered list (e.g. mastered in mistakes or answered in unanswered filter)!
          // Current ui.qIndex already points to the next item in the shrunk list!
          if (delta < 0) ui.qIndex = Math.max(0, ui.qIndex - 1);
          else ui.qIndex = Math.min(list.length - 1, ui.qIndex);
        } else {
          ui.qIndex = Math.max(0, Math.min(list.length - 1, stillIdx + delta));
        }
      } else {
        ui.qIndex = Math.max(0, Math.min(list.length - 1, ui.qIndex + delta));
      }

      resetQuestionTransientState();
      render();
    }

    const btnNextQ = document.getElementById("btnNextQ");
    if (btnNextQ) {
      btnNextQ.addEventListener("click", () => {
        const list = getFilteredList();
        const wasRemoved = ui.pinnedQuestion && !list.some(x => x.id === ui.pinnedQuestion.id);
        if (wasRemoved) {
          if (list.length === 0) {
            resetQuestionTransientState();
            ui.wbOpen = false;
            ui.view = "dashboard";
            render();
          } else {
            if (ui.qIndex >= list.length) ui.qIndex = 0;
            resetQuestionTransientState();
            render();
          }
          return;
        }
        if (ui.qIndex + 1 < list.length) {
          advanceNormalQuiz(1);
        } else {
          resetQuestionTransientState();
          ui.wbOpen = false;
          ui.view = "dashboard";
          render();
        }
      });
    }

    const btnNextQNav = document.getElementById("btnNextQNav");
    if (btnNextQNav) btnNextQNav.addEventListener("click", () => advanceNormalQuiz(1));

    const btnPrevQ = document.getElementById("btnPrevQ");
    if (btnPrevQ) btnPrevQ.addEventListener("click", () => advanceNormalQuiz(-1));

    const btnRetryQ = document.getElementById("btnRetryQ");
    if (btnRetryQ) {
      btnRetryQ.addEventListener("click", () => {
        const keepQ = ui.pinnedQuestion;
        resetQuestionTransientState();
        // Keep question pinned if user wants to retry it right away
        const list = getFilteredList();
        if (keepQ && !list.some(x => x.id === keepQ.id)) {
          ui.pinnedQuestion = keepQ;
        }
        render();
      });
    }

    const btnJumpGo = document.getElementById("btnJumpGo");
    if (btnJumpGo) {
      btnJumpGo.addEventListener("click", () => {
        const inp = document.getElementById("jumpInput");
        const list = getFilteredList();
        if (!inp || !list.length) return;
        const target = Math.max(1, Math.min(list.length, parseInt(inp.value, 10) || 1));
        ui.qIndex = target - 1;
        resetQuestionTransientState();
        render();
      });
    }

    // Bookmark toggle
    const btnBm = document.getElementById("btnToggleBookmark");
    if (btnBm) {
      btnBm.addEventListener("click", () => {
        const q = ui.view === "mock"
          ? ui.mockQuestions[ui.mockIdx]
          : (ui.pinnedQuestion || getFilteredList()[ui.qIndex]);
        if (!q) return;
        if (state.bookmarks[q.id]) {
          delete state.bookmarks[q.id];
          showToast("تمت إزالة السؤال من المعلّمة");
        } else {
          state.bookmarks[q.id] = true;
          showToast("تم تعليم السؤال للمراجعة ⭐");
        }
        persistState();
        render();
      });
    }

    // Mock exam controls (Real & Practice modes)
    document.querySelectorAll("[data-mock-opt]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (ui.mockMode === "practice" && ui.mockChecked[ui.mockIdx]) return;
        ui.mockAnswers[ui.mockIdx] = Number(btn.getAttribute("data-mock-opt"));
        syncActiveMockToState();
        render();
      });
    });

    const btnCheckMockPractice = document.getElementById("btnCheckMockPractice");
    if (btnCheckMockPractice) {
      btnCheckMockPractice.addEventListener("click", () => {
        const chosen = ui.mockAnswers[ui.mockIdx];
        const q = ui.mockQuestions[ui.mockIdx];
        if (chosen === undefined || !q) return;
        ui.mockChecked[ui.mockIdx] = true;
        ui.hintOpen = false;
        const isCorrect = chosen === q.answer;
        state.answered[q.id] = { chosen, correct: isCorrect };
        applyMistakeMasteryOnAnswer(q.id, isCorrect);
        syncActiveMockToState();
        render();
      });
    }

    const btnToggleMockFlag = document.getElementById("btnToggleMockFlag");
    if (btnToggleMockFlag) {
      btnToggleMockFlag.addEventListener("click", () => {
        if (ui.mockFlagged[ui.mockIdx]) delete ui.mockFlagged[ui.mockIdx];
        else ui.mockFlagged[ui.mockIdx] = true;
        syncActiveMockToState();
        render();
      });
    }

    document.querySelectorAll("[data-mock-jump]").forEach(pill => {
      pill.addEventListener("click", () => {
        ui.mockIdx = Number(pill.getAttribute("data-mock-jump")) || 0;
        ui.hintOpen = false;
        ui.wbHideSavedPeek = false;
        syncActiveMockToState();
        render();
      });
    });

    const btnMockPrev = document.getElementById("btnMockPrev");
    if (btnMockPrev) {
      btnMockPrev.addEventListener("click", () => {
        if (ui.mockIdx > 0) {
          ui.mockIdx--;
          ui.hintOpen = false;
          ui.wbHideSavedPeek = false;
          syncActiveMockToState();
          render();
        }
      });
    }
    const btnMockNext = document.getElementById("btnMockNext");
    if (btnMockNext) {
      btnMockNext.addEventListener("click", () => {
        if (ui.mockIdx < ui.mockQuestions.length - 1) {
          ui.mockIdx++;
          ui.hintOpen = false;
          ui.wbHideSavedPeek = false;
          syncActiveMockToState();
          render();
        }
      });
    }
    ["btnSubmitMock", "btnSubmitMockBottom"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", requestSubmitMockExam);
    });

    // Helper toolbar toggles
    document.querySelectorAll("[data-tool-toggle]").forEach(btn => {
      btn.addEventListener("click", () => {
        const t = btn.getAttribute("data-tool-toggle");
        ui.activeTool = ui.activeTool === t ? null : t;
        render();
      });
    });

    const btnToggleSciCalc = document.getElementById("btnToggleSciCalc");
    if (btnToggleSciCalc && TOOLS) {
      btnToggleSciCalc.addEventListener("click", () => {
        TOOLS.toggleCalculator();
      });
    }

    // Feature 2: Molar Mass Calculator live wiring
    document.querySelectorAll("[data-mm-input]").forEach(inp => {
      inp.addEventListener("input", () => {
        ui.mmFormula = inp.value;
        refreshMolarMassOutputsOnly(inp);
      });
    });
    document.querySelectorAll("[data-mm-preset]").forEach(chip => {
      chip.addEventListener("click", () => {
        ui.mmFormula = chip.getAttribute("data-mm-preset");
        refreshMolarMassOutputsOnly(null);
      });
    });
    document.querySelectorAll("[data-mm-insert]").forEach(btn => {
      btn.addEventListener("click", () => {
        ui.mmFormula = (ui.mmFormula || "") + btn.getAttribute("data-mm-insert");
        refreshMolarMassOutputsOnly(null);
      });
    });
    document.querySelectorAll("[data-mm-clear]").forEach(btn => {
      btn.addEventListener("click", () => {
        ui.mmFormula = "";
        refreshMolarMassOutputsOnly(null);
      });
    });

    // Periodic Table search & click-to-append-element
    const ptInput = document.getElementById("ptSearchInput");
    if (ptInput) {
      ptInput.addEventListener("input", (e) => {
        ui.ptQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const newInp = document.getElementById("ptSearchInput");
        if (newInp) { newInp.focus(); newInp.setSelectionRange(pos, pos); }
      });
    }
    document.querySelectorAll("[data-el-z]").forEach(cell => {
      cell.addEventListener("click", () => {
        ui.ptSelectedZ = Number(cell.getAttribute("data-el-z"));
        const sym = cell.getAttribute("data-el-sym");
        if (sym) {
          ui.mmFormula = appendElementSymbolToFormula(ui.mmFormula, sym);
        }
        render();
      });
    });

    // Live Temperature Converter
    const cIn = document.getElementById("calcC");
    const kIn = document.getElementById("calcK");
    const fIn = document.getElementById("calcF");
    if (cIn && kIn && fIn) {
      cIn.addEventListener("input", () => {
        ui.tempC = cIn.value;
        const v = parseFloat(cIn.value);
        if (!isNaN(v)) {
          ui.tempK = (v + 273.15).toFixed(2);
          ui.tempF = ((v * 9) / 5 + 32).toFixed(2);
          kIn.value = ui.tempK;
          fIn.value = ui.tempF;
        }
      });
      kIn.addEventListener("input", () => {
        ui.tempK = kIn.value;
        const v = parseFloat(kIn.value);
        if (!isNaN(v)) {
          const c = v - 273.15;
          ui.tempC = c.toFixed(2);
          ui.tempF = ((c * 9) / 5 + 32).toFixed(2);
          cIn.value = ui.tempC;
          fIn.value = ui.tempF;
        }
      });
      fIn.addEventListener("input", () => {
        ui.tempF = fIn.value;
        const v = parseFloat(fIn.value);
        if (!isNaN(v)) {
          const c = ((v - 32) * 5) / 9;
          ui.tempC = c.toFixed(2);
          ui.tempK = (c + 273.15).toFixed(2);
          cIn.value = ui.tempC;
          kIn.value = ui.tempK;
        }
      });
    }
  }

  // ========================================================
  // Global Header & Modals Controls
  // ========================================================
  document.getElementById("btnHome").addEventListener("click", () => {
    if (ui.view === "mock") syncActiveMockToState();
    stopMockTimer();
    ui.wbOpen = false;
    ui.view = "dashboard";
    state.lastActiveView = "dashboard";
    persistState();
    render();
  });

  const btnTopCalc = document.getElementById("btnTopCalc");
  if (btnTopCalc && TOOLS) {
    btnTopCalc.addEventListener("click", () => TOOLS.toggleCalculator());
  }

  document.getElementById("btnTheme").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    persistState();
    applyTheme();
    if (ui.wbOpen) render();
  });

  // Mock Exam Setup Modal global listeners
  const mockSetupModal = document.getElementById("mockSetupModal");
  if (mockSetupModal) {
    document.getElementById("btnCloseMockSetup").addEventListener("click", () => {
      mockSetupModal.classList.remove("open");
    });
    mockSetupModal.addEventListener("click", (e) => {
      if (e.target === mockSetupModal) mockSetupModal.classList.remove("open");
    });

    document.querySelectorAll("[data-mock-mode-card]").forEach(card => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("input") || e.target.closest("[data-min-preset]")) return;
        ui.setupMockMode = card.getAttribute("data-mock-mode-card");
        syncMockSetupCards();
      });
    });

    const durInput = document.getElementById("mockDurationInput");
    if (durInput) {
      durInput.addEventListener("input", () => {
        ui.setupDurationMin = Math.max(5, Math.min(300, parseInt(durInput.value, 10) || 120));
        ui.setupMockMode = "real";
        document.querySelectorAll("[data-min-preset]").forEach(chip => {
          chip.classList.toggle("active", Number(chip.getAttribute("data-min-preset")) === ui.setupDurationMin);
        });
        document.querySelectorAll("[data-mock-mode-card]").forEach(card => {
          card.classList.toggle("selected", card.getAttribute("data-mock-mode-card") === "real");
        });
      });
    }

    document.querySelectorAll("[data-min-preset]").forEach(chip => {
      chip.addEventListener("click", () => {
        ui.setupDurationMin = Number(chip.getAttribute("data-min-preset")) || 120;
        ui.setupMockMode = "real";
        syncMockSetupCards();
      });
    });

    document.querySelectorAll("[data-mock-source]").forEach(btn => {
      btn.addEventListener("click", () => {
        ui.setupMockSource = btn.getAttribute("data-mock-source") === "concise" ? "concise" : "main";
        syncMockSetupCards();
      });
    });

    document.getElementById("btnConfirmStartMock").addEventListener("click", () => {
      const inp = document.getElementById("mockDurationInput");
      if (inp) ui.setupDurationMin = Math.max(5, Math.min(300, parseInt(inp.value, 10) || 120));
      mockSetupModal.classList.remove("open");
      startNewMockExam(ui.setupMockMode, ui.setupDurationMin, ui.setupMockSource);
    });
  }

  // Submit Confirmation Modal
  const submitConfirmModal = document.getElementById("submitConfirmModal");
  if (submitConfirmModal) {
    document.getElementById("btnCancelSubmitMock").addEventListener("click", () => {
      submitConfirmModal.classList.remove("open");
    });
    document.getElementById("btnForceSubmitMock").addEventListener("click", () => {
      finishMockExam(true);
    });
    submitConfirmModal.addEventListener("click", (e) => {
      if (e.target === submitConfirmModal) submitConfirmModal.classList.remove("open");
    });
  }

  // Transfer Progress Modal (includes Device ID + state + whiteboard vectors)
  const transferModal = document.getElementById("transferModal");
  document.getElementById("btnTransfer").addEventListener("click", () => {
    try {
      const payload = Object.assign({}, state, {
        __wbVectors: WB ? WB.exportAllVectors() : {}
      });
      const jsonStr = JSON.stringify(payload);
      const bytes = new TextEncoder().encode(jsonStr);
      let bin = "";
      bytes.forEach(b => { bin += String.fromCharCode(b); });
      document.getElementById("exportCode").value = btoa(bin);
    } catch (e) {
      document.getElementById("exportCode").value = "";
    }
    document.getElementById("importCode").value = "";
    transferModal.classList.add("open");
  });

  document.getElementById("btnCloseTransfer").addEventListener("click", () => {
    transferModal.classList.remove("open");
  });
  transferModal.addEventListener("click", (e) => {
    if (e.target === transferModal) transferModal.classList.remove("open");
  });

  document.getElementById("btnCopyExport").addEventListener("click", () => {
    const ta = document.getElementById("exportCode");
    ta.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(() => showToast("تم نسخ كود التقدم بنجاح 📋")).catch(() => {
        document.execCommand("copy");
        showToast("تم نسخ كود التقدم بنجاح 📋");
      });
    } else {
      document.execCommand("copy");
      showToast("تم نسخ كود التقدم بنجاح 📋");
    }
  });

  document.getElementById("btnDoImport").addEventListener("click", () => {
    const raw = document.getElementById("importCode").value.trim();
    if (!raw) { showToast("الرجاء لصق كود Base64 أولاً"); return; }
    try {
      const bin = atob(raw);
      const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
      const decoded = JSON.parse(new TextDecoder().decode(bytes));
      if (!decoded || typeof decoded !== "object" || !decoded.deviceId) {
        throw new Error("invalid");
      }
      if (decoded.__wbVectors && WB) {
        WB.importAllVectors(decoded.__wbVectors);
        delete decoded.__wbVectors;
      }
      state = migrateState(Object.assign(createDefaultState(), decoded));
      persistState();
      applyTheme();
      updateTopbar();
      transferModal.classList.remove("open");
      render();
      showToast("تمت استعادة التقدم بنجاح ✓");
    } catch (e) {
      showToast("كود غير صالح، تأكد من نسخه كاملاً");
    }
  });

  // Boot
  applyTheme();
  updateTopbar();
  render();
})();
