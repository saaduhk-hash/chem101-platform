/**
 * CHEM 101 Super-Platform — Audio Micro-SFX (Zero Music), Riyadh Umm al-Qura Prayer Engine,
 * Final Exam Countdown (2026-12-17T13:00:00+03:00), Pomodoro, Zen Mode & Gamification
 */
(function () {
  "use strict";

  // =========================================================================
  // 1. WEB AUDIO API TACTILE MICRO-SFX (STRICTLY ZERO MUSIC)
  // =========================================================================
  const SFX_LS_KEY = "chem101_sfx_muted_v1";
  let isMuted = false;
  try {
    isMuted = window.localStorage.getItem(SFX_LS_KEY) === "1";
  } catch (e) {}

  let audioCtx = null;
  function getCtx() {
    if (isMuted) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function playClick() {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.018);
      gain.gain.setValueAtTime(0.022, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.022);
    } catch (e) {}
  }

  function playCorrect(comboCount) {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const boost = Math.min(220, (comboCount || 0) * 22);
      [523.25 + boost, 659.25 + boost].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.055);
        gain.gain.setValueAtTime(0.032, now + i * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.11);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.12);
      });
    } catch (e) {}
  }

  function playWrong() {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(105, now + 0.09);
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch (e) {}
  }

  function toggleMute() {
    isMuted = !isMuted;
    try { window.localStorage.setItem(SFX_LS_KEY, isMuted ? "1" : "0"); } catch (e) {}
    if (!isMuted) playClick();
    return isMuted;
  }

  // =========================================================================
  // 2. CALM VISUAL CONFETTI BURST (#57)
  // =========================================================================
  function fireConfetti() {
    try {
      const cv = document.createElement("canvas");
      cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:250;";
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
      document.body.appendChild(cv);
      const ctx = cv.getContext("2d");
      const colors = ["#38bdf8", "#22c55e", "#f59e0b", "#a855f7", "#ec4899"];
      const parts = Array.from({ length: 58 }, () => ({
        x: cv.width * (0.25 + Math.random() * 0.5),
        y: cv.height * 0.32,
        vx: (Math.random() - 0.5) * 9,
        vy: -4 - Math.random() * 7,
        size: 5 + Math.random() * 5,
        col: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.2
      }));

      const start = performance.now();
      function step(ts) {
        const elapsed = ts - start;
        if (elapsed > 1750) {
          cv.remove();
          return;
        }
        ctx.clearRect(0, 0, cv.width, cv.height);
        const alpha = Math.max(0, 1 - elapsed / 1750);
        ctx.globalAlpha = alpha;
        parts.forEach(p => {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.24;
          p.rot += p.vr;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.col;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          ctx.restore();
        });
        window.requestAnimationFrame(step);
      }
      window.requestAnimationFrame(step);
    } catch (e) {}
  }

  // =========================================================================
  // 3. RIYADH PRAYER TIMES (24.7136° N, 46.6753° E — UMM AL-QURA OFFLINE)
  // =========================================================================
  const RIYADH_LAT = 24.7136;
  const RIYADH_LON = 46.6753;
  const RIYADH_TZ = 3; // UTC+3 year-round

  function deg2rad(d) { return (d * Math.PI) / 180; }
  function rad2deg(r) { return (r * 180) / Math.PI; }

  function getRiyadhWallClock(nowMs) {
    // Shift UTC by +3 hours to read exact Riyadh Y/M/D/H/m/s regardless of user's local OS timezone
    const riyadhShift = new Date((nowMs || Date.now()) + RIYADH_TZ * 3600000);
    return {
      year: riyadhShift.getUTCFullYear(),
      month: riyadhShift.getUTCMonth() + 1,
      day: riyadhShift.getUTCDate(),
      hours: riyadhShift.getUTCHours(),
      minutes: riyadhShift.getUTCMinutes(),
      seconds: riyadhShift.getUTCSeconds(),
      totalMinutes: riyadhShift.getUTCHours() * 60 + riyadhShift.getUTCMinutes() + riyadhShift.getUTCSeconds() / 60
    };
  }

  function isRamadanInUmmAlQura(dateObj) {
    try {
      const fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric", timeZone: "Asia/Riyadh" });
      return Number(fmt.format(dateObj)) === 9;
    } catch (e) {
      return false;
    }
  }

  function computeRiyadhPrayerMinutes(year, month, day, isRamadan) {
    // Julian Date at 12:00 UTC
    let Y = year, M = month;
    if (M <= 2) { Y -= 1; M += 12; }
    const A = Math.floor(Y / 100);
    const B = 2 - A + Math.floor(A / 4);
    const JD = Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + day + B - 1524.5;
    const d = JD - 2451545.0;

    // Solar coordinates
    const g = (357.529 + 0.98560028 * d) % 360;
    const q = (280.459 + 0.98564736 * d) % 360;
    const L = (q + 1.915 * Math.sin(deg2rad(g)) + 0.020 * Math.sin(deg2rad(2 * g))) % 360;
    const e = 23.439 - 0.00000036 * d;

    const RA = rad2deg(Math.atan2(Math.cos(deg2rad(e)) * Math.sin(deg2rad(L)), Math.cos(deg2rad(L)))) / 15;
    const normRA = ((RA % 24) + 24) % 24;
    const qHours = (((q % 360) + 360) % 360) / 15;
    let EqT = qHours - normRA;
    if (EqT > 12) EqT -= 24;
    if (EqT < -12) EqT += 24;

    const decl = rad2deg(Math.asin(Math.sin(deg2rad(e)) * Math.sin(deg2rad(L))));

    function hourAngleForAltitude(altDeg) {
      const num = Math.sin(deg2rad(altDeg)) - Math.sin(deg2rad(RIYADH_LAT)) * Math.sin(deg2rad(decl));
      const den = Math.cos(deg2rad(RIYADH_LAT)) * Math.cos(deg2rad(decl));
      const cosH = Math.max(-1, Math.min(1, num / den));
      return rad2deg(Math.acos(cosH)) / 15;
    }

    const dhuhrH = 12 + RIYADH_TZ - RIYADH_LON / 15 - EqT;
    const fajrH = dhuhrH - hourAngleForAltitude(-18.5); // Umm al-Qura 18.5°
    const maghribH = dhuhrH + hourAngleForAltitude(-0.8333);

    // Standard Asr (shadow factor = 1)
    const asrAlt = rad2deg(Math.atan(1 / (1 + Math.tan(deg2rad(Math.abs(RIYADH_LAT - decl))))));
    const asrH = dhuhrH + hourAngleForAltitude(asrAlt);

    // Umm al-Qura Isha: +90 min (+120 min in Ramadan)
    const ishaH = maghribH + (isRamadan ? 2.0 : 1.5);

    return [
      { key: "fajr", nameAr: "الفجر", mins: Math.round(fajrH * 60) },
      { key: "dhuhr", nameAr: "الظهر", mins: Math.round(dhuhrH * 60) + 1 },
      { key: "asr", nameAr: "العصر", mins: Math.round(asrH * 60) },
      { key: "maghrib", nameAr: "المغرب", mins: Math.round(maghribH * 60) + 1 },
      { key: "isha", nameAr: "العشاء", mins: Math.round(ishaH * 60) }
    ];
  }

  function formatMinutes12h(mins) {
    const mNorm = ((Math.round(mins) % 1440) + 1440) % 1440;
    const h24 = Math.floor(mNorm / 60);
    const m = mNorm % 60;
    const period = h24 >= 12 ? "م" : "ص";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, "0")} ${period}`;
  }

  function getRiyadhPrayerStatus(nowMs) {
    const ts = nowMs || Date.now();
    const rc = getRiyadhWallClock(ts);
    const ramadan = isRamadanInUmmAlQura(new Date(ts));
    const todaySchedule = computeRiyadhPrayerMinutes(rc.year, rc.month, rc.day, ramadan);

    // Check if any prayer entered in the last 8 minutes
    let enteredPrayer = null;
    for (let p of todaySchedule) {
      const diffMin = rc.totalMinutes - p.mins;
      if (diffMin >= 0 && diffMin <= 8) {
        enteredPrayer = p;
      }
    }

    // Find next prayer
    let nextP = todaySchedule.find(p => p.mins > rc.totalMinutes);
    let diffSeconds = 0;
    if (nextP) {
      diffSeconds = Math.max(0, Math.round((nextP.mins - rc.totalMinutes) * 60));
    } else {
      // After Isha -> Next is tomorrow's Fajr
      const tmrwClock = getRiyadhWallClock(ts + 86400000);
      const tmrwSchedule = computeRiyadhPrayerMinutes(tmrwClock.year, tmrwClock.month, tmrwClock.day, ramadan);
      nextP = tmrwSchedule[0];
      diffSeconds = Math.max(0, Math.round(((1440 - rc.totalMinutes) + nextP.mins) * 60));
    }

    const hh = String(Math.floor(diffSeconds / 3600)).padStart(2, "0");
    const mm = String(Math.floor((diffSeconds % 3600) / 60)).padStart(2, "0");
    const ss = String(diffSeconds % 60).padStart(2, "0");

    return {
      nextNameAr: nextP.nameAr,
      nextAtFormatted: formatMinutes12h(nextP.mins),
      countdown: `${hh}:${mm}:${ss}`,
      enteredPrayer,
      schedule: todaySchedule.map(s => ({ nameAr: s.nameAr, time: formatMinutes12h(s.mins) }))
    };
  }

  // =========================================================================
  // 4. FINAL EXAM COUNTDOWN (2026-12-17T13:00:00+03:00) & AUTO STUDY PLAN
  // =========================================================================
  const FINAL_EXAM_ISO = "2026-12-17T13:00:00+03:00";
  const FINAL_EXAM_MS = new Date(FINAL_EXAM_ISO).getTime();

  function getFinalCountdownAndPlan(remainingMainQs, remainingConciseQs, nowMs) {
    const now = nowMs || Date.now();
    const diffMs = Math.max(0, FINAL_EXAM_MS - now);
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    // Effective study days left (minimum 1 day so division never blows up on exam eve)
    const studyDaysLeft = Math.max(1, Math.ceil(diffMs / 86400000));
    const mainPerDay = Math.ceil(Math.max(0, remainingMainQs) / studyDaysLeft);
    const concisePerDay = Math.ceil(Math.max(0, remainingConciseQs) / studyDaysLeft);

    return {
      isPast: diffMs <= 0,
      days,
      hours,
      mins,
      secs,
      studyDaysLeft,
      mainPerDay,
      concisePerDay
    };
  }

  // =========================================================================
  // 5. POMODORO TIMER (#62: 25/5 & 50/10) + ZEN MODE (#61)
  // =========================================================================
  const pomo = {
    active: false,
    preset: "25/5", // "25/5" | "50/10"
    phase: "focus", // "focus" | "break"
    remainingSec: 25 * 60,
    intervalId: null
  };

  function setPomodoroPreset(preset) {
    pomo.preset = preset === "50/10" ? "50/10" : "25/5";
    pomo.phase = "focus";
    pomo.remainingSec = (pomo.preset === "50/10" ? 50 : 25) * 60;
    pomo.active = false;
    if (pomo.intervalId) { clearInterval(pomo.intervalId); pomo.intervalId = null; }
    updatePomoBadgeDom();
  }

  function togglePomodoro(onPhaseCompleteToast) {
    pomo.active = !pomo.active;
    if (pomo.active) {
      if (pomo.intervalId) clearInterval(pomo.intervalId);
      pomo.intervalId = setInterval(() => {
        pomo.remainingSec--;
        if (pomo.remainingSec <= 0) {
          playCorrect(3);
          if (pomo.phase === "focus") {
            pomo.phase = "break";
            pomo.remainingSec = (pomo.preset === "50/10" ? 10 : 5) * 60;
            if (onPhaseCompleteToast) onPhaseCompleteToast("🍅 انتهت جلسة التركيز! خذ استراحة هادئة الآن.");
          } else {
            pomo.phase = "focus";
            pomo.remainingSec = (pomo.preset === "50/10" ? 50 : 25) * 60;
            if (onPhaseCompleteToast) onPhaseCompleteToast("⚡ انتهت الاستراحة — عودة للتركيز!");
          }
        }
        updatePomoBadgeDom();
      }, 1000);
    } else if (pomo.intervalId) {
      clearInterval(pomo.intervalId);
      pomo.intervalId = null;
    }
    updatePomoBadgeDom();
  }

  function updatePomoBadgeDom() {
    const el = document.getElementById("pomoBtnText");
    if (!el) return;
    const mm = String(Math.floor(pomo.remainingSec / 60)).padStart(2, "0");
    const ss = String(pomo.remainingSec % 60).padStart(2, "0");
    const lbl = pomo.phase === "break" ? "استراحة" : "بومودورو";
    el.textContent = `🍅 ${lbl} ${mm}:${ss} ${pomo.active ? "⏸" : "▶"}`;
  }

  // =========================================================================
  // 6. GAMIFICATION: STREAK + FREEZE (#51, #58), XP & RANKS (#53), BADGES (#54)
  // =========================================================================
  const RANKS = [
    { minXp: 0, title: "طالب كيمياء مبتدئ 🧪" },
    { minXp: 150, title: "محلّل مولات متمكّن ⚖️" },
    { minXp: 450, title: "خبير معادلات وغازات 🔬" },
    { minXp: 900, title: "عالم كمّ ومحاليل ⚛️" },
    { minXp: 1600, title: "أسطورة CHEM 101 🏆" }
  ];

  function getRankInfo(xp) {
    const val = Number(xp) || 0;
    let current = RANKS[0];
    let next = null;
    for (let i = 0; i < RANKS.length; i++) {
      if (val >= RANKS[i].minXp) {
        current = RANKS[i];
        next = RANKS[i + 1] || null;
      }
    }
    return { current, next, xp: val };
  }

  function getTodayKeyRiyadh() {
    const rc = getRiyadhWallClock(Date.now());
    return `${rc.year}-${String(rc.month).padStart(2, "0")}-${String(rc.day).padStart(2, "0")}`;
  }

  function recordDailyStudyActivity(stateObj, isCorrect) {
    if (!stateObj.gamification) {
      stateObj.gamification = {
        xp: 0,
        streak: 0,
        lastStudyDate: null,
        freezeWeekUsed: null,
        dailyGoal: 25,
        dailyCounts: {}, // { "YYYY-MM-DD": number }
        combo: 0,
        bestCombo: 0,
        badges: {}
      };
    }
    const g = stateObj.gamification;
    const today = getTodayKeyRiyadh();

    // Streak & Weekly Streak Freeze (#51 + #58)
    if (g.lastStudyDate !== today) {
      if (!g.lastStudyDate) {
        g.streak = 1;
      } else {
        const prevMs = new Date(g.lastStudyDate + "T00:00:00Z").getTime();
        const curMs = new Date(today + "T00:00:00Z").getTime();
        const dayDiff = Math.round((curMs - prevMs) / 86400000);
        if (dayDiff === 1) {
          g.streak = (g.streak || 0) + 1;
        } else if (dayDiff === 2) {
          // Missed 1 day: check weekly Streak Freeze!
          const weekId = `${today.slice(0, 7)}-W${Math.ceil(Number(today.slice(8, 10)) / 7)}`;
          if (g.freezeWeekUsed !== weekId) {
            g.freezeWeekUsed = weekId;
            g.streak = (g.streak || 1); // Protected by Streak Freeze ❄️!
          } else {
            g.streak = 1;
          }
        } else if (dayDiff > 2) {
          g.streak = 1;
        }
      }
      g.lastStudyDate = today;
    }

    g.dailyCounts[today] = (g.dailyCounts[today] || 0) + 1;

    if (isCorrect) {
      g.combo = (g.combo || 0) + 1;
      if (g.combo > (g.bestCombo || 0)) g.bestCombo = g.combo;
      const comboBonus = Math.min(15, Math.floor(g.combo / 3) * 5);
      g.xp = (g.xp || 0) + 10 + comboBonus;
    } else {
      g.combo = 0;
      g.xp = (g.xp || 0) + 2; // Effort XP
    }

    // Unlock Badges (#54)
    let newBadge = null;
    const unlock = (id, label) => {
      if (!g.badges[id]) { g.badges[id] = label; newBadge = label; }
    };
    if (g.dailyCounts[today] >= 1) unlock("first_step", "أول خطوة 🌟");
    if (g.combo >= 5) unlock("combo_5", "سلسلة 5 إجابات صحيحة 🔥");
    if (g.combo >= 10) unlock("combo_10", "سلسلة 10 بدون خطأ ⚡");
    if (g.dailyCounts[today] >= (g.dailyGoal || 25)) unlock("daily_goal", "محقّق الهدف اليومي 🎯");
    if (g.xp >= 500) unlock("xp_500", "500 نقطة خبرة 🏅");

    return {
      todayCount: g.dailyCounts[today],
      dailyGoal: g.dailyGoal || 25,
      combo: g.combo,
      xp: g.xp,
      streak: g.streak,
      newBadge,
      justHitDailyGoal: g.dailyCounts[today] === (g.dailyGoal || 25)
    };
  }

  window.CHEM101_FOCUS = {
    playClick,
    playCorrect,
    playWrong,
    toggleMute,
    isMuted: () => isMuted,
    fireConfetti,
    getRiyadhPrayerStatus,
    getFinalCountdownAndPlan,
    FINAL_EXAM_ISO,
    pomo,
    setPomodoroPreset,
    togglePomodoro,
    updatePomoBadgeDom,
    getRankInfo,
    getTodayKeyRiyadh,
    recordDailyStudyActivity
  };
})();
