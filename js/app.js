(function () {
  "use strict";

  const CHAPTERS = window.CHEM101_CHAPTERS || [];
  const RAW_CONCISE_BANKS = window.CONCISE_BANKS || {};
  const RAW_SHATHA_BANKS = window.SHATHA_BANKS || {};
  const ELEMENTS = window.CHEM101_ELEMENTS || [];
  const WB = window.CHEM101_WB;
  const TOOLS = window.CHEM101_TOOLS;
  const FOCUS = window.CHEM101_FOCUS;
  const WEAPONS = window.CHEM101_WEAPONS;
  const AI = window.CHEM101_AI;
  const ANALYTICS = window.CHEM101_ANALYTICS;
  const ADMIN = window.CHEM101_ADMIN;
  const MODES = window.CHEM101_MODES;

  const MOCK_DISTRIBUTION = { 1: 1, 2: 4, 3: 5, 4: 3, 5: 3, 6: 4, 7: 10, 8: 10 };

  // Build flat lookup map by question ID (Read-Only reference to source data; Admin overrides apply in-memory)
  const QUESTION_MAP = {};
  const CHAPTER_INDEX_MAP = {};
  const CONCISE_INDEX_MAP = {};
  const SHATHA_INDEX_MAP = {};
  let TOTAL_MAIN_QUESTIONS = 0;
  let TOTAL_CONCISE_QUESTIONS = 0;
  let TOTAL_SHATHA_QUESTIONS = 0;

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
      return {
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

  // Build normalized read-only view of window.SHATHA_BANKS ("بنوك شذى 🌸") without mutating source data
  const SHATHA_CHAPTERS = [];
  for (let chNum = 1; chNum <= 8; chNum++) {
    const chKey = "ch" + chNum;
    const rawEntry = RAW_SHATHA_BANKS[chKey] || RAW_SHATHA_BANKS[String(chNum)] || [];
    const rawArr = Array.isArray(rawEntry)
      ? rawEntry
      : (rawEntry && Array.isArray(rawEntry.questions) ? rawEntry.questions : []);
    const meta = CHAPTERS.find(c => c.chapter === chNum) || {
      chapter: chNum,
      key: chKey,
      title_ar: chNum === 8 ? "الشابتر الثامن (Ch 12): الخواص الفيزيائية للمحاليل" : "الشابتر " + chNum,
      title_en: chNum === 8 ? "Ch 8 (Ch 12): Physical Properties of Solutions" : "Chapter " + chNum
    };
    const normQs = rawArr.map((rq, idx) => {
      let optsArr = [];
      let optLetters = ["A", "B", "C", "D"];
      let ansIdx = 0;
      if (Array.isArray(rq.options)) {
        optsArr = rq.options.slice();
        optLetters = optsArr.map((_, i) => String.fromCharCode(65 + i));
        if (typeof rq.answer === "number") {
          ansIdx = Math.max(0, Math.min(optsArr.length - 1, rq.answer));
        } else if (rq.correct !== undefined) {
          const ltr = String(rq.correct).trim().toUpperCase();
          ansIdx = Math.max(0, optLetters.indexOf(ltr));
        }
      } else if (rq.options && typeof rq.options === "object") {
        optLetters = Object.keys(rq.options).sort();
        optsArr = optLetters.map(k => rq.options[k]);
        const ltr = String(rq.correct || rq.answer || "A").trim().toUpperCase();
        ansIdx = Math.max(0, optLetters.indexOf(ltr));
      }
      return {
        id: `s_${chKey}_q${String(idx + 1).padStart(3, "0")}`,
        originalId: rq.original_id || rq.id,
        chapter: chNum,
        qnum: idx + 1,
        question: rq.question || "",
        options: optsArr,
        optionLetters: optLetters,
        answer: ansIdx,
        explanation_ar: rq.explanation_ar || "",
        isConcise: false,
        isShatha: true,
        bank: "shatha"
      };
    });
    SHATHA_CHAPTERS.push({
      chapter: chNum,
      key: "s_" + chKey,
      title_ar: meta.title_ar,
      title_en: meta.title_en,
      count: normQs.length,
      isConcise: false,
      isShatha: true,
      questions: normQs
    });
  }

  function rebuildQuestionIndexes() {
    if (ADMIN) {
      ADMIN.applyOverridesToRuntime(CHAPTERS, CONCISE_CHAPTERS, QUESTION_MAP, SHATHA_CHAPTERS);
    }
    TOTAL_MAIN_QUESTIONS = 0;
    TOTAL_CONCISE_QUESTIONS = 0;
    TOTAL_SHATHA_QUESTIONS = 0;
    CHAPTERS.forEach(ch => {
      ch.questions.forEach((q, idx) => {
        QUESTION_MAP[q.id] = q;
        CHAPTER_INDEX_MAP[q.id] = idx;
        TOTAL_MAIN_QUESTIONS++;
      });
    });
    CONCISE_CHAPTERS.forEach(ch => {
      ch.questions.forEach((q, idx) => {
        QUESTION_MAP[q.id] = q;
        CONCISE_INDEX_MAP[q.id] = idx;
        TOTAL_CONCISE_QUESTIONS++;
      });
    });
    SHATHA_CHAPTERS.forEach(ch => {
      ch.questions.forEach((q, idx) => {
        QUESTION_MAP[q.id] = q;
        SHATHA_INDEX_MAP[q.id] = idx;
        TOTAL_SHATHA_QUESTIONS++;
      });
    });
  }
  rebuildQuestionIndexes();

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
      answered: {},
      mistakes: {},
      mistakeStreak: {},
      smartMistakeMode: true,
      bookmarks: {},
      activeBankTab: "main",
      lastChapterPos: {},
      lastConcisePos: {},
      lastShathaPos: {},
      mockHistory: [],
      activeMockSession: null,
      lastActiveView: "dashboard",
      // Super-Platform Persistent Study State
      gamification: {
        xp: 0,
        streak: 0,
        lastStudyDate: null,
        freezeWeekUsed: null,
        dailyGoal: 25,
        dailyCounts: {},
        combo: 0,
        bestCombo: 0,
        badges: {},
        bestSuddenDeath: 0,
        bestBlitz5m: 0
      },
      mistakeReasons: {},       // M4: { [qid]: reasonId }
      pinnedAiExplanations: {}, // M7: { [qid]: markdownStr }
      questionTimings: {},      // M10 + #44: { [qid]: { sec, correct } }
      anki: {}                  // #21/#25: { [qid]: { reps, intervalDays, ease, dueAt, lastRated } }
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
    if (!st.lastShathaPos || typeof st.lastShathaPos !== "object") st.lastShathaPos = {};
    if (!["main", "concise", "shatha"].includes(st.activeBankTab)) st.activeBankTab = "main";
    if (!Array.isArray(st.mockHistory)) st.mockHistory = [];
    if (!st.gamification || typeof st.gamification !== "object") {
      st.gamification = createDefaultState().gamification;
    } else {
      st.gamification = Object.assign(createDefaultState().gamification, st.gamification);
    }
    if (!st.mistakeReasons || typeof st.mistakeReasons !== "object") st.mistakeReasons = {};
    if (!st.pinnedAiExplanations || typeof st.pinnedAiExplanations !== "object") st.pinnedAiExplanations = {};
    if (!st.questionTimings || typeof st.questionTimings !== "object") st.questionTimings = {};
    if (!st.anki || typeof st.anki !== "object") st.anki = {};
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
    try { window.localStorage.setItem(LS_KEY, JSON.stringify(st)); } catch (e) {}
  }

  function openIDB() {
    return new Promise((resolve, reject) => {
      try {
        if (!window.indexedDB) return reject(new Error("no idb"));
        const req = window.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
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
  // UI Runtime State
  // ========================================================
  const ui = {
    view: "dashboard",     // dashboard | chapter | mistakes | bookmarks | custom_queue | reels | lab | analytics | mock | mock_result
    chapterBank: "main",
    chapterNum: 1,
    filter: "all",         // all | unanswered | mistakes | bookmarked | stars3
    sourceFilter: "all",   // all | main | concise
    qIndex: 0,
    selectedOpt: null,
    checked: false,
    pinnedQuestion: null,
    lastMasteryStatus: null,
    hintOpen: false,
    wbOpen: false,
    wbHideSavedPeek: false,
    skipGridOpen: false,   // #10 Quick Skip & Jump Grid
    // M1–M10 Weapons UI State
    m1GlossEnabled: false, // M1 Smart Partial Glossing OFF by default; only runs on explicit user click
    m2Open: false,         // M2 3-Line Deconstructor
    m3Loading: false,
    m3TwinData: null,      // { question, options, answer, explanation_ar, chosenOpt }
    m6DiffOpen: false,     // M6 Side-by-Side Trap Diff
    shuffleOptions: false, // #8 Option Shuffle toggle
    optionPermMap: {},     // { [qid]: [0,1,2,3] }
    stepRevealMode: false, // #11 Progressive Step-by-Step explanation reveal
    stepRevealCount: 1,
    questionOpenedAtMs: Date.now(),
    lastOpenedQid: null,
    reportTargetQ: null,
    // Custom Challenge Queue (#6 Sudden Death, #7 Blitz 5m, #95 Friend Challenge, #21 Anki)
    customQueueTitle: "",
    customQueueMode: "",   // "sudden_death" | "blitz" | "friend_challenge" | "anki"
    customQueueList: [],
    customQueueScore: 0,
    blitzEndTimeMs: 0,
    // Helper tools
    activeTool: null,
    ptQuery: "",
    ptSelectedZ: 6,
    mmFormula: "",
    tempC: "25",
    tempK: "298.15",
    tempF: "77.00",
    // Mock exam
    setupMockMode: "real",
    setupMockSource: "main",
    setupDurationMin: 120,
    mockMode: "real",
    mockSource: "main",
    mockDurationMin: 120,
    mockStartedAtMs: 0,
    mockEndTimeMs: 0,
    mockRemainingSec: 7200,
    mockQuestions: [],
    mockAnswers: {},
    mockChecked: {},
    mockFlagged: {},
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
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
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
    ui.mockSource = sess.source === "shatha" ? "shatha" : (sess.source === "concise" ? "concise" : "main");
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

  // Hydrate State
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

  // ========================================================
  // Helpers & Formatting
  // ========================================================
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => el.classList.remove("show"), 2900);
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatChemHtml(str, useGlossing) {
    let s = escapeHtml(str);
    s = s.replace(/([A-Za-z\)])(\d+)(?![A-Za-z]*=)/g, "$1<sub>$2</sub>");
    s = s.replace(/10\^(-?\d+)/g, "10<sup>$1</sup>");
    if (useGlossing && WEAPONS) {
      s = WEAPONS.applyPartialGlossingToHtml(s);
    }
    return s;
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme || "dark");
    const btn = document.getElementById("btnTheme");
    if (btn) btn.textContent = state.theme === "dark" ? "الوضع النهاري ☀️" : "الوضع الليلي 🌙";
    if (WB && typeof WB.refreshTheme === "function") WB.refreshTheme();
  }

  function applyAdminSiteSettingsToDom() {
    if (!ADMIN) return;
    const s = ADMIN.getSettings();
    const annBar = document.getElementById("adminAnnouncementBar");
    if (annBar) {
      if (s.announcementEnabled && s.announcementText) {
        annBar.style.display = "block";
        annBar.textContent = "📢 " + s.announcementText;
      } else {
        annBar.style.display = "none";
      }
    }
    const sig = document.getElementById("footerSigName");
    if (sig) sig.textContent = s.signatureName || "سعد";

    const f = s.features || {};
    const fab = document.getElementById("heisenbergFab");
    if (fab) fab.style.display = f.aiTutor === false ? "none" : "inline-flex";
    const prayerPill = document.getElementById("prayerStatusPill");
    if (prayerPill) prayerPill.style.display = f.prayerBar === false ? "none" : "inline-flex";
    const streakPill = document.getElementById("topStreakPill");
    const xpPill = document.getElementById("topXpPill");
    if (streakPill) streakPill.style.display = f.gamification === false ? "none" : "inline-flex";
    if (xpPill) xpPill.style.display = f.gamification === false ? "none" : "inline-flex";
  }

  function updateTopbar() {
    const badge = document.getElementById("deviceBadge");
    if (badge) badge.textContent = state.deviceId;
    const g = state.gamification || {};
    const streakEl = document.getElementById("topStreakPill");
    if (streakEl) {
      const hasFreeze = !g.freezeWeekUsed;
      streakEl.innerHTML = `🔥 ${g.streak || 0} يوم ${hasFreeze ? '<span title="لديك تجميد أسبوعي متاح لحماية السلسلة">❄️</span>' : ""}`;
    }
    const xpEl = document.getElementById("topXpPill");
    if (xpEl) xpEl.textContent = `${g.xp || 0} XP`;

    const sfxBtn = document.getElementById("btnSfxMute");
    if (sfxBtn && FOCUS) sfxBtn.textContent = FOCUS.isMuted() ? "🔇" : "🔊";

    // Sync mobile bottom nav active tab
    document.querySelectorAll("[data-mob-nav]").forEach(btn => {
      const nav = btn.getAttribute("data-mob-nav");
      btn.classList.toggle("active", nav === ui.view || (nav === "dashboard" && ["chapter", "mistakes", "bookmarks", "custom_queue", "mock", "mock_result"].includes(ui.view)));
    });
    applyAdminSiteSettingsToDom();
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
    let answeredCount = 0, correctCount = 0, mistakeCount = 0, bookmarkedCount = 0, stars3Count = 0;
    ch.questions.forEach(q => {
      if (state.answered[q.id]) {
        answeredCount++;
        if (state.answered[q.id].correct) correctCount++;
      }
      if (state.mistakes[q.id]) mistakeCount++;
      if (state.bookmarks[q.id]) bookmarkedCount++;
      if (WEAPONS && WEAPONS.getQuestionImportanceStars(q) === 3) stars3Count++;
    });
    return {
      answeredCount,
      unansweredCount: ch.questions.length - answeredCount,
      correctCount,
      mistakeCount,
      bookmarkedCount,
      stars3Count,
      total: ch.questions.length
    };
  }

  function getActiveChaptersCollection() {
    if (ui.chapterBank === "shatha") return SHATHA_CHAPTERS;
    if (ui.chapterBank === "concise") return CONCISE_CHAPTERS;
    return CHAPTERS;
  }

  function getFilteredList() {
    if (ui.view === "custom_queue") {
      return ui.customQueueList || [];
    }
    if (ui.view === "mistakes" || ui.view === "bookmarks") {
      const bucket = ui.view === "mistakes" ? state.mistakes : state.bookmarks;
      const items = Object.keys(bucket).map(id => QUESTION_MAP[id]).filter(Boolean);
      if (ui.sourceFilter === "concise") return items.filter(q => !!q.isConcise);
      if (ui.sourceFilter === "shatha") return items.filter(q => !!q.isShatha);
      if (ui.sourceFilter === "main") return items.filter(q => !q.isConcise && !q.isShatha);
      return items;
    }
    const collection = getActiveChaptersCollection();
    const ch = collection.find(c => c.chapter === ui.chapterNum);
    if (!ch) return [];
    return ch.questions.filter(q => {
      if (ui.filter === "unanswered") return !state.answered[q.id];
      if (ui.filter === "mistakes") return !!state.mistakes[q.id];
      if (ui.filter === "bookmarked") return !!state.bookmarks[q.id];
      if (ui.filter === "stars3") return WEAPONS ? WEAPONS.getQuestionImportanceStars(q) === 3 : true;
      return true;
    });
  }

  function recordChapterPosition(q) {
    if (!q || ui.view !== "chapter") return;
    const isShatha = !!q.isShatha;
    const isConcise = !!q.isConcise;
    const allIdx = isShatha ? SHATHA_INDEX_MAP[q.id] : (isConcise ? CONCISE_INDEX_MAP[q.id] : CHAPTER_INDEX_MAP[q.id]);
    if (typeof allIdx !== "number") return;
    const posStore = isShatha ? state.lastShathaPos : (isConcise ? state.lastConcisePos : state.lastChapterPos);
    const existing = posStore[q.chapter];
    if (allIdx === 0 && existing && existing.allIdx > 0) return;
    posStore[q.chapter] = { qId: q.id, qnum: q.qnum, allIdx, ts: Date.now() };
    persistState();
  }

  function getChapterResumeTarget(ch) {
    if (!ch) return null;
    const posStore = ch.isShatha ? state.lastShathaPos : (ch.isConcise ? state.lastConcisePos : state.lastChapterPos);
    const saved = posStore[ch.chapter];
    if (saved && typeof saved.allIdx === "number" && saved.allIdx > 0 && saved.allIdx < ch.questions.length) {
      return { allIdx: saved.allIdx, qnum: ch.questions[saved.allIdx].qnum, source: "saved" };
    }
    let anyAnswered = false;
    let firstUnansweredIdx = -1;
    for (let i = 0; i < ch.questions.length; i++) {
      if (state.answered[ch.questions[i].id]) anyAnswered = true;
      else if (firstUnansweredIdx === -1) firstUnansweredIdx = i;
    }
    if (anyAnswered && firstUnansweredIdx > 0) {
      return { allIdx: firstUnansweredIdx, qnum: ch.questions[firstUnansweredIdx].qnum, source: "unanswered" };
    }
    return null;
  }

  function applyMistakeMasteryOnAnswer(qid, isCorrect) {
    const wasInMistakes = !!state.mistakes[qid];
    if (!isCorrect) {
      state.mistakes[qid] = true;
      state.mistakeStreak[qid] = 0;
      return { wasInMistakes, status: "wrong", streak: 0 };
    }
    if (!wasInMistakes) return { wasInMistakes: false, status: "clean", streak: 0 };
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

  /**
   * Unified Answer Recorder across Runner, Reels & Practice Modes
   */
  function handleQuestionGraded(q, chosenIdx, isCorrect, elapsedSec) {
    state.answered[q.id] = { chosen: chosenIdx, correct: isCorrect };
    if (elapsedSec > 0 && elapsedSec < 900) {
      state.questionTimings[q.id] = { sec: Math.round(elapsedSec), correct: isCorrect };
    }
    const masteryRes = applyMistakeMasteryOnAnswer(q.id, isCorrect);

    if (FOCUS) {
      const gRes = FOCUS.recordDailyStudyActivity(state, isCorrect);
      if (isCorrect) FOCUS.playCorrect(gRes.combo);
      else FOCUS.playWrong();
      if (gRes.justHitDailyGoal) {
        FOCUS.fireConfetti();
        showToast("🎉 كفو! حققت هدفك اليومي في CHEM 101 بنجاح!");
      } else if (gRes.newBadge) {
        showToast(`🏅 وسام جديد: ${gRes.newBadge}`);
      }
    }
    persistState();
    updateTopbar();
    return masteryRes;
  }

  function resetQuestionTransientState() {
    ui.selectedOpt = null;
    ui.checked = false;
    ui.pinnedQuestion = null;
    ui.lastMasteryStatus = null;
    ui.hintOpen = false;
    ui.wbHideSavedPeek = false;
    ui.m1GlossEnabled = false;
    ui.m2Open = false;
    ui.m3Loading = false;
    ui.m3TwinData = null;
    ui.m6DiffOpen = false;
    ui.stepRevealCount = 1;
    ui.questionOpenedAtMs = Date.now();
  }

  function getOptionPermutation(q) {
    const n = (q.options || []).length;
    const ident = Array.from({ length: n }, (_, i) => i);
    if (!ui.shuffleOptions) return ident;
    if (!ui.optionPermMap[q.id] || ui.optionPermMap[q.id].length !== n) {
      ui.optionPermMap[q.id] = shuffleArray(ident);
    }
    return ui.optionPermMap[q.id];
  }

  // ========================================================
  // Heisenberg AI Context Provider
  // ========================================================
  function getActiveQuestionForAi() {
    if (ui.view === "mock" && ui.mockQuestions[ui.mockIdx]) {
      return {
        question: ui.mockQuestions[ui.mockIdx],
        selectedOpt: ui.mockAnswers[ui.mockIdx] !== undefined ? ui.mockAnswers[ui.mockIdx] : null
      };
    }
    if (["chapter", "mistakes", "bookmarks", "custom_queue"].includes(ui.view)) {
      const list = getFilteredList();
      const q = ui.pinnedQuestion || list[ui.qIndex];
      if (q) return { question: q, selectedOpt: ui.selectedOpt };
    }
    return null;
  }

  if (AI) {
    AI.setContextProvider(getActiveQuestionForAi);
    AI.setBankQuestionsProvider(() => [
      ...CONCISE_CHAPTERS.flatMap(c => c.questions),
      ...SHATHA_CHAPTERS.flatMap(c => c.questions),
      ...CHAPTERS.flatMap(c => c.questions)
    ]);
    AI.onStartAiQuiz((topicTitle, quizQuestions) => {
      ui.customQueueTopicRaw = topicTitle;
      ui.customQueueMistakes = [];
      startCustomQueueSession(`🎯 اختبار هايزنبيرج: ${topicTitle}`, quizQuestions, "ai_quiz");
      showToast(`🎯 بدأ اختبار «${topicTitle}» (${quizQuestions.length} أسئلة) — بالتوفيق!`);
    });
    AI.onToast(showToast);
    AI.onPinExplanation((qid, replyText) => {
      state.pinnedAiExplanations[qid] = replyText;
      persistState();
      showToast("📌 تم تثبيت شرح هايزنبيرج تحت هذا السؤال دائماً (M7)!");
      if (["chapter", "mistakes", "bookmarks", "custom_queue"].includes(ui.view)) render();
    });
  }

  if (ADMIN) {
    ADMIN.configureCallbacks({
      onToast: showToast,
      getCollections: () => ({ chapters: CHAPTERS, conciseChapters: CONCISE_CHAPTERS, shathaChapters: SHATHA_CHAPTERS, questionMap: QUESTION_MAP }),
      onApplyChanges: () => {
        rebuildQuestionIndexes();
        applyAdminSiteSettingsToDom();
        render();
      }
    });
  }

  if (WB && typeof WB.onHydrate === "function") {
    WB.onHydrate(() => { if (ui.view !== "dashboard") render(); });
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
  // Custom Quiz Queue (Used by Heisenberg AI Interactive Quiz)
  // ========================================================
  function startCustomQueueSession(title, questionsArr, modeName) {
    stopMockTimer();
    ui.customQueueTitle = title;
    ui.customQueueMode = modeName;
    ui.customQueueList = questionsArr.slice();
    ui.customQueueScore = 0;
    ui.qIndex = 0;
    ui.wbOpen = false;
    ui.view = "custom_queue";
    ui.blitzEndTimeMs = 0;
    resetQuestionTransientState();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ========================================================
  // Mock Final Exam Setup & Lifecycle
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
      card.classList.toggle("selected", card.getAttribute("data-mock-mode-card") === ui.setupMockMode);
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
    const useShatha = sourceBank === "shatha" && SHATHA_CHAPTERS.length === 8;
    const useConcise = sourceBank === "concise" && CONCISE_CHAPTERS.length === 8;
    const bankCollection = useShatha ? SHATHA_CHAPTERS : (useConcise ? CONCISE_CHAPTERS : CHAPTERS);
    const picked = [];
    for (let chNum = 1; chNum <= 8; chNum++) {
      const need = MOCK_DISTRIBUTION[chNum];
      const ch = bankCollection.find(c => c.chapter === chNum);
      if (ch) picked.push(...shuffleArray(ch.questions).slice(0, need));
    }

    const dur = Math.max(5, Math.min(300, Number(durationMin) || 120));
    const now = Date.now();
    ui.mockMode = mode === "practice" ? "practice" : "real";
    ui.mockSource = useShatha ? "shatha" : (useConcise ? "concise" : "main");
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
    if (ui.mockMode === "real") startMockCountdown();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function requestSubmitMockExam() {
    if (ui.mockMode === "practice") return finishMockExam(true);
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
    for (let c = 1; c <= 8; c++) perChapter[c] = { correct: 0, total: MOCK_DISTRIBUTION[c] };

    const details = ui.mockQuestions.map((q, idx) => {
      const chosen = ui.mockAnswers[idx] !== undefined ? ui.mockAnswers[idx] : null;
      const isCorrect = chosen === q.answer;
      const alreadyRecordedInPractice = ui.mockMode === "practice" && !!ui.mockChecked[idx];

      if (isCorrect) {
        score++;
        perChapter[q.chapter].correct++;
        if (!alreadyRecordedInPractice) applyMistakeMasteryOnAnswer(q.id, true);
      } else {
        if (!alreadyRecordedInPractice) applyMistakeMasteryOnAnswer(q.id, false);
      }
      if (chosen !== null) state.answered[q.id] = { chosen, correct: isCorrect };
      return { q, chosen, isCorrect };
    });

    const elapsedSec = Math.max(1, Math.round((Date.now() - (ui.mockStartedAtMs || Date.now())) / 1000));
    state.mockHistory.unshift({
      date: new Date().toLocaleString("ar-SA"),
      score,
      total: ui.mockQuestions.length,
      mode: ui.mockMode,
      source: ui.mockSource || "main",
      elapsedSec,
      perChapter
    });
    if (state.mockHistory.length > 20) state.mockHistory.pop();
    state.activeMockSession = null;
    state.lastActiveView = "dashboard";
    if (FOCUS && score >= 32) FOCUS.fireConfetti();
    persistState();

    ui.mockResult = { score, total: ui.mockQuestions.length, mode: ui.mockMode, source: ui.mockSource || "main", elapsedSec, perChapter, details };
    ui.wbOpen = false;
    ui.view = "mock_result";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ========================================================
  // Render Helper Toolbar (PT + Molar Mass + Conversions + Calc)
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
      const matched = qLower && (sym.toLowerCase().includes(qLower) || name.toLowerCase().includes(qLower) || String(z) === qLower);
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
    const IC = window.CHEM101_ICONS;
    const ptIco = IC ? IC.svg("flask", 15) : "🧪";
    const convIco = IC ? IC.svg("sliders", 15) : "📐";
    const calcIco = IC ? IC.svg("calculator", 15) : "🧮";

    return `
      <div class="tools-panel">
        <div class="tools-bar liquid-glass ${isOpen ? "open" : ""}">
          <span class="tools-bar-label">الأدوات المساعدة:</span>
          <button type="button" class="btn btn-sm ${ptOpen ? "btn-primary" : ""}" data-tool-toggle="pt">
            ${ptIco} <span>الجدول الدوري والكتلة المولية</span>
          </button>
          <button type="button" class="btn btn-sm ${convOpen ? "btn-primary" : ""}" data-tool-toggle="conv">
            ${convIco} <span>التحويلات والثوابت والحرارة</span>
          </button>
          <button type="button" class="btn btn-sm ${calcOpen ? "btn-primary" : ""}" id="btnToggleSciCalc">
            ${calcIco} <span>الآلة الحاسبة العلمية</span>
          </button>
        </div>

        <div class="tool-content ${ptOpen ? "active" : ""}">
          ${mmPtHtml}
          <div class="pt-search-row">
            <input type="text" class="input" id="ptSearchInput" value="${escapeHtml(ui.ptQuery)}"
              placeholder="ابحث بالرمز أو الاسم أو العدد الذري (مثال: Fe أو Oxygen أو 17)..." style="flex:1;min-width:220px;" />
            <span style="font-size:12px;color:var(--text-muted);">💡 اضغط على أي عنصر لإضافته للصيغة أعلاه</span>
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
          <div class="pt-scroll"><div class="pt-grid">${ptCells}</div></div>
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

  function renderWhiteboardButtonHtml(qid) {
    const hasSaved = WB ? WB.hasDrawing(qid) : false;
    return `
      <button type="button" class="btn btn-sm btn-wb ${ui.wbOpen ? "active" : ""}" id="btnToggleWhiteboard">
        <span>سبورة الحل ✏️</span>
        ${hasSaved ? `<span class="wb-saved-badge" id="wbSavedBadge">محفوظة ✓</span>` : `<span class="wb-saved-badge" id="wbSavedBadge" style="display:none;">محفوظة ✓</span>`}
      </button>
    `;
  }

  function getQuestionImageSrc(q) {
    const I = window.QUESTION_IMAGES;
    if (!I || !q || !q.qnum) return null;
    if (q.isShatha) {
      const sm = window.SHATHA_IMAGE_MAP;
      return (sm && sm[q.id]) || null;
    }
    const bankKey = q.isShatha ? "shatha" : (q.isConcise ? "concise" : "main");
    const ch = String(q.chapter);
    const list = I[bankKey] && I[bankKey][ch];
    if (!Array.isArray(list)) return null;
    // Safety: only use images when the image list aligns 1:1 with this chapter's question list
    const coll = q.isShatha ? SHATHA_CHAPTERS : (q.isConcise ? CONCISE_CHAPTERS : CHAPTERS);
    const chObj = coll.find(c => c.chapter === q.chapter);
    if (!chObj || chObj.questions.length !== list.length) return null;
    return list[q.qnum - 1] || null;
  }

  function isImgNightComfort() {
    return localStorage.getItem("chem101_img_night_comfort") !== "0";
  }

  function escapeHtmlAttr(s) {
    return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // Delegated handlers: night-comfort toggle + click-to-zoom lightbox (bound once)
  document.addEventListener("click", (e) => {
    const comfortBtn = e.target.closest && e.target.closest(".q-img-comfort-btn");
    if (comfortBtn) {
      const next = !isImgNightComfort();
      localStorage.setItem("chem101_img_night_comfort", next ? "1" : "0");
      document.querySelectorAll(".q-img-card").forEach(c => c.classList.toggle("night-comfort", next));
      return;
    }
    const img = e.target.closest && e.target.closest(".q-img");
    if (img && !ui.wbOpen) {
      const card = img.closest(".q-img-card");
      const lb = document.createElement("div");
      lb.className = "q-img-lightbox" + (card && card.classList.contains("night-comfort") ? " night-comfort" : "");
      lb.innerHTML = `<button type="button" class="q-img-lb-close" aria-label="إغلاق">✕</button><img src="${img.getAttribute("src")}" alt="">`;
      lb.addEventListener("click", (ev) => {
        if (ev.target.tagName === "IMG") { ev.target.classList.toggle("zoomed"); return; }
        lb.remove();
      });
      document.body.appendChild(lb);
      return;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.querySelectorAll(".q-img-lightbox").forEach(n => n.remove());
  });

  function renderQuestionStageHtml(q, optsHtml, applyGloss) {
    const hasSaved = WB ? WB.hasDrawing(q.id) : false;
    const showPeek = !ui.wbOpen && hasSaved && !ui.wbHideSavedPeek;
    const showCanvasOverlay = ui.wbOpen || showPeek;
    const imgSrc = getQuestionImageSrc(q);
    const textHtml = `<div class="q-text${imgSrc ? " q-text-fallback" : ""}">${formatChemHtml(q.question, applyGloss)}</div>`;
    const imgHtml = imgSrc ? `
            <div class="q-img-card ${isImgNightComfort() ? "night-comfort" : ""}">
              <div class="q-img-toolbar">
                <button type="button" class="q-img-comfort-btn" title="راحة العين الليلية">🌙 راحة العين</button>
                <span class="q-img-hint">اضغط على الصورة للتكبير 🔍</span>
              </div>
              <img class="q-img" src="${imgSrc}" alt="${escapeHtmlAttr(String(q.question || "").slice(0, 160))}" loading="lazy" decoding="async"
                onerror="var c=this.closest('.q-img-card');if(c){c.style.display='none';var f=c.parentNode.querySelector('.q-text-fallback');if(f)f.classList.remove('q-text-fallback');var o=c.parentNode.querySelector('.options-list');if(o)o.classList.remove('img-mode');}">
            </div>` : "";

    return `
      ${ui.wbOpen && WB ? WB.renderToolbarHtml(q.id) : ""}
      <div class="wb-viewport ${ui.wbOpen ? "wb-open" : ""}" id="wbViewport">
        <div class="wb-stage ${ui.wbOpen ? "wb-open" : ""}" id="wbStage" data-wb-qid="${q.id}">
          <div class="wb-underlay">
            ${imgHtml}
            ${textHtml}
            <div class="options-list${imgSrc ? " img-mode" : ""}">${optsHtml}</div>
            <div class="wb-extra-space"></div>
          </div>
          ${showCanvasOverlay ? `
            <div class="wb-overlay ${ui.wbOpen ? "interactive" : "peek"}" id="wbOverlay">
              <canvas class="wb-canvas" id="wbCanvas"></canvas>
            </div>
          ` : ""}
        </div>
      </div>
    `;
  }

  // ========================================================
  // Render Dashboard
  // ========================================================
  function renderDashboard() {
    const activeTab = ["main", "concise", "shatha"].includes(state.activeBankTab) ? state.activeBankTab : "main";
    const isConciseTab = activeTab === "concise";
    const isShathaTab = activeTab === "shatha";
    let mainAnswered = 0, mainCorrect = 0;
    let conciseAnswered = 0, conciseCorrect = 0;
    let shathaAnswered = 0, shathaCorrect = 0;

    Object.keys(state.answered).forEach(qid => {
      const q = QUESTION_MAP[qid];
      if (!q) return;
      const ans = state.answered[qid];
      if (q.isShatha) {
        shathaAnswered++;
        if (ans && ans.correct) shathaCorrect++;
      } else if (q.isConcise) {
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
    const shathaMistakesCount = mistakesKeys.filter(id => QUESTION_MAP[id].isShatha).length;

    const bookmarksKeys = Object.keys(state.bookmarks).filter(id => !!QUESTION_MAP[id]);
    const bookmarksCount = bookmarksKeys.length;
    const conciseBookmarksCount = bookmarksKeys.filter(id => QUESTION_MAP[id].isConcise).length;
    const shathaBookmarksCount = bookmarksKeys.filter(id => QUESTION_MAP[id].isShatha).length;

    const bestMock = state.mockHistory.length
      ? Math.max(...state.mockHistory.map(m => m.score)) + "/40"
      : "—";

    const admFeat = ADMIN ? ADMIN.getSettings().features : {};

    // Super Command Grid: #63+#64 Final Countdown (17 Dec 2026 1:00 PM Riyadh) + Discipline/Rank Card
    let commandGridHtml = "";
    if (FOCUS && admFeat.finalCountdown !== false) {
      const fc = FOCUS.getFinalCountdownAndPlan(TOTAL_MAIN_QUESTIONS - mainAnswered, TOTAL_CONCISE_QUESTIONS - conciseAnswered);
      const g = state.gamification || {};
      const todayKey = FOCUS.getTodayKeyRiyadh();
      const todaySolved = (g.dailyCounts && g.dailyCounts[todayKey]) || 0;
      const goal = g.dailyGoal || 25;
      const goalFrac = Math.min(1, todaySolved / goal);
      const dashOffset = (157 * (1 - goalFrac)).toFixed(1);
      const rankInfo = FOCUS.getRankInfo(g.xp || 0);
      const quest = MODES ? MODES.getDailyQuestInfo(state) : null;

      commandGridHtml = `
        <section class="super-command-grid">
          <div class="final-countdown-card">
            <div class="fc-top">
              <div>
                <div style="font-weight:700;font-size:15.5px;">⏳ العدّ التنازلي لاختبار الفاينل الرسمي — <span class="chem-ltr">CHEM 101</span></div>
                <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">الخميس 8 رجب 1448 هـ • 17 ديسمبر 2026 الساعة 1:00 ظهراً بتوقيت الرياض</div>
              </div>
              <span class="fc-date-tag">توقيت الرياض 🇸🇦</span>
            </div>

            <div class="fc-clock-boxes">
              <div class="fc-box"><div class="fc-num" id="fcDays">${fc.days}</div><div class="fc-lbl">يوم</div></div>
              <div class="fc-box"><div class="fc-num" id="fcHours">${String(fc.hours).padStart(2, "0")}</div><div class="fc-lbl">ساعة</div></div>
              <div class="fc-box"><div class="fc-num" id="fcMins">${String(fc.mins).padStart(2, "0")}</div><div class="fc-lbl">دقيقة</div></div>
              <div class="fc-box"><div class="fc-num" id="fcSecs">${String(fc.secs).padStart(2, "0")}</div><div class="fc-lbl">ثانية</div></div>
            </div>

            <div class="fc-plan-bar">
              <span>📅 <strong>خطة الختم التلقائية (${fc.studyDaysLeft} يوم متبقي):</strong></span>
              <span>المختصر ⚡: <strong class="mono" style="color:var(--amber);">${fc.concisePerDay} سؤال/يوم</strong> &nbsp;|&nbsp; شذى 🌸: <strong class="mono" style="color:var(--purple);">${Math.max(1, Math.ceil(Math.max(0, TOTAL_SHATHA_QUESTIONS - shathaAnswered) / Math.max(1, fc.studyDaysLeft)))} سؤال/يوم</strong> &nbsp;|&nbsp; الشامل: <strong class="mono" style="color:var(--accent);">${fc.mainPerDay} سؤال/يوم</strong></span>
            </div>
          </div>

          <div class="discipline-card">
            <div class="goal-ring-row">
              <svg viewBox="0 0 60 60" class="goal-ring-svg">
                <circle cx="30" cy="30" r="25" fill="none" stroke="var(--border)" stroke-width="5" />
                <circle cx="30" cy="30" r="25" fill="none" stroke="var(--green)" stroke-width="5"
                  stroke-dasharray="157" stroke-dashoffset="${dashOffset}" stroke-linecap="round"
                  transform="rotate(-90 30 30)" />
                <text x="30" y="34" text-anchor="middle" fill="var(--text)" font-size="11.5" font-weight="700" class="mono">${todaySolved}/${goal}</text>
              </svg>
              <div style="flex:1;">
                <div style="font-size:12px;color:var(--purple);font-weight:700;">${escapeHtml(rankInfo.current.title)}</div>
                <div style="font-weight:700;font-size:14.5px;margin:2px 0;">هدفك اليومي: ${todaySolved} من ${goal} سؤالاً</div>
                <div style="font-size:12px;color:var(--text-muted);">أطول سلسلة صحيحة: <strong class="mono">${g.bestCombo || 0} 🔥</strong> • الأوسمة: <strong class="mono">${Object.keys(g.badges || {}).length} 🏅</strong></div>
              </div>
            </div>
            ${quest ? `
              <div style="padding:8px 11px;border-radius:9px;background:var(--bg);border:1px solid ${quest.done ? "var(--green-border)" : "var(--border)"};font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span>🎯 <strong>مهمة اليوم:</strong> ${escapeHtml(quest.title)}</span>
                <strong class="mono" style="color:${quest.done ? "var(--green)" : "var(--accent)"};">${quest.done ? "مكتملة ✓" : `${quest.progress}/${quest.target}`}</strong>
              </div>
            ` : ""}
          </div>
        </section>
      `;
    }

    // Quick Launch Strip with Liquid Glass Squircle Icons
    const IC = window.CHEM101_ICONS;
    const quickLaunchHtml = `
      <section class="quick-launch-strip">
        <button type="button" class="quick-mode-tile liquid-glass" data-open-view="analytics">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:2px;">
            ${IC ? IC.squircle("chart", "cyan", 19) : ""}
            <strong style="flex:1;"><span>تحليلاتي وورقة الإنقاذ</span><span>→</span></strong>
          </div>
          <span>توقع درجتك من 40 + خريطة الضعف + ملخص أخطائك PDF</span>
        </button>
      </section>
    `;

    // #48 Weakest 3 Concepts Alert on Dashboard (when user has recorded mistakes)
    const weakList = ANALYTICS ? ANALYTICS.getWeakestThreeConcepts(state, QUESTION_MAP) : [];
    const weakBannerHtml = weakList.length > 0 ? `
      <div style="margin-bottom:18px;padding:12px 15px;border-radius:13px;background:var(--red-bg);border:1px solid var(--red-border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div style="font-size:13px;">
          <strong style="color:var(--red);">🎯 رادار المفاهيم الأضعف لديك حالياً (#48):</strong>
          <span style="color:var(--text-soft);margin-right:6px;">${weakList.map(w => escapeHtml(w.bucket.label)).join("  •  ")}</span>
        </div>
        <button type="button" class="btn btn-sm" data-open-view="analytics">فتح التشخيص وورقة الإنقاذ PDF ←</button>
      </div>
    ` : "";

    const activeChapters = isShathaTab ? SHATHA_CHAPTERS : (isConciseTab ? CONCISE_CHAPTERS : CHAPTERS);
    let cardsHtml = "";

    activeChapters.forEach(ch => {
      const st = getChapterStats(ch);
      const pct = st.total ? Math.round((st.answeredCount / st.total) * 100) : 0;
      const resumeInfo = getChapterResumeTarget(ch);
      const bankType = ch.isShatha ? "shatha" : (ch.isConcise ? "concise" : "main");
      const cardAccentCls = ch.isShatha ? "shatha-card" : (ch.isConcise ? "concise-card" : "");
      const chBadgeLabel = ch.chapter === 8 ? "Chapter 8 (Ch 12)" : `Chapter ${ch.chapter}`;

      cardsHtml += `
        <button type="button" class="section-card ${cardAccentCls}"
          data-open-chapter="${ch.chapter}" data-bank-type="${bankType}">
          <div class="card-top">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              ${IC ? IC.chapterSquircle(ch.chapter) : ""}
              <span class="ch-num">${chBadgeLabel}</span>
              ${ch.isConcise ? `<span class="badge-concise">مختصر ⚡ (${st.total} سؤالاً)</span>` : ""}
              ${ch.isShatha ? `<span class="badge-shatha">بنوك شذى 🌸 (${st.total} سؤالاً)</span>` : ""}
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              ${resumeInfo ? `<span class="ch-num" style="background:var(--purple-bg);color:var(--purple);">سؤال #${resumeInfo.qnum} ↩</span>` : ""}
              ${st.mistakeCount > 0 ? `<span class="badge-err">أخطاء: ${st.mistakeCount}</span>` : `<span class="badge-ok">${pct}% منجز</span>`}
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

    cardsHtml += `
      <button type="button" class="section-card special-mistakes" data-open-view="mistakes">
        <div class="card-top">
          <div style="display:flex;gap:8px;align-items:center;">
            ${IC ? IC.squircle("alert", "rose", 20) : ""}
            <span class="ch-num" style="background:var(--red-bg);color:var(--red);">قسم 9</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            ${conciseMistakesCount > 0 ? `<span class="badge-concise">${conciseMistakesCount} مختصر ⚡</span>` : ""}
            ${shathaMistakesCount > 0 ? `<span class="badge-shatha">${shathaMistakesCount} شذى 🌸</span>` : ""}
            <span class="badge-err">${mistakesCount} سؤال</span>
          </div>
        </div>
        <div>
          <h3 class="card-title">أخطائي — نظام الإتقان الذكي + ورقة الإنقاذ</h3>
          <div class="card-en">${state.smartMistakeMode ? "الوضع الذكي مفعّل: يتطلب الحل الصحيح مرتين متتاليتين (2/2) لإتقان السؤال" : "الوضع العادي مفعّل: يُحذف السؤال بعد حله صحيحاً مرة واحدة"}</div>
        </div>
        <div class="card-meta">
          <span>اضغط لمراجعة وإتقان الأخطاء</span>
          <strong class="mono">${mistakesCount} متبقي</strong>
        </div>
      </button>`;

    cardsHtml += `
      <button type="button" class="section-card special-bookmarks" data-open-view="bookmarks">
        <div class="card-top">
          <div style="display:flex;gap:8px;align-items:center;">
            ${IC ? IC.squircle("star", "amber", 20) : ""}
            <span class="ch-num" style="background:var(--amber-bg);color:var(--amber);">قسم 10</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            ${conciseBookmarksCount > 0 ? `<span class="badge-concise">${conciseBookmarksCount} مختصر ⚡</span>` : ""}
            ${shathaBookmarksCount > 0 ? `<span class="badge-shatha">${shathaBookmarksCount} شذى 🌸</span>` : ""}
            <span class="badge-ok" style="background:var(--amber-bg);color:var(--amber);border-color:var(--amber-border);">${bookmarksCount} سؤال</span>
          </div>
        </div>
        <div>
          <h3 class="card-title">الأسئلة المعلّمة (Bookmarked)</h3>
          <div class="card-en">جميع الأسئلة التي علّمتها للمراجعة السريعة من البنوك الأساسية والمختصرة وبنوك شذى</div>
        </div>
        <div class="card-meta">
          <span>اضغط لفتح قائمة المراجعة</span>
          <strong class="mono">${bookmarksCount} محفوظ</strong>
        </div>
      </button>`;

    const hasUnfinishedMock = !!(state.activeMockSession && state.activeMockSession.qIds && state.activeMockSession.qIds.length === 40);
    cardsHtml += `
      <button type="button" class="section-card special-mock" id="btnStartMock">
        <div class="card-top">
          <div style="display:flex;gap:8px;align-items:center;">
            ${IC ? IC.squircle("target", "cyan", 20) : ""}
            <span class="ch-num">قسم 11 — محاكاة الفاينل (وضعان للاختبار)</span>
          </div>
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

    const heroSolvedTxt = isShathaTab
      ? `${shathaAnswered}/${TOTAL_SHATHA_QUESTIONS}`
      : (isConciseTab ? `${conciseAnswered}/${TOTAL_CONCISE_QUESTIONS}` : `${mainAnswered}/${TOTAL_MAIN_QUESTIONS}`);
    const heroCorrectTxt = isShathaTab ? shathaCorrect : (isConciseTab ? conciseCorrect : mainCorrect);
    const heroColor = isShathaTab ? "var(--purple)" : (isConciseTab ? "var(--amber)" : "var(--accent)");
    const heroSolvedLabel = isShathaTab ? "محلول (بنوك شذى 🌸)" : (isConciseTab ? "محلول (المختصر ⚡)" : "محلول (الأساسي)");
    const heroCorrectLabel = isShathaTab ? "صحيح (بنوك شذى 🌸)" : (isConciseTab ? "صحيح (المختصر ⚡)" : "إجابات صحيحة");

    return `
      <section class="hero-panel">
        <div>
          <h1 class="hero-title">بنك أسئلة الكيمياء العامة <span class="chem-ltr">(CHEM 101)</span></h1>
          <p class="hero-desc">
            ${isShathaTab
              ? `بنوك شذى 🌸 (${TOTAL_SHATHA_QUESTIONS} سؤالاً إضافياً شاملاً لجميع أفكار التست بانك المتبقية للشابترات 1–8 حيث Ch 8 = Ch 12 المحاليل) مع السبورة الذكية وهايزنبيرج 🤖.`
              : (isConciseTab
                ? `البنوك المختصرة ⚡ (${TOTAL_CONCISE_QUESTIONS} سؤالاً مكثفاً بأفكار غير مكررة) مع السبورة الذكية بإصبعين وأسلحة الفهم M1–M10 وهايزنبيرج 🤖.`
                : `البنوك الأساسية (${TOTAL_MAIN_QUESTIONS} سؤالاً) + البنوك المختصرة ⚡ (${TOTAL_CONCISE_QUESTIONS} سؤالاً) + بنوك شذى 🌸 (${TOTAL_SHATHA_QUESTIONS} سؤالاً) مع السبورة الذكية وهايزنبيرج 🤖.`)}
          </p>
        </div>
        <div class="stats-row">
          <div class="stat-pill">
            <div class="stat-num" style="color:${heroColor};">${heroSolvedTxt}</div>
            <div class="stat-label">${heroSolvedLabel}</div>
          </div>
          <div class="stat-pill">
            <div class="stat-num" style="color:var(--green);">${heroCorrectTxt}</div>
            <div class="stat-label">${heroCorrectLabel}</div>
          </div>
          <div class="stat-pill">
            <div class="stat-num" style="color:var(--red);">${mistakesCount}</div>
            <div class="stat-label">في أخطائي</div>
          </div>
        </div>
      </section>

      ${commandGridHtml}
      ${quickLaunchHtml}
      ${weakBannerHtml}

      <nav class="bank-switcher-wrap" aria-label="التبديل بين البنوك الأساسية والبنوك المختصرة وبنوك شذى">
        <div class="bank-switcher-tabs">
          <button type="button" id="tabBankMain"
            class="bank-switch-btn ${activeTab === "main" ? "active-main" : ""}"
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
              <div class="bank-switch-title">⚡ البنوك المختصرة (مراجعة سريعة)</div>
              <span class="bank-switch-sub">أسئلة مركّزة بأفكار غير مكررة مع شروحات الحل التفصيلية</span>
            </div>
            <span class="bank-count-pill">${conciseAnswered} / ${TOTAL_CONCISE_QUESTIONS}</span>
          </button>

          <button type="button" id="tabBankShatha"
            class="bank-switch-btn ${isShathaTab ? "active-shatha" : ""}"
            data-switch-bank="shatha">
            <div>
              <div class="bank-switch-title">🌸 بنوك شذى (التدريب الإضافي المتكامل)</div>
              <span class="bank-switch-sub">أسئلة التست بانك المتبقية للشابترات 1–8 (شابتر 8 = Ch 12 المحاليل)</span>
            </div>
            <span class="bank-count-pill">${shathaAnswered} / ${TOTAL_SHATHA_QUESTIONS}</span>
          </button>
        </div>
      </nav>

      <section class="dashboard-grid">${cardsHtml}</section>
    `;
  }

  // ========================================================
  // Render Quiz Runner (Chapters, Mistakes, Bookmarks, Challenge Modes)
  // ========================================================
  function renderQuizRunner() {
    const rawList = getFilteredList();
    let headerTitle = "";
    const chObj = getActiveChaptersCollection().find(c => c.chapter === ui.chapterNum);
    const isConciseChapter = ui.view === "chapter" && ui.chapterBank === "concise";
    const isShathaChapter = ui.view === "chapter" && ui.chapterBank === "shatha";

    if (ui.view === "mistakes") headerTitle = "🔴 أخطائي — نظام الإتقان وورقة الإنقاذ";
    else if (ui.view === "bookmarks") headerTitle = "⭐ الأسئلة المعلّمة (Bookmarked)";
    else if (ui.view === "custom_queue") headerTitle = ui.customQueueTitle || "⚔️ جولة التحدي";
    else headerTitle = chObj ? chObj.title_ar : "";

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
              أخطاء الشابتر <span class="filter-count">${st.mistakeCount}</span>
            </button>
            <button type="button" class="filter-tab ${ui.filter === "bookmarked" ? "active" : ""}" data-filter="bookmarked">
              المعلّمة ⭐ <span class="filter-count">${st.bookmarkedCount}</span>
            </button>
            <button type="button" class="filter-tab ${ui.filter === "stars3" ? "active" : ""}" data-filter="stars3">
              الأهم ★★★ <span class="filter-count">${st.stars3Count}</span>
            </button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${ui.skipGridOpen ? "btn-primary" : ""}" id="btnToggleSkipGrid">🔢 خريطة الأسئلة (#10)</button>
            ${resumeTarget ? `
              <button type="button" class="btn btn-sm btn-resume-smart" id="btnSmartResume"
                data-resume-idx="${resumeTarget.allIdx}"
                ${!showResumeBtn ? 'title="أنت الآن عند موضع التوقف المحفوظ"' : ""}>
                متابعة (سؤال #${resumeTarget.qnum}) ↩
              </button>
            ` : ""}
          </div>
        </div>`;
    }

    let sourceTabsHtml = "";
    if (ui.view === "mistakes" || ui.view === "bookmarks") {
      const bucket = ui.view === "mistakes" ? state.mistakes : state.bookmarks;
      const allBucketItems = Object.keys(bucket).map(id => QUESTION_MAP[id]).filter(Boolean);
      const mainCnt = allBucketItems.filter(x => !x.isConcise && !x.isShatha).length;
      const conCnt = allBucketItems.filter(x => !!x.isConcise).length;
      const shaCnt = allBucketItems.filter(x => !!x.isShatha).length;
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
            <button type="button" class="filter-tab ${ui.sourceFilter === "shatha" ? "active" : ""}" data-source-filter="shatha">
              بنوك شذى 🌸 <span class="filter-count">${shaCnt}</span>
            </button>
          </div>`;
      }
    }

    if (ui.view === "mistakes") {
      topSubBarHtml = `
        <div class="mastery-mode-bar">
          <div class="mastery-info">
            <strong>نظام إتقان الأخطاء:</strong>
            <span>${state.smartMistakeMode
              ? "الوضع الذكي مفعّل — لا يُحذف السؤال إلا بعد حله صحيحاً <strong>مرتين متتاليتين (2/2)</strong>."
              : "الوضع العادي مفعّل — يُحذف السؤال فور حله بشكل صحيح مرة واحدة."}</span>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-primary" id="btnMistakesRescuePdf">📄 ورقة الإنقاذ PDF (M5)</button>
            <div class="mastery-segmented" role="group">
              <button type="button" class="mastery-seg-btn ${state.smartMistakeMode ? "active" : ""}" data-mastery-mode="smart">الذكي (2/2) 🧠</button>
              <button type="button" class="mastery-seg-btn ${!state.smartMistakeMode ? "active" : ""}" data-mastery-mode="normal">العادي (1/1) ⚡</button>
            </div>
          </div>
        </div>
        ${sourceTabsHtml}`;
    } else if (ui.view === "bookmarks") {
      topSubBarHtml = sourceTabsHtml;
    }

    const list = rawList;
    if (list.length === 0 && !ui.pinnedQuestion) {
      return `
        <div class="quiz-header">
          <div class="quiz-title-group" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <h2>${escapeHtml(headerTitle)}</h2>
            ${isConciseChapter ? `<span class="badge-concise">⚡ البنك المختصر</span>` : ""}
            ${isShathaChapter ? `<span class="badge-shatha">🌸 بنوك شذى</span>` : ""}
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
      displayCounter = idxInNow >= 0 ? `سؤال ${idxInNow + 1} / ${list.length}` : `تم إتقان السؤال ✓ (متبقي ${list.length})`;
    }

    if (ui.lastOpenedQid !== q.id) {
      ui.lastOpenedQid = q.id;
      ui.questionOpenedAtMs = Date.now();
    }

    recordChapterPosition(q);

    // #10 Quick Skip & Review Grid inside chapters
    let skipGridHtml = "";
    if (ui.skipGridOpen && list.length > 0) {
      const pills = list.map((item, idx) => {
        const ans = state.answered[item.id];
        let cls = "exam-nav-pill";
        if (idx === ui.qIndex) cls += " current";
        if (ans) cls += ans.correct ? " ok" : " err";
        if (state.bookmarks[item.id]) cls += " flagged";
        return `<button type="button" class="${cls}" data-runner-jump="${idx}">${idx + 1}</button>`;
      }).join("");
      skipGridHtml = `
        <div class="exam-nav-panel" style="margin-bottom:14px;">
          <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">خريطة الانتقال السريع للأسئلة (${list.length}):</div>
          <div class="exam-nav-grid" style="max-height:150px;overflow-y:auto;">${pills}</div>
        </div>`;
    }

    const isBookmarked = !!state.bookmarks[q.id];
    const isMistake = !!state.mistakes[q.id];
    const curStreak = Number(state.mistakeStreak[q.id]) || 0;
    const hasSavedWb = WB ? WB.hasDrawing(q.id) : false;
    const stars = WEAPONS ? WEAPONS.getQuestionImportanceStars(q) : 2;

    let mistakeBadgeHtml = "";
    if (ui.lastMasteryStatus && (ui.lastMasteryStatus.status === "mastered_smart" || ui.lastMasteryStatus.status === "mastered_normal")) {
      mistakeBadgeHtml = `<span class="badge-streak mastered">إتقان كامل ✓</span>`;
    } else if (isMistake) {
      mistakeBadgeHtml = state.smartMistakeMode
        ? `<span class="badge-streak" title="تحتاج لحل السؤال صحيحاً مرتين متتاليتين لإزالته من أخطائي">إتقان: ${curStreak}/2</span>`
        : `<span class="badge-err">في أخطائي</span>`;
    }

    // Build options (respecting #8 Option Shuffle cleanly via permutation mapping)
    const perm = getOptionPermutation(q);
    let optsHtml = "";
    perm.forEach((realIdx, visualPos) => {
      const opt = q.options[realIdx];
      const ltr = String.fromCharCode(65 + visualPos);
      let cls = "option-btn";
      let statusIcon = "";
      if (ui.checked) {
        if (realIdx === q.answer) { cls += " correct"; statusIcon = "✓"; }
        else if (realIdx === ui.selectedOpt && realIdx !== q.answer) { cls += " wrong"; statusIcon = "✗"; }
      } else if (realIdx === ui.selectedOpt) {
        cls += " selected";
      }
      optsHtml += `
        <button type="button" class="${cls}" data-opt-idx="${realIdx}" ${ui.checked ? "disabled" : ""}>
          <span class="opt-letter">${ltr}</span>
          <span class="opt-text">${formatChemHtml(opt, ui.m1GlossEnabled)}</span>
          ${statusIcon ? `<span class="opt-status">${statusIcon}</span>` : ""}
        </button>`;
    });

    // M10: Exam Pace Guard bar
    const elapsedNow = Math.max(0, Math.floor((Date.now() - ui.questionOpenedAtMs) / 1000));
    const pacePct = Math.min(100, Math.round((elapsedNow / 180) * 100));
    const isSlowPace = elapsedNow >= 120 && !ui.checked;
    const paceGuardHtml = `
      <div class="pace-guard-wrap ${isSlowPace ? "slow" : ""}" id="paceGuardWrap">
        <span id="paceElapsedTxt">⏱ منبه سرعة الاختبار (M10): <strong class="mono">${formatDurationClock(elapsedNow)}</strong> ${isSlowPace ? "• تجاوزت دقيقتين! في الفاينل علّم السؤال وانتقل للتالي" : "(المعدل المثالي للفاينل ≤ 02:00)"}</span>
        <div class="pace-bar-track"><div class="pace-bar-fill" id="paceBarFill" style="width:${pacePct}%;"></div></div>
      </div>
    `;

    // M1–M6 + #8 + #11 + #97 Weapons Bar
    const weaponsBarHtml = `
      <div class="weapons-bar">
        <button type="button" class="weapon-chip ${ui.m1GlossEnabled ? "active" : ""}" id="btnWeaponM1" title="ترجمة المصطلحات العلمية الصعبة فقط فوق الكلمة (M1)">🔤 ترجمة المصطلحات</button>
        <button type="button" class="weapon-chip ${ui.m2Open ? "active" : ""}" id="btnWeaponM2" title="تفكيك السؤال إلى: المعطيات | المطلوب | القانون الرابط بدون حرق الحل (M2)">🧩 مفكّك المسائل</button>
        <button type="button" class="weapon-chip ${ui.m3TwinData ? "active" : ""}" id="btnWeaponM3" title="توليد مسألة مشابهة بأرقام جديدة عبر الذكاء الاصطناعي (M3)">🎲 مغيّر الأرقام AI</button>
        <button type="button" class="weapon-chip ${ui.m6DiffOpen ? "active" : ""}" id="btnWeaponM6" title="مقارنة السؤال بأقرب سؤال مشابه لتوضيح الكلمة الفارقة باللون الأحمر (M6)">⚖️ مقارنة الفخاخ</button>
        <button type="button" class="weapon-chip ${ui.shuffleOptions ? "active" : ""}" id="btnWeaponShuffle" title="خلط ترتيب الخيارات للتأكد من فهمك لا حفظ موقع الحرف (#8)">🔀 خلط الخيارات</button>
        <button type="button" class="weapon-chip ${ui.stepRevealMode ? "active" : ""}" id="btnWeaponStepMode" title="كشف شرح الحل خطوة بخطوة بدلاً من دفعة واحدة (#11)">👣 شرح متدرج</button>
        <button type="button" class="weapon-chip" id="btnWeaponAskAi" title="اسأل هايزنبيرج عن هذا السؤال">🤖 اسأل هايزنبيرج</button>
        <button type="button" class="weapon-chip" id="btnWeaponReport" title="الإبلاغ عن خطأ مطبعي أو علمي في السؤال (#97)">🚩 إبلاغ</button>
      </div>
    `;

    // M2 Deconstructor Box
    let m2Html = "";
    if (ui.m2Open && WEAPONS) {
      const dec = WEAPONS.deconstructQuestionM2(q);
      if (dec) {
        m2Html = `
          <div class="m2-deconstruct-box">
            <div class="m2-row"><span class="m2-tag">📊 المعطيات:</span><span class="chem-ltr mono">${escapeHtml(dec.givens)}</span></div>
            <div class="m2-row"><span class="m2-tag">🎯 المطلوب:</span><span>${escapeHtml(dec.required)}</span></div>
            <div class="m2-row"><span class="m2-tag">📐 القانون الرابط:</span><span>${escapeHtml(dec.law)}</span></div>
          </div>`;
      }
    }

    // M6 Trap Diff Box
    let m6Html = "";
    if (ui.m6DiffOpen && WEAPONS) {
      const sameChPool = (CHAPTERS.find(c => c.chapter === q.chapter) || { questions: [] }).questions;
      const diff = WEAPONS.findTrapTwinQuestion(q, sameChPool);
      m6Html = diff ? `
        <div class="m2-deconstruct-box" style="border-color:var(--red-border);">
          <div style="font-weight:700;font-size:13px;color:var(--red);">⚖️ كاشف الفخاخ المتشابهة (M6 — الكلمات الفارقة ملوّنة بالأحمر):</div>
          <div class="m6-diff-grid">
            <div class="m6-card">
              <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:4px;">سؤالك الحالي (${escapeHtml(q.id)}):</div>
              <div style="direction:ltr;text-align:left;font-size:13.5px;">${diff.htmlCurrent}</div>
            </div>
            <div class="m6-card">
              <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:4px;">السؤال المشابه في نفس الشابتر (${escapeHtml(diff.twin.id)}):</div>
              <div style="direction:ltr;text-align:left;font-size:13.5px;">${diff.htmlTwin}</div>
              <div style="margin-top:6px;font-size:12px;color:var(--green);" dir="ltr">Correct: ${escapeHtml(diff.twin.options[diff.twin.answer])}</div>
            </div>
          </div>
        </div>` : `<div class="hint-box">هذا السؤال فريد الصياغة في هذا الشابتر ولا يوجد له سؤال توأم خادع مطابق.</div>`;
    }

    // M3 Dynamic Number Changer Box
    let m3Html = "";
    if (ui.m3Loading) {
      m3Html = `<div class="m3-twin-box">⏳ يقوم <strong>هايزنبيرج 🤖</strong> الآن بتوليد مسألة جديدة بأرقام مختلفة وحساب خياراتها بدقة...</div>`;
    } else if (ui.m3TwinData) {
      if (ui.m3TwinData.error) {
        m3Html = `<div class="m3-twin-box" style="border-color:var(--amber-border);">${escapeHtml(ui.m3TwinData.error)}</div>`;
      } else {
        const tw = ui.m3TwinData;
        const twAnswered = tw.chosenOpt !== undefined;
        m3Html = `
          <div class="m3-twin-box">
            <div style="font-weight:700;color:var(--purple);margin-bottom:6px;">🎲 مسألة مولّدة بأرقام جديدة لاختبار الفهم الحقيقي (M3):</div>
            <div class="q-text" style="font-size:15.5px;margin-bottom:10px;">${formatChemHtml(tw.question, false)}</div>
            <div class="options-list">
              ${(tw.options || []).map((o, idx) => {
                let c = "option-btn";
                if (twAnswered) {
                  if (idx === Number(tw.answer)) c += " correct";
                  else if (idx === tw.chosenOpt) c += " wrong";
                }
                return `<button type="button" class="${c}" data-m3-opt="${idx}" ${twAnswered ? "disabled" : ""}><span class="opt-letter">${String.fromCharCode(65 + idx)}</span><span class="opt-text">${formatChemHtml(o, false)}</span></button>`;
              }).join("")}
            </div>
            ${twAnswered ? `<div style="margin-top:10px;padding:10px;border-radius:8px;background:var(--bg-card);font-size:13.5px;"><strong>الشرح:</strong> ${escapeHtml(tw.explanation_ar || "")}</div>` : ""}
          </div>`;
      }
    }

    const hintBoxHtml = (!ui.checked && ui.hintOpen && TOOLS) ? `
      <div class="hint-box" id="smartHintBox">
        <div class="hint-box-title">💡 مفتاح الحل والفكرة الأساسية (بدون حرق الإجابة):</div>
        <div>${escapeHtml(TOOLS.getSmartHint(q))}</div>
      </div>
    ` : "";

    let feedbackHtml = "";
    if (ui.checked) {
      const ok = ui.selectedOpt === q.answer;
      const visualCorrPos = perm.indexOf(q.answer);
      const correctLtr = String.fromCharCode(65 + (visualCorrPos >= 0 ? visualCorrPos : q.answer));
      let masteryNote = "";
      if (ui.lastMasteryStatus) {
        if (ui.lastMasteryStatus.status === "progress") masteryNote = ` • تقدّم الإتقان الذكي: 1/2`;
        else if (ui.lastMasteryStatus.status === "mastered_smart") masteryNote = ` • ✓ إتقان كامل (2/2) — أُزيل من أخطائي!`;
        else if (ui.lastMasteryStatus.status === "mastered_normal") masteryNote = ` • ✓ أُزيل من أخطائي!`;
      }

      // #11 Progressive Step-by-Step explanation support
      const steps = WEAPONS ? WEAPONS.splitExplanationSteps(q.explanation_ar) : [q.explanation_ar];
      const useSteps = ui.stepRevealMode && steps.length > 1;
      const visibleSteps = useSteps ? steps.slice(0, ui.stepRevealCount) : steps;
      const expInnerHtml = useSteps
        ? visibleSteps.map((st, idx) => `<div style="margin-bottom:6px;"><strong>خطوة ${idx + 1}:</strong> ${escapeHtml(st)}</div>`).join("") +
          (ui.stepRevealCount < steps.length
            ? `<button type="button" class="btn btn-sm" id="btnRevealNextStep" style="margin-top:6px;">إظهار الخطوة التالية (${ui.stepRevealCount}/${steps.length}) ↓</button>`
            : "")
        : `<div>${escapeHtml(q.explanation_ar)}</div>`;

      // M4 Root-Cause Mistake Diagnosis (when wrong)
      let m4Html = "";
      if (!ok && WEAPONS) {
        const curReason = state.mistakeReasons[q.id] || "";
        m4Html = `
          <div class="m4-diagnosis-bar">
            <span style="font-size:12px;font-weight:700;color:var(--text-soft);">شخّص سبب خطئك بضغطة (M4):</span>
            ${WEAPONS.MISTAKE_REASONS.map(r => `
              <button type="button" class="m4-reason-btn ${curReason === r.id ? "selected" : ""}" data-m4-reason="${r.id}">${r.label}</button>
            `).join("")}
            <button type="button" class="m4-reason-btn" id="btnPracticeSimilarBankQ" title="افتح سؤالاً مشابهاً من البنك للتعويض الفوري (#15)">🔁 سؤال مشابه للتدريب</button>
          </div>`;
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
            ${expInnerHtml}
            ${m4Html}
          </div>
        </div>`;
    }

    // M7: Pinned AI Explanation Card (Rendered with Rich Markdown + KaTeX!)
    const pinnedTxt = state.pinnedAiExplanations && state.pinnedAiExplanations[q.id];
    const m7BodyHtml = pinnedTxt
      ? (AI && typeof AI.renderRichAiHtml === "function" ? AI.renderRichAiHtml(pinnedTxt) : escapeHtml(pinnedTxt))
      : "";
    const m7Html = pinnedTxt ? `
      <div class="m7-pinned-box liquid-glass">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="color:var(--purple);font-size:13px;">📌 شرح هايزنبيرج المثبّت لهذا السؤال (M7):</strong>
          <button type="button" class="btn btn-sm" id="btnUnpinM7" style="padding:2px 8px;font-size:11px;border-radius:9999px;">إلغاء التثبيت ✕</button>
        </div>
        <div class="hz-markdown">${m7BodyHtml}</div>
      </div>` : "";

    const pinnedIdxInList = ui.pinnedQuestion ? list.findIndex(item => item.id === ui.pinnedQuestion.id) : -1;
    const canAdvance = ui.pinnedQuestion
      ? (pinnedIdxInList >= 0 ? pinnedIdxInList + 1 < list.length : list.length > 0)
      : (ui.qIndex + 1 < list.length);

    // Header badge for Heisenberg AI Interactive Quiz
    let challengeBadgeHtml = "";
    if (ui.view === "custom_queue" && ui.customQueueMode === "ai_quiz") {
      challengeBadgeHtml = `<span class="badge-ok mono">🎯 النتيجة الحالية: ${ui.customQueueScore} / ${list.length}</span>`;
    }

    return `
      <div class="quiz-header">
        <div class="quiz-title-group" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <h2>${escapeHtml(headerTitle)}</h2>
          ${isConciseChapter ? `<span class="badge-concise">⚡ البنك المختصر</span>` : ""}
          ${isShathaChapter ? `<span class="badge-shatha">🌸 بنوك شذى</span>` : ""}
          ${challengeBadgeHtml}
        </div>
        <div class="quiz-controls">
          <button type="button" class="btn btn-sm" id="btnBackDash">→ العودة للرئيسية</button>
        </div>
      </div>
      ${topSubBarHtml}
      ${skipGridHtml}
      <div class="question-card">
        ${paceGuardHtml}
        <div class="q-meta-bar">
          <div class="q-counter">
            <span>${displayCounter}</span>
            <span style="opacity:0.4;">|</span>
            <span>${q.chapter === 8 ? "Ch 8 (Ch 12)" : `Ch ${q.chapter}`} • #${q.qnum}</span>
            <span class="imp-stars" title="أهمية السؤال في الاختبارات">${"★".repeat(stars)}</span>
            ${q.isConcise ? `<span class="badge-concise">⚡ مختصر</span>` : ""}
            ${q.isShatha ? `<span class="badge-shatha">🌸 شذى</span>` : ""}
            ${mistakeBadgeHtml}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${renderWhiteboardButtonHtml(q.id)}
            ${(!ui.wbOpen && hasSavedWb) ? `
              <button type="button" class="btn btn-sm" id="btnToggleWbPeek">
                ${ui.wbHideSavedPeek ? "👁 إظهار الرسمة" : "🙈 إخفاء الرسمة"}
              </button>
            ` : ""}
            <button type="button" class="btn btn-sm ${isBookmarked ? "btn-amber" : ""}" id="btnToggleBookmark">
              ${isBookmarked ? "تم التعليم ⭐" : "علّم السؤال ⭐"}
            </button>
          </div>
        </div>

        ${weaponsBarHtml}
        ${m2Html}
        ${m6Html}

        ${renderQuestionStageHtml(q, optsHtml, ui.m1GlossEnabled)}

        <div class="action-bar">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${!ui.checked
              ? `
                <button type="button" class="btn btn-primary" id="btnCheckAnswer" ${ui.selectedOpt === null ? "disabled" : ""}>تحقق ←</button>
                <button type="button" class="btn btn-hint ${ui.hintOpen ? "active" : ""}" id="btnToggleHint">تلميح 💡</button>
              `
              : `
                <button type="button" class="btn btn-primary" id="btnNextQ">${canAdvance ? "السؤال التالي ←" : (ui.view === "custom_queue" && ui.customQueueMode === "ai_quiz" ? "إنهاء وإرسال النتيجة لهايزنبيرج 🤖 ←" : "إنهاء والعودة للرئيسية")}</button>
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
        ${m3Html}
        ${m7Html}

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
  // Render Mock Final Exam & Results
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

    let navPillsHtml = "";
    ui.mockQuestions.forEach((mq, idx) => {
      let cls = "exam-nav-pill";
      if (idx === ui.mockIdx) cls += " current";
      if (isPractice && ui.mockChecked[idx]) cls += ui.mockAnswers[idx] === mq.answer ? " ok" : " err";
      else if (ui.mockAnswers[idx] !== undefined) cls += " solved";
      if (ui.mockFlagged[idx] || state.bookmarks[mq.id]) cls += " flagged";
      navPillsHtml += `<button type="button" class="${cls}" data-mock-jump="${idx}" title="سؤال ${idx + 1} (Ch ${mq.chapter})">${idx + 1}</button>`;
    });

    let optsHtml = "";
    q.options.forEach((opt, idx) => {
      const ltr = (q.optionLetters && q.optionLetters[idx]) || String.fromCharCode(65 + idx);
      let cls = "option-btn";
      let statusIcon = "";
      if (isQChecked) {
        if (idx === q.answer) { cls += " correct"; statusIcon = "✓"; }
        else if (idx === chosen && idx !== q.answer) { cls += " wrong"; statusIcon = "✗"; }
      } else if (chosen === idx) cls += " selected";
      optsHtml += `
        <button type="button" class="${cls}" data-mock-opt="${idx}" ${isQChecked ? "disabled" : ""}>
          <span class="opt-letter">${ltr}</span>
          <span class="opt-text">${formatChemHtml(opt, false)}</span>
          ${statusIcon ? `<span class="opt-status">${statusIcon}</span>` : ""}
        </button>`;
    });

    const hintHtml = (isPractice && !isQChecked && ui.hintOpen && TOOLS) ? `
      <div class="hint-box">
        <div class="hint-box-title">💡 مفتاح الحل (وضع التدريب):</div>
        <div>${escapeHtml(TOOLS.getSmartHint(q))}</div>
      </div>` : "";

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
        </div>`;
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
          <button type="button" class="btn btn-sm" id="btnExitMockSave">خروج وحفظ</button>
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
            <span>${q.chapter === 8 ? "Chapter 8 (Ch 12)" : `Chapter ${q.chapter}`}</span>
            ${q.isConcise ? `<span class="badge-concise">⚡ مختصر</span>` : ""}
            ${q.isShatha ? `<span class="badge-shatha">🌸 شذى</span>` : ""}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${renderWhiteboardButtonHtml(q.id)}
            ${(!ui.wbOpen && hasSavedWb) ? `
              <button type="button" class="btn btn-sm" id="btnToggleWbPeek">${ui.wbHideSavedPeek ? "👁 إظهار الرسمة" : "🙈 إخفاء الرسمة"}</button>
            ` : ""}
            <button type="button" class="btn btn-sm ${isFlagged ? "btn-amber" : ""}" id="btnToggleMockFlag">
              ${isFlagged ? "معلّم للرجوع 🚩" : "علّم للرجوع 🚩"}
            </button>
            <button type="button" class="btn btn-sm ${isBookmarked ? "btn-amber" : ""}" id="btnToggleBookmark">
              ${isBookmarked ? "⭐ محفوظ" : "⭐"}
            </button>
          </div>
        </div>

        ${renderQuestionStageHtml(q, optsHtml, false)}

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

  function renderChapterRadarSvg(perChapter) {
    const cx = 180, cy = 165, maxR = 108;
    const rings = [0.25, 0.5, 0.75, 1.0];
    const numAxes = 8;
    const polarToXY = (angleIdx, radiusFrac) => {
      const angle = -Math.PI / 2 + (angleIdx * 2 * Math.PI) / numAxes;
      return [cx + maxR * radiusFrac * Math.cos(angle), cy + maxR * radiusFrac * Math.sin(angle)];
    };

    let gridPolygons = "";
    rings.forEach(r => {
      const pts = [];
      for (let i = 0; i < numAxes; i++) {
        const [x, y] = polarToXY(i, r);
        pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
      gridPolygons += `<polygon points="${pts.join(" ")}" fill="none" stroke="var(--border-strong)" stroke-width="${r === 1 ? 1.4 : 0.9}" stroke-dasharray="${r < 1 ? "3,3" : "none"}" opacity="0.65" />`;
    });

    let axesLines = "", labelsSvg = "", dotsSvg = "";
    const dataPts = [];
    for (let i = 0; i < numAxes; i++) {
      const chNum = i + 1;
      const b = perChapter[chNum] || { correct: 0, total: 1 };
      const pct = b.total > 0 ? b.correct / b.total : 0;
      const [axX, axY] = polarToXY(i, 1);
      axesLines += `<line x1="${cx}" y1="${cy}" x2="${axX.toFixed(1)}" y2="${axY.toFixed(1)}" stroke="var(--border)" stroke-width="1" />`;
      const [dx, dy] = polarToXY(i, Math.max(0.06, pct));
      dataPts.push(`${dx.toFixed(1)},${dy.toFixed(1)}`);
      const dotColor = pct >= 0.75 ? "var(--green)" : pct >= 0.5 ? "var(--amber)" : "var(--red)";
      dotsSvg += `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="4.8" fill="${dotColor}" stroke="var(--bg-card)" stroke-width="1.8" />`;
      const [lx, ly] = polarToXY(i, 1.27);
      labelsSvg += `
        <text x="${lx.toFixed(1)}" y="${(ly - 5).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="11.5" font-weight="700">Ch ${chNum}</text>
        <text x="${lx.toFixed(1)}" y="${(ly + 9).toFixed(1)}" text-anchor="middle" fill="${dotColor}" font-size="10.5" font-weight="700" class="mono">${Math.round(pct * 100)}%</text>`;
    }

    return `<svg viewBox="0 0 360 330" class="radar-svg-wrap">${gridPolygons}${axesLines}<polygon points="${dataPts.join(" ")}" fill="var(--accent-bg)" stroke="var(--accent)" stroke-width="2.4" />${dotsSvg}${labelsSvg}</svg>`;
  }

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
          <div class="ch-bar-track"><div class="ch-bar-fill" style="width:${chPct}%;background:${barColor};"></div></div>
          <span class="mono" style="text-align:left;font-weight:700;color:${barColor};">${b.correct}/${b.total} (${chPct}%)</span>
        </div>`;
    }

    const weakLinksHtml = weakChapters.length > 0
      ? `<div style="margin-top:14px;padding:11px 13px;border-radius:10px;background:var(--red-bg);border:1px solid var(--red-border);font-size:13.5px;">
          <strong style="color:var(--red);">🎯 توصية المراجعة الذكية:</strong>
          <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
            ${weakChapters.map(c => `<button type="button" class="btn btn-sm" data-open-chapter="${c}" data-bank-type="${res.source || "main"}">مراجعة الشابتر ${c} ←</button>`).join("")}
          </div>
        </div>`
      : `<div style="margin-top:14px;padding:11px 13px;border-radius:10px;background:var(--green-bg);border:1px solid var(--green-border);font-size:13.5px;color:var(--green);font-weight:600;">🏆 أداء استثنائي متوازن في جميع الشابترات الثمانية!</div>`;

    let reviewHtml = "";
    res.details.forEach((d, idx) => {
      const chosenLtr = d.chosen !== null ? ((d.q.optionLetters && d.q.optionLetters[d.chosen]) || String.fromCharCode(65 + d.chosen)) : "";
      const corrLtr = (d.q.optionLetters && d.q.optionLetters[d.q.answer]) || String.fromCharCode(65 + d.q.answer);
      const chosenTxt = d.chosen !== null ? `${chosenLtr}) ${d.q.options[d.chosen]}` : "لم تُجب";
      const corrTxt = `${corrLtr}) ${d.q.options[d.q.answer]}`;
      reviewHtml += `
        <div class="review-item ${d.isCorrect ? "ok" : "err"}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <strong class="mono">سؤال ${idx + 1} (Ch ${d.q.chapter} • #${d.q.qnum})</strong>
            <span class="${d.isCorrect ? "badge-ok" : "badge-err"}">${d.isCorrect ? "✓ صحيح" : "✗ خطأ (أُضيف لأخطائي)"}</span>
          </div>
          <div class="q-text" style="font-size:16px;margin-bottom:8px;">${formatChemHtml(d.q.question, false)}</div>
          <div style="font-size:14px;margin-bottom:8px;direction:ltr;text-align:left;font-family:var(--font-en);">
            <div><strong>Your answer:</strong> ${formatChemHtml(chosenTxt, false)}</div>
            <div style="color:var(--green);"><strong>Correct answer:</strong> ${formatChemHtml(corrTxt, false)}</div>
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
              <span class="mode-pill ${res.mode === "practice" ? "mode-pill-practice" : "mode-pill-real"}">${res.mode === "practice" ? "وضع التدريب" : "وضع الاختبار الحقيقي"}</span>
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
  // Main Render Router & Event Wiring
  // ========================================================
  function render() {
    if (WB) WB.unmountActive();
    updateTopbar();

    const main = document.getElementById("appMain");
    if (ui.view === "reels" || ui.view === "lab") {
      ui.view = "dashboard";
    }
    if (ui.view === "dashboard") {
      main.innerHTML = renderDashboard();
    } else if (ui.view === "analytics" && ANALYTICS) {
      main.innerHTML = ANALYTICS.renderAnalyticsViewHtml(state, CHAPTERS, CONCISE_CHAPTERS, QUESTION_MAP, SHATHA_CHAPTERS);
    } else if (ui.view === "mock") {
      main.innerHTML = renderMockExam();
    } else if (ui.view === "mock_result") {
      main.innerHTML = renderMockResult();
    } else {
      main.innerHTML = renderQuizRunner();
    }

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
      onClose: () => { ui.wbOpen = false; render(); },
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
    const m = cur.match(new RegExp(`${esc}(\\d*)$`));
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
      if (inp && inp !== excludeInputEl) inp.value = ui.mmFormula;
      const container = document.querySelector(`[data-mm-widget="${sfx}"]`);
      if (container) {
        const tmp = document.createElement("div");
        tmp.innerHTML = TOOLS.renderMolarMassWidgetHtml(ui.mmFormula, sfx);
        const freshOut = tmp.querySelector(`[data-mm-output="${sfx}"]`);
        const curOut = container.querySelector(`[data-mm-output="${sfx}"]`);
        if (freshOut && curOut) curOut.innerHTML = freshOut.innerHTML;
      }
    });
  }

  function openSingleQuestionWithWhiteboard(q, openWb) {
    ui.chapterBank = q.isShatha ? "shatha" : (q.isConcise ? "concise" : "main");
    ui.chapterNum = q.chapter;
    ui.filter = "all";
    const col = getActiveChaptersCollection().find(c => c.chapter === q.chapter);
    const idx = col ? col.questions.findIndex(item => item.id === q.id) : 0;
    ui.qIndex = Math.max(0, idx);
    ui.view = "chapter";
    resetQuestionTransientState();
    ui.wbOpen = !!openWb;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bindViewEvents() {
    // Analytics view buttons
    const btnRescue = document.getElementById("btnExportRescueM5");
    if (btnRescue && WEAPONS) btnRescue.onclick = () => WEAPONS.openPersonalRescueSheet(state, QUESTION_MAP);
    const btnMistakesRescue = document.getElementById("btnMistakesRescuePdf");
    if (btnMistakesRescue && WEAPONS) btnMistakesRescue.onclick = () => WEAPONS.openPersonalRescueSheet(state, QUESTION_MAP);
    const btnPrintAn = document.getElementById("btnPrintAnalytics");
    if (btnPrintAn) btnPrintAn.onclick = () => window.print();

    // Dashboard Bank Switcher
    document.querySelectorAll("[data-switch-bank]").forEach(btn => {
      btn.addEventListener("click", () => {
        const b = btn.getAttribute("data-switch-bank");
        state.activeBankTab = b === "shatha" ? "shatha" : (b === "concise" ? "concise" : "main");
        if (FOCUS) FOCUS.playClick();
        persistState();
        render();
      });
    });

    // Chapter cards
    document.querySelectorAll("[data-open-chapter]").forEach(btn => {
      btn.addEventListener("click", () => {
        stopMockTimer();
        const bankAttr = btn.getAttribute("data-bank-type");
        ui.chapterBank = bankAttr === "shatha" ? "shatha" : (bankAttr === "concise" ? "concise" : (bankAttr === "main" ? "main" : state.activeBankTab));
        state.activeBankTab = ui.chapterBank;
        ui.chapterNum = Number(btn.getAttribute("data-open-chapter"));
        ui.view = "chapter";
        ui.filter = "all";
        ui.qIndex = 0;
        ui.wbOpen = false;
        ui.skipGridOpen = false;
        ui.activeTool = null;
        state.lastActiveView = "chapter";
        persistState();
        resetQuestionTransientState();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    // Generic view openers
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
          ui.blitzEndTimeMs = 0;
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

    // Chapter filters & skip grid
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

    const btnSkipGrid = document.getElementById("btnToggleSkipGrid");
    if (btnSkipGrid) {
      btnSkipGrid.onclick = () => { ui.skipGridOpen = !ui.skipGridOpen; render(); };
    }
    document.querySelectorAll("[data-runner-jump]").forEach(pill => {
      pill.onclick = () => {
        ui.qIndex = Number(pill.getAttribute("data-runner-jump")) || 0;
        resetQuestionTransientState();
        render();
      };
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

    document.querySelectorAll("[data-mastery-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.smartMistakeMode = btn.getAttribute("data-mastery-mode") === "smart";
        persistState();
        showToast(state.smartMistakeMode ? "تم تفعيل الوضع الذكي (2/2) 🧠" : "تم تفعيل الوضع العادي (1/1) ⚡");
        render();
      });
    });

    // Whiteboard & Hint
    const btnWb = document.getElementById("btnToggleWhiteboard");
    if (btnWb) {
      btnWb.addEventListener("click", () => {
        ui.wbOpen = !ui.wbOpen;
        if (ui.wbOpen) ui.wbHideSavedPeek = false;
        render();
      });
    }
    const btnWbPeek = document.getElementById("btnToggleWbPeek");
    if (btnWbPeek) btnWbPeek.addEventListener("click", () => { ui.wbHideSavedPeek = !ui.wbHideSavedPeek; render(); });
    const btnHint = document.getElementById("btnToggleHint");
    if (btnHint) btnHint.addEventListener("click", () => { ui.hintOpen = !ui.hintOpen; render(); });

    // M1–M10 Weapons Bar Actions
    const curList = getFilteredList();
    const curQ = ui.pinnedQuestion || curList[ui.qIndex];

    const btnM1 = document.getElementById("btnWeaponM1");
    if (btnM1) btnM1.onclick = () => { ui.m1GlossEnabled = !ui.m1GlossEnabled; render(); };

    const btnM2 = document.getElementById("btnWeaponM2");
    if (btnM2) btnM2.onclick = () => { ui.m2Open = !ui.m2Open; render(); };

    const btnM6 = document.getElementById("btnWeaponM6");
    if (btnM6) btnM6.onclick = () => { ui.m6DiffOpen = !ui.m6DiffOpen; render(); };

    const btnShuf = document.getElementById("btnWeaponShuffle");
    if (btnShuf) {
      btnShuf.onclick = () => {
        ui.shuffleOptions = !ui.shuffleOptions;
        ui.optionPermMap = {};
        showToast(ui.shuffleOptions ? "🔀 تم تفعيل خلط ترتيب الخيارات" : "تمت إعادة ترتيب الخيارات الأصلي");
        render();
      };
    }

    const btnStepMode = document.getElementById("btnWeaponStepMode");
    if (btnStepMode) {
      btnStepMode.onclick = () => {
        ui.stepRevealMode = !ui.stepRevealMode;
        ui.stepRevealCount = 1;
        render();
      };
    }

    const btnRevNext = document.getElementById("btnRevealNextStep");
    if (btnRevNext) btnRevNext.onclick = () => { ui.stepRevealCount++; render(); };

    const btnAskAi = document.getElementById("btnWeaponAskAi");
    if (btnAskAi && AI) btnAskAi.onclick = () => AI.toggleDrawer(true);

    const btnRep = document.getElementById("btnWeaponReport");
    if (btnRep && curQ) {
      btnRep.onclick = () => {
        ui.reportTargetQ = curQ;
        const info = document.getElementById("reportModalQInfo");
        if (info) info.textContent = `السؤال: ${curQ.id} (Chapter ${curQ.chapter})`;
        document.getElementById("reportNoteInput").value = "";
        document.getElementById("reportErrorModal").classList.add("open");
      };
    }

    const btnM3 = document.getElementById("btnWeaponM3");
    if (btnM3 && curQ && AI) {
      btnM3.onclick = async () => {
        if (ui.m3Loading) return;
        ui.m3Loading = true;
        ui.m3TwinData = null;
        render();
        const res = await AI.generateTwinQuestion(curQ);
        ui.m3Loading = false;
        ui.m3TwinData = res.ok ? res.twin : { error: res.error };
        render();
      };
    }
    document.querySelectorAll("[data-m3-opt]").forEach(btn => {
      btn.onclick = () => {
        if (!ui.m3TwinData) return;
        ui.m3TwinData.chosenOpt = Number(btn.getAttribute("data-m3-opt"));
        render();
      };
    });

    // M4 Mistake Diagnosis chips + #15 Similar Question jump
    document.querySelectorAll("[data-m4-reason]").forEach(btn => {
      btn.onclick = () => {
        if (!curQ) return;
        state.mistakeReasons[curQ.id] = btn.getAttribute("data-m4-reason");
        persistState();
        showToast("تم تسجيل سبب الخطأ في ملفك التشخيصي وورقة الإنقاذ ✓");
        render();
      };
    });
    const btnSimBank = document.getElementById("btnPracticeSimilarBankQ");
    if (btnSimBank && curQ && WEAPONS) {
      btnSimBank.onclick = () => {
        const pool = (CHAPTERS.find(c => c.chapter === curQ.chapter) || { questions: [] }).questions;
        const match = WEAPONS.findTrapTwinQuestion(curQ, pool);
        if (match && match.twin) {
          openSingleQuestionWithWhiteboard(match.twin, false);
          showToast("🔁 تم فتح سؤال مشابه من نفس الشابتر للتدريب الفوري!");
        } else {
          showToast("انتقل للسؤال التالي لمواصلة التدريب على نفس الشابتر");
        }
      };
    }

    // M7 Unpin
    const btnUnpin = document.getElementById("btnUnpinM7");
    if (btnUnpin && curQ) {
      btnUnpin.onclick = () => {
        delete state.pinnedAiExplanations[curQ.id];
        persistState();
        render();
      };
    }

    // Option Selection (Normal Quiz)
    document.querySelectorAll("[data-opt-idx]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (ui.checked) return;
        if (FOCUS) FOCUS.playClick();
        ui.selectedOpt = Number(btn.getAttribute("data-opt-idx"));
        render();
      });
    });

    // Check Answer (Normal Quiz + Challenge Queues)
    const btnCheck = document.getElementById("btnCheckAnswer");
    if (btnCheck) {
      btnCheck.addEventListener("click", () => {
        const list = getFilteredList();
        const q = ui.pinnedQuestion || list[ui.qIndex];
        if (!q || ui.selectedOpt === null) return;
        ui.checked = true;
        ui.hintOpen = false;
        ui.pinnedQuestion = q;

        const elapsedSec = Math.max(1, (Date.now() - ui.questionOpenedAtMs) / 1000);
        const isCorrect = ui.selectedOpt === q.answer;
        const masteryRes = handleQuestionGraded(q, ui.selectedOpt, isCorrect, elapsedSec);
        ui.lastMasteryStatus = masteryRes;

        // Heisenberg AI Quiz scoring
        if (ui.view === "custom_queue") {
          if (ui.customQueueMode === "ai_quiz") {
            if (isCorrect) {
              ui.customQueueScore++;
            } else {
              if (!Array.isArray(ui.customQueueMistakes)) ui.customQueueMistakes = [];
              if (!ui.customQueueMistakes.some(m => m.id === q.id)) {
                ui.customQueueMistakes.push(q);
              }
            }
          }
        } else {
          if (masteryRes.status === "progress") {
            showToast("أحسنت! تقدّم الإتقان 1/2 — حلّه صحيحاً مرة أخرى لحذفه من أخطائي");
          } else if (masteryRes.status === "mastered_smart") {
            showToast("🎉 إتقان كامل (2/2)! تم حذف السؤال من قائمة أخطائي");
          }
        }
        render();
      });
    }

    function advanceNormalQuiz(delta) {
      const prevPinned = ui.pinnedQuestion;
      const list = getFilteredList();
      if (list.length === 0) {
        resetQuestionTransientState();
        ui.wbOpen = false;
        render();
        return;
      }
      if (prevPinned) {
        const stillIdx = list.findIndex(item => item.id === prevPinned.id);
        if (stillIdx === -1) {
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
          if (ui.view === "custom_queue" && ui.customQueueMode === "ai_quiz") {
            const finishedReport = {
              title: ui.customQueueTopicRaw || ui.customQueueTitle,
              score: ui.customQueueScore,
              total: list.length,
              mistakes: ui.customQueueMistakes || []
            };
            if (FOCUS && finishedReport.score >= Math.ceil(finishedReport.total * 0.6)) FOCUS.fireConfetti();
            resetQuestionTransientState();
            ui.wbOpen = false;
            ui.view = "dashboard";
            render();
            if (AI && typeof AI.reportCompletedAiQuiz === "function") {
              AI.reportCompletedAiQuiz(finishedReport);
            }
            return;
          }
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
        const list = getFilteredList();
        if (keepQ && !list.some(x => x.id === keepQ.id)) ui.pinnedQuestion = keepQ;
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
        const q = ui.view === "mock" ? ui.mockQuestions[ui.mockIdx] : (ui.pinnedQuestion || getFilteredList()[ui.qIndex]);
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

    // Mock Exam Controls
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
        handleQuestionGraded(q, chosen, chosen === q.answer, 30);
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
        if (ui.mockIdx > 0) { ui.mockIdx--; ui.hintOpen = false; ui.wbHideSavedPeek = false; syncActiveMockToState(); render(); }
      });
    }
    const btnMockNext = document.getElementById("btnMockNext");
    if (btnMockNext) {
      btnMockNext.addEventListener("click", () => {
        if (ui.mockIdx < ui.mockQuestions.length - 1) { ui.mockIdx++; ui.hintOpen = false; ui.wbHideSavedPeek = false; syncActiveMockToState(); render(); }
      });
    }
    ["btnSubmitMock", "btnSubmitMockBottom"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", requestSubmitMockExam);
    });

    // Helper Toolbar Toggles & Calculators
    document.querySelectorAll("[data-tool-toggle]").forEach(btn => {
      btn.addEventListener("click", () => {
        const t = btn.getAttribute("data-tool-toggle");
        ui.activeTool = ui.activeTool === t ? null : t;
        render();
      });
    });

    const btnToggleSciCalc = document.getElementById("btnToggleSciCalc");
    if (btnToggleSciCalc && TOOLS) btnToggleSciCalc.addEventListener("click", () => TOOLS.toggleCalculator());

    document.querySelectorAll("[data-mm-input]").forEach(inp => {
      inp.addEventListener("input", () => { ui.mmFormula = inp.value; refreshMolarMassOutputsOnly(inp); });
    });
    document.querySelectorAll("[data-mm-preset]").forEach(chip => {
      chip.addEventListener("click", () => { ui.mmFormula = chip.getAttribute("data-mm-preset"); refreshMolarMassOutputsOnly(null); });
    });
    document.querySelectorAll("[data-mm-insert]").forEach(btn => {
      btn.addEventListener("click", () => { ui.mmFormula = (ui.mmFormula || "") + btn.getAttribute("data-mm-insert"); refreshMolarMassOutputsOnly(null); });
    });
    document.querySelectorAll("[data-mm-clear]").forEach(btn => {
      btn.addEventListener("click", () => { ui.mmFormula = ""; refreshMolarMassOutputsOnly(null); });
    });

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
        if (sym) ui.mmFormula = appendElementSymbolToFormula(ui.mmFormula, sym);
        render();
      });
    });

    const cIn = document.getElementById("calcC");
    const kIn = document.getElementById("calcK");
    const fIn = document.getElementById("calcF");
    if (cIn && kIn && fIn) {
      cIn.addEventListener("input", () => {
        ui.tempC = cIn.value;
        const v = parseFloat(cIn.value);
        if (!isNaN(v)) { ui.tempK = (v + 273.15).toFixed(2); ui.tempF = ((v * 9) / 5 + 32).toFixed(2); kIn.value = ui.tempK; fIn.value = ui.tempF; }
      });
      kIn.addEventListener("input", () => {
        ui.tempK = kIn.value;
        const v = parseFloat(kIn.value);
        if (!isNaN(v)) { const c = v - 273.15; ui.tempC = c.toFixed(2); ui.tempF = ((c * 9) / 5 + 32).toFixed(2); cIn.value = ui.tempC; fIn.value = ui.tempF; }
      });
      fIn.addEventListener("input", () => {
        ui.tempF = fIn.value;
        const v = parseFloat(fIn.value);
        if (!isNaN(v)) { const c = ((v - 32) * 5) / 9; ui.tempC = c.toFixed(2); ui.tempK = (c + 273.15).toFixed(2); cIn.value = ui.tempC; kIn.value = ui.tempK; }
      });
    }
  }

  // ========================================================
  // Global Header, Utility Strip, Mobile Nav & Modals
  // ========================================================
  function navigateToView(targetView) {
    if (ui.view === "mock") syncActiveMockToState();
    stopMockTimer();
    ui.wbOpen = false;
    ui.blitzEndTimeMs = 0;
    ui.view = targetView;
    state.lastActiveView = targetView;
    persistState();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.getElementById("btnHome").addEventListener("click", () => navigateToView("dashboard"));
  const btnNavAnalytics = document.getElementById("btnNavAnalytics");
  if (btnNavAnalytics) btnNavAnalytics.addEventListener("click", () => navigateToView("analytics"));

  document.querySelectorAll("[data-mob-nav]").forEach(btn => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-mob-nav");
      if (target === "ai") {
        if (AI) AI.toggleDrawer();
      } else {
        navigateToView(target);
      }
    });
  });

  // Utility Strip: Pomodoro, Zen Mode, SFX Mute, Admin Panel
  const btnPomoToggle = document.getElementById("btnPomoToggle");
  if (btnPomoToggle && FOCUS) {
    btnPomoToggle.addEventListener("click", () => FOCUS.togglePomodoro(showToast));
  }
  const btnPomoPreset = document.getElementById("btnPomoPreset");
  if (btnPomoPreset && FOCUS) {
    btnPomoPreset.addEventListener("click", () => {
      const next = FOCUS.pomo.preset === "25/5" ? "50/10" : "25/5";
      FOCUS.setPomodoroPreset(next);
      btnPomoPreset.textContent = next;
      showToast(`🍅 تم ضبط مؤقت بومودورو على نظام ${next} دقيقة`);
    });
  }

  const toggleZen = (force) => {
    const active = typeof force === "boolean" ? force : !document.body.classList.contains("zen-mode");
    document.body.classList.toggle("zen-mode", active);
    if (active) showToast("🧘 وضع التركيز العميق مفعّل — اضغط زر الإنهاء أعلى اليسار للعودة");
  };
  const btnZen = document.getElementById("btnZenToggle");
  if (btnZen) btnZen.addEventListener("click", () => toggleZen());
  const btnZenExit = document.getElementById("btnZenExit");
  if (btnZenExit) btnZenExit.addEventListener("click", () => toggleZen(false));

  const btnSfx = document.getElementById("btnSfxMute");
  if (btnSfx && FOCUS) {
    btnSfx.addEventListener("click", () => {
      const muted = FOCUS.toggleMute();
      btnSfx.textContent = muted ? "🔇" : "🔊";
      showToast(muted ? "🔇 تم كتم نقرات الواجهة" : "🔊 تم تفعيل نقرات الواجهة اللمسية الناعمة");
    });
  }

  const btnAdmin = document.getElementById("btnOpenAdminPanel");
  if (btnAdmin && ADMIN) btnAdmin.addEventListener("click", () => ADMIN.openAdminModal());

  // Report Question Error Modal (#97)
  const repModal = document.getElementById("reportErrorModal");
  if (repModal) {
    document.getElementById("btnCloseReportModal").onclick = () => repModal.classList.remove("open");
    repModal.onclick = (e) => { if (e.target === repModal) repModal.classList.remove("open"); };
    document.getElementById("btnSubmitReportModal").onclick = () => {
      const note = document.getElementById("reportNoteInput").value.trim();
      if (!note) { showToast("يرجى كتابة ملاحظتك أولاً"); return; }
      if (ADMIN && ui.reportTargetQ) {
        ADMIN.submitQuestionReport(ui.reportTargetQ, note, state.deviceId);
        repModal.classList.remove("open");
        showToast("🚩 شكراً لك! وصل البلاغ لصندوق الأدمن للمراجعة.");
      }
    };
  }

  const btnTopCalc = document.getElementById("btnTopCalc");
  if (btnTopCalc && TOOLS) btnTopCalc.addEventListener("click", () => TOOLS.toggleCalculator());

  document.getElementById("btnTheme").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    persistState();
    applyTheme();
    if (ui.wbOpen) render();
  });

  // Mock Setup Modal
  const mockSetupModal = document.getElementById("mockSetupModal");
  if (mockSetupModal) {
    document.getElementById("btnCloseMockSetup").addEventListener("click", () => mockSetupModal.classList.remove("open"));
    mockSetupModal.addEventListener("click", (e) => { if (e.target === mockSetupModal) mockSetupModal.classList.remove("open"); });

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
        syncMockSetupCards();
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
        const src = btn.getAttribute("data-mock-source");
        ui.setupMockSource = src === "shatha" ? "shatha" : (src === "concise" ? "concise" : "main");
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
    document.getElementById("btnCancelSubmitMock").addEventListener("click", () => submitConfirmModal.classList.remove("open"));
    document.getElementById("btnForceSubmitMock").addEventListener("click", () => finishMockExam(true));
    submitConfirmModal.addEventListener("click", (e) => { if (e.target === submitConfirmModal) submitConfirmModal.classList.remove("open"); });
  }

  // Transfer Progress Modal
  const transferModal = document.getElementById("transferModal");
  document.getElementById("btnTransfer").addEventListener("click", () => {
    try {
      const payload = Object.assign({}, state, { __wbVectors: WB ? WB.exportAllVectors() : {} });
      const bytes = new TextEncoder().encode(JSON.stringify(payload));
      let bin = "";
      bytes.forEach(b => { bin += String.fromCharCode(b); });
      document.getElementById("exportCode").value = btoa(bin);
    } catch (e) {
      document.getElementById("exportCode").value = "";
    }
    document.getElementById("importCode").value = "";
    transferModal.classList.add("open");
  });
  document.getElementById("btnCloseTransfer").addEventListener("click", () => transferModal.classList.remove("open"));
  transferModal.addEventListener("click", (e) => { if (e.target === transferModal) transferModal.classList.remove("open"); });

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
      if (!decoded || typeof decoded !== "object" || !decoded.deviceId) throw new Error("invalid");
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

  // ========================================================
  // Live 1-Second Heartbeat (Riyadh Prayer + Final Countdown + M10 Pace Guard + Blitz)
  // ========================================================
  function updateLiveClocksDom() {
    if (FOCUS) {
      const pr = FOCUS.getRiyadhPrayerStatus();
      const pill = document.getElementById("prayerStatusPill");
      if (pill) {
        if (pr.enteredPrayer) {
          pill.classList.add("entered");
          pill.innerHTML = `<span>🕌 حان الآن وقت صلاة <strong>${pr.enteredPrayer.nameAr}</strong> في الرياض</span>`;
        } else {
          pill.classList.remove("entered");
          pill.innerHTML = `<span>🕌 الرياض:</span><strong>${pr.nextNameAr} (${pr.nextAtFormatted})</strong><span>بعد</span><span class="prayer-countdown">${pr.countdown}</span>`;
        }
      }

      const dEl = document.getElementById("fcDays");
      if (dEl) {
        const fc = FOCUS.getFinalCountdownAndPlan(0, 0);
        dEl.textContent = fc.days;
        const hEl = document.getElementById("fcHours");
        const mEl = document.getElementById("fcMins");
        const sEl = document.getElementById("fcSecs");
        if (hEl) hEl.textContent = String(fc.hours).padStart(2, "0");
        if (mEl) mEl.textContent = String(fc.mins).padStart(2, "0");
        if (sEl) sEl.textContent = String(fc.secs).padStart(2, "0");
      }
    }

    // M10 Pace Guard Live Tick
    const paceWrap = document.getElementById("paceGuardWrap");
    if (paceWrap && !ui.checked && ["chapter", "mistakes", "bookmarks", "custom_queue"].includes(ui.view)) {
      const elapsed = Math.max(0, Math.floor((Date.now() - ui.questionOpenedAtMs) / 1000));
      const pct = Math.min(100, Math.round((elapsed / 180) * 100));
      const slow = elapsed >= 120;
      paceWrap.classList.toggle("slow", slow);
      const txtEl = document.getElementById("paceElapsedTxt");
      const fillEl = document.getElementById("paceBarFill");
      if (txtEl) {
        txtEl.innerHTML = `⏱ منبه سرعة الاختبار (M10): <strong class="mono">${formatDurationClock(elapsed)}</strong> ${slow ? "• تجاوزت دقيقتين! في الفاينل علّم السؤال وانتقل للتالي" : "(المعدل المثالي للفاينل ≤ 02:00)"}`;
      }
      if (fillEl) fillEl.style.width = pct + "%";
    }
  }

  setInterval(updateLiveClocksDom, 1000);

  // ========================================================
  // Boot Sequence
  // ========================================================
  if (AI) AI.ensureDrawerDom();
  applyTheme();
  updateTopbar();
  render();
  updateLiveClocksDom();
})();
