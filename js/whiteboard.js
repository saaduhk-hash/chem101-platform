/**
 * CHEM 101 — Smart Transparent Whiteboard Engine (GoodNotes-grade)
 * - HTML5 Canvas + Pointer Events API (pointerdown, pointermove, pointerup, pointercancel)
 * - Retina-sharp rendering via window.devicePixelRatio
 * - Smooth handwriting via Quadratic Bézier midpoint interpolation + Apple Pencil pressure
 * - Palm Rejection ("Apple Pencil Only" mode ignores touch/mouse when enabled)
 * - Lightweight Vector Strokes JSON storage per question_id in IndexedDB + localStorage fallback
 */
(function () {
  "use strict";

  const WB_LS_KEY = "chem101_wb_vectors_v1";
  const WB_PREFS_KEY = "chem101_wb_prefs_v1";
  const WB_IDB_NAME = "chem101_whiteboard_db";
  const WB_IDB_STORE = "strokes_by_qid";

  const COLOR_PALETTE = [
    { id: "auto", label: "تلقائي (أبيض/أسود)", darkHex: "#f8fafc", lightHex: "#0f172a" },
    { id: "#ef4444", label: "أحمر", darkHex: "#ef4444", lightHex: "#dc2626" },
    { id: "#38bdf8", label: "أزرق", darkHex: "#38bdf8", lightHex: "#0284c7" },
    { id: "#22c55e", label: "أخضر", darkHex: "#22c55e", lightHex: "#16a34a" },
    { id: "#f59e0b", label: "أصفر / برتقالي", darkHex: "#f59e0b", lightHex: "#d97706" },
    { id: "#a855f7", label: "بنفسجي", darkHex: "#a855f7", lightHex: "#7c3aed" },
    { id: "#ec4899", label: "وردي", darkHex: "#ec4899", lightHex: "#db2777" }
  ];

  // In-memory cache of strokes by question_id: { [qid]: { strokes: [...], extraHeight: 0 } }
  const memoryStore = {};
  const redoStacks = {}; // { [qid]: Stroke[][] } — session redo history per question

  let prefs = {
    tool: "pen",          // "pen" | "highlighter" | "eraser"
    color: "#38bdf8",     // palette id
    penWidth: 3,          // 1..16
    backdropPct: 12,      // 0..95 (%)
    pencilOnly: false     // Apple Pencil Only (Palm Rejection)
  };

  // Load saved preferences
  try {
    const rawPrefs = window.localStorage.getItem(WB_PREFS_KEY);
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs);
      if (parsed && typeof parsed === "object") {
        prefs = Object.assign(prefs, parsed);
      }
    }
  } catch (e) {}

  function savePrefs() {
    try {
      window.localStorage.setItem(WB_PREFS_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  // Load initial localStorage fallback cache synchronously so badges render immediately on boot
  try {
    const rawMap = window.localStorage.getItem(WB_LS_KEY);
    if (rawMap) {
      const parsed = JSON.parse(rawMap);
      if (parsed && typeof parsed === "object") {
        Object.keys(parsed).forEach(qid => {
          if (parsed[qid] && Array.isArray(parsed[qid].strokes)) {
            memoryStore[qid] = {
              strokes: parsed[qid].strokes,
              extraHeight: Number(parsed[qid].extraHeight) || 0
            };
          }
        });
      }
    }
  } catch (e) {}

  function saveLocalFallback() {
    try {
      const compact = {};
      Object.keys(memoryStore).forEach(qid => {
        const rec = memoryStore[qid];
        if (rec && ((rec.strokes && rec.strokes.length > 0) || rec.extraHeight > 0)) {
          compact[qid] = rec;
        }
      });
      window.localStorage.setItem(WB_LS_KEY, JSON.stringify(compact));
    } catch (e) {}
  }

  // IndexedDB persistence for large vector collections across all 1,755 questions
  let idbPromise = null;
  function openWbIDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
      try {
        if (!window.indexedDB) return reject(new Error("IndexedDB unavailable"));
        const req = window.indexedDB.open(WB_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(WB_IDB_STORE)) {
            db.createObjectStore(WB_IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
    return idbPromise;
  }

  // Hydrate memoryStore from IndexedDB asynchronously on boot
  let onHydrateCallback = null;
  openWbIDB().then(db => {
    const tx = db.transaction(WB_IDB_STORE, "readonly");
    const store = tx.objectStore(WB_IDB_STORE);
    const keysReq = store.getAllKeys();
    const valsReq = store.getAll();
    tx.oncomplete = () => {
      const keys = keysReq.result || [];
      const vals = valsReq.result || [];
      let changed = false;
      keys.forEach((k, idx) => {
        const v = vals[idx];
        if (v && Array.isArray(v.strokes)) {
          const existing = memoryStore[k];
          if (!existing || (existing.strokes.length === 0 && v.strokes.length > 0)) {
            memoryStore[k] = {
              strokes: v.strokes,
              extraHeight: Number(v.extraHeight) || 0
            };
            changed = true;
          }
        }
      });
      if (changed) {
        saveLocalFallback();
        if (typeof onHydrateCallback === "function") onHydrateCallback();
      }
    };
  }).catch(() => {});

  function persistQuestionStrokes(qid) {
    saveLocalFallback();
    const rec = memoryStore[qid];
    openWbIDB().then(db => {
      const tx = db.transaction(WB_IDB_STORE, "readwrite");
      const store = tx.objectStore(WB_IDB_STORE);
      if (!rec || (rec.strokes.length === 0 && !rec.extraHeight)) {
        store.delete(qid);
      } else {
        store.put(rec, qid);
      }
    }).catch(() => {});
  }

  function getQuestionRecord(qid) {
    if (!memoryStore[qid]) {
      memoryStore[qid] = { strokes: [], extraHeight: 0 };
    }
    return memoryStore[qid];
  }

  function hasDrawing(qid) {
    const rec = memoryStore[qid];
    return !!(rec && Array.isArray(rec.strokes) && rec.strokes.length > 0);
  }

  function getStrokeCount(qid) {
    const rec = memoryStore[qid];
    return rec && Array.isArray(rec.strokes) ? rec.strokes.length : 0;
  }

  function resolveStrokeColor(colorId, theme) {
    const isLight = (theme || document.documentElement.getAttribute("data-theme")) === "light";
    const entry = COLOR_PALETTE.find(c => c.id === colorId);
    if (entry) return isLight ? entry.lightHex : entry.darkHex;
    if (colorId === "auto") return isLight ? "#0f172a" : "#f8fafc";
    return colorId || (isLight ? "#0284c7" : "#38bdf8");
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  /**
   * Renders a single vector stroke onto a 2D context using Quadratic Bézier midpoint smoothing
   * and dynamic pressure sensitivity.
   */
  function drawVectorStroke(ctx, stroke, currentCanvasWidth, theme) {
    const pts = stroke.points;
    if (!pts || pts.length === 0) return;

    const scaleX = stroke.cw && currentCanvasWidth ? (currentCanvasWidth / stroke.cw) : 1;
    const scaleFactor = scaleX > 0.25 && scaleX < 4 ? scaleX : 1;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const isEraser = stroke.tool === "eraser";
    const isHighlighter = stroke.tool === "highlighter";

    if (isEraser) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(0,0,0,1)";
      ctx.fillStyle = "rgba(0,0,0,1)";
    } else if (isHighlighter) {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = stroke.opacity !== undefined ? stroke.opacity : 0.32;
      const col = resolveStrokeColor(stroke.color, theme);
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = stroke.opacity !== undefined ? stroke.opacity : 1;
      const col = resolveStrokeColor(stroke.color, theme);
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
    }

    const baseWidth = (stroke.width || 3) * (isHighlighter ? 3.4 : isEraser ? 4.2 : 1);

    // Single-dot tap
    if (pts.length === 1) {
      const [x0, y0, p0 = 0.5] = pts[0];
      const pressureMul = (!isHighlighter && !isEraser && p0 > 0) ? (0.55 + p0 * 0.9) : 1;
      const r = Math.max(0.75, (baseWidth * pressureMul) / 2);
      ctx.beginPath();
      ctx.arc(x0 * scaleFactor, y0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Check if stroke has meaningful Apple Pencil pressure variation (only for pen tool)
    let hasDynamicPressure = false;
    if (!isHighlighter && !isEraser && pts.length > 2) {
      let minP = 1, maxP = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i][2] !== undefined ? pts[i][2] : 0.5;
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
      }
      if (maxP - minP > 0.06) hasDynamicPressure = true;
    }

    if (!hasDynamicPressure) {
      // Uniform continuous Quadratic Bézier path (prevents alpha overlap artifacts on Highlighter!)
      const pAvg = pts[0][2] !== undefined ? pts[0][2] : 0.5;
      const pMul = (!isHighlighter && !isEraser && pAvg !== 0.5 && pAvg > 0) ? (0.55 + pAvg * 0.9) : 1;
      ctx.lineWidth = Math.max(1, baseWidth * pMul);
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * scaleFactor, pts[0][1]);

      if (pts.length === 2) {
        ctx.lineTo(pts[1][0] * scaleFactor, pts[1][1]);
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          const cx = pts[i][0] * scaleFactor;
          const cy = pts[i][1];
          const nx = pts[i + 1][0] * scaleFactor;
          const ny = pts[i + 1][1];
          const mx = (cx + nx) / 2;
          const my = (cy + ny) / 2;
          ctx.quadraticCurveTo(cx, cy, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last[0] * scaleFactor, last[1]);
      }
      ctx.stroke();
    } else {
      // Pressure-sensitive segmented Quadratic Bézier curves for Apple Pencil calligraphy feel
      let prevMx = pts[0][0] * scaleFactor;
      let prevMy = pts[0][1];
      for (let i = 1; i < pts.length; i++) {
        const cx = pts[i - 1][0] * scaleFactor;
        const cy = pts[i - 1][1];
        const nx = pts[i][0] * scaleFactor;
        const ny = pts[i][1];
        const mx = i < pts.length - 1 ? (cx + nx) / 2 : nx;
        const my = i < pts.length - 1 ? (cy + ny) / 2 : ny;
        const p = pts[i][2] !== undefined ? pts[i][2] : 0.5;
        ctx.lineWidth = Math.max(0.9, baseWidth * (0.45 + p * 1.15));
        ctx.beginPath();
        ctx.moveTo(prevMx, prevMy);
        ctx.quadraticCurveTo(cx, cy, mx, my);
        ctx.stroke();
        prevMx = mx;
        prevMy = my;
      }
    }

    ctx.restore();
  }

  // Active mounted controller reference so we can tear down ResizeObserver cleanly
  let activeController = null;

  function unmountActive() {
    if (activeController && typeof activeController.destroy === "function") {
      activeController.destroy();
    }
    activeController = null;
  }

  /**
   * Generates the HTML for the Floating Whiteboard Toolbar & Stage Overlay.
   */
  function renderToolbarHtml(qid) {
    const rec = getQuestionRecord(qid);
    const rStack = redoStacks[qid] || [];
    const canUndo = rec.strokes.length > 0;
    const canRedo = rStack.length > 0;
    const isLight = document.documentElement.getAttribute("data-theme") === "light";

    const swatchesHtml = COLOR_PALETTE.map(c => {
      const hex = isLight ? c.lightHex : c.darkHex;
      const isSelected = prefs.color === c.id;
      return `
        <button type="button"
          class="wb-swatch ${isSelected ? "active" : ""} ${c.id === "auto" ? "wb-swatch-auto" : ""}"
          data-wb-color="${c.id}"
          title="${c.label}"
          aria-label="${c.label}"
          style="--swatch-color:${hex};">
        </button>`;
    }).join("");

    const IC = window.CHEM101_ICONS;
    const penIco = IC ? IC.svg("pen", 15) : "✏️";
    const hiIco  = IC ? IC.svg("highlighter", 15) : "🖍️";
    const erIco  = IC ? IC.svg("eraser", 15) : "🧽";
    const eyeIco = IC ? IC.svg("eye", 15) : "👁";
    const undoIco = IC ? IC.svg("undo", 15) : "↩";
    const redoIco = IC ? IC.svg("redo", 15) : "↪";
    const trIco  = IC ? IC.svg("trash", 15) : "🗑";
    const dlIco  = IC ? IC.svg("download", 15) : "⬇";

    return `
      <div class="wb-toolbar liquid-glass" id="wbToolbar" role="toolbar" aria-label="أدوات السبورة الذكية">
        <div class="wb-toolbar-group wb-colors" title="الألوان السريعة">
          ${swatchesHtml}
        </div>

        <div class="wb-divider"></div>

        <div class="wb-toolbar-group" title="أدوات الكتابة">
          <button type="button" class="wb-tool-btn ${prefs.tool === "pen" ? "active" : ""}" data-wb-tool="pen" title="قلم حبر ناعم (Pen)">
            ${penIco} <span>قلم</span>
          </button>
          <button type="button" class="wb-tool-btn ${prefs.tool === "highlighter" ? "active" : ""}" data-wb-tool="highlighter" title="قلم تحديد شفاف (Highlighter)">
            ${hiIco} <span>تحديد</span>
          </button>
          <button type="button" class="wb-tool-btn ${prefs.tool === "eraser" ? "active" : ""}" data-wb-tool="eraser" title="ممحاة (Eraser)">
            ${erIco} <span>ممحاة</span>
          </button>
        </div>

        <div class="wb-divider"></div>

        <div class="wb-toolbar-group wb-sliders">
          <label class="wb-slider-item" title="سماكة القلم">
            <span>السماكة <strong class="mono" id="wbWidthVal">${prefs.penWidth}px</strong></span>
            <input type="range" id="wbWidthSlider" min="1" max="14" step="1" value="${prefs.penWidth}" />
          </label>
          <label class="wb-slider-item" title="شفافية خلفية السبورة (0% شفافة تماماً لرؤية السؤال حتى 95% سبورة كاملة)">
            <span>السبورة <strong class="mono" id="wbBackdropVal">${prefs.backdropPct}%</strong></span>
            <input type="range" id="wbBackdropSlider" min="0" max="95" step="5" value="${prefs.backdropPct}" />
          </label>
        </div>

        <div class="wb-divider"></div>

        <div class="wb-toolbar-group">
          <button type="button" class="wb-tool-btn wb-pencil-btn ${prefs.pencilOnly ? "active" : ""}" id="wbBtnPencilOnly"
            title="وضع قلم الآيباد فقط (Apple Pencil Only) — يتجاهل راحة اليد واللمس بالإصبع">
            ${penIco} <span>Apple Pencil</span>
          </button>
          <button type="button" class="wb-tool-btn" id="wbBtnVisionGrade"
            title="تصحيح خطوات خط يدك بالذكاء الاصطناعي (Gemini Vision — M9)"
            style="border-color:rgba(99,102,241,0.45);color:var(--purple);">
            ${eyeIco} <span>صحّح خطي بالـ AI</span>
          </button>
          <div class="wb-zoom-pill" title="تكبير أو تصغير السبورة (أو باعد/قارب إصبعين على السبورة)">
            <button type="button" class="wb-icon-btn" id="wbBtnZoomOut" title="تصغير السبورة">−</button>
            <button type="button" class="wb-icon-btn mono" id="wbBtnResetZoom" title="إعادة الحجم إلى 100%">100%</button>
            <button type="button" class="wb-icon-btn" id="wbBtnZoomIn" title="تكبير السبورة">+</button>
          </div>
          <button type="button" class="wb-icon-btn" id="wbBtnUndo" title="تراجع (Undo)" ${canUndo ? "" : "disabled"}>${undoIco}</button>
          <button type="button" class="wb-icon-btn" id="wbBtnRedo" title="إعادة (Redo)" ${canRedo ? "" : "disabled"}>${redoIco}</button>
          <button type="button" class="wb-icon-btn" id="wbBtnExpand" title="إضافة مساحة حل إضافية أسفل السؤال">+ مساحة</button>
          <button type="button" class="wb-icon-btn wb-danger-hover" id="wbBtnClear" title="مسح اللوحة (Clear)" ${canUndo ? "" : "disabled"}>${trIco}</button>
          <button type="button" class="wb-icon-btn" id="wbBtnDownload" title="حفظ الرسمة كصورة PNG (Download)">${dlIco}</button>
          <button type="button" class="wb-close-btn" id="wbBtnClose" title="إغلاق طبقة الرسم لاختيار الإجابة">✕</button>
        </div>
      </div>
    `;
  }

  /**
   * Mounts the interactive Canvas onto `#wbStage` when whiteboard is open (or read-only peek canvas).
   */
  function mount(options) {
    unmountActive();
    const {
      qid,
      stageEl,
      canvasEl,
      overlayEl,
      isInteractive,
      onClose,
      onStateChange,
      onToast
    } = options;

    if (!qid || !stageEl || !canvasEl) return;

    const rec = getQuestionRecord(qid);
    if (!redoStacks[qid]) redoStacks[qid] = [];

    const ctx = canvasEl.getContext("2d");
    const viewportEl = (stageEl.parentElement && stageEl.parentElement.classList.contains("wb-viewport"))
      ? stageEl.parentElement
      : stageEl;
    let logicalW = 0;
    let logicalH = 0;
    let dpr = Math.max(1, window.devicePixelRatio || 1);
    let effDpr = dpr;
    let zoomScale = 1;
    let panX = 0;
    let panY = 0;

    function applyBackdropStyle() {
      if (!overlayEl) return;
      if (!isInteractive) {
        overlayEl.style.backgroundColor = "transparent";
        return;
      }
      const isLight = document.documentElement.getAttribute("data-theme") === "light";
      const alpha = Math.max(0, Math.min(0.95, prefs.backdropPct / 100));
      overlayEl.style.backgroundColor = isLight
        ? `rgba(248, 250, 252, ${alpha})`
        : `rgba(11, 15, 23, ${alpha})`;
    }

    function syncStageExtraHeight() {
      const spacer = stageEl.querySelector(".wb-extra-space");
      if (spacer) {
        const extra = rec.extraHeight || 0;
        const minOpenExtra = isInteractive ? Math.max(extra, 90) : extra;
        spacer.style.height = minOpenExtra > 0 ? `${minOpenExtra}px` : "0px";
      }
    }

    function resizeAndRedraw() {
      syncStageExtraHeight();
      const unscaledW = stageEl.offsetWidth || viewportEl.clientWidth || Math.round(stageEl.getBoundingClientRect().width / Math.max(0.5, zoomScale));
      const unscaledH = stageEl.scrollHeight || stageEl.offsetHeight || Math.round(stageEl.getBoundingClientRect().height / Math.max(0.5, zoomScale));
      const w = Math.max(200, Math.round(unscaledW));
      const h = Math.max(180, Math.round(unscaledH));
      dpr = Math.max(1, window.devicePixelRatio || 1);
      effDpr = Math.min(3.5, dpr * Math.max(1, zoomScale));

      const targetPxW = Math.round(w * effDpr);
      const targetPxH = Math.round(h * effDpr);
      if (canvasEl.width !== targetPxW || canvasEl.height !== targetPxH) {
        canvasEl.width = targetPxW;
        canvasEl.height = targetPxH;
        canvasEl.style.width = `${w}px`;
        canvasEl.style.height = `${h}px`;
      }
      logicalW = w;
      logicalH = h;
      redrawAll();
    }

    function redrawAll(inProgressStroke) {
      ctx.setTransform(effDpr, 0, 0, effDpr, 0, 0);
      ctx.clearRect(0, 0, logicalW, logicalH);
      const theme = document.documentElement.getAttribute("data-theme") || "dark";
      for (let i = 0; i < rec.strokes.length; i++) {
        drawVectorStroke(ctx, rec.strokes[i], logicalW, theme);
      }
      if (inProgressStroke) {
        drawVectorStroke(ctx, inProgressStroke, logicalW, theme);
      }
    }

    function updateToolbarButtons() {
      const btnUndo = document.getElementById("wbBtnUndo");
      const btnRedo = document.getElementById("wbBtnRedo");
      const btnClear = document.getElementById("wbBtnClear");
      if (btnUndo) btnUndo.disabled = rec.strokes.length === 0;
      if (btnRedo) btnRedo.disabled = (redoStacks[qid] || []).length === 0;
      if (btnClear) btnClear.disabled = rec.strokes.length === 0;
      if (typeof onStateChange === "function") {
        onStateChange({ hasDrawing: rec.strokes.length > 0, count: rec.strokes.length });
      }
    }

    applyBackdropStyle();
    resizeAndRedraw();

    let ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(() => resizeAndRedraw());
      ro.observe(stageEl);
    }

    if (!isInteractive) {
      activeController = {
        redraw: () => redrawAll(),
        destroy: () => { if (ro) ro.disconnect(); }
      };
      return activeController;
    }

    // Active Multi-Touch & Pointer Drawing State (GoodNotes Two-Finger Zoom + Parallel Pan/Scroll)
    const activePointers = new Map(); // pointerId -> { x, y, type }
    let activePointerId = null;
    let currentStroke = null;
    let strokeStartedAt = 0;
    let gestureMode = false;
    let pinchUnlocked = false;
    let initialPinchDist = 0;
    let initialMidX = 0;
    let initialMidY = 0;
    let prevGestureMidX = 0;
    let prevGestureMidY = 0;
    let prevGestureDist = 0;
    let rafPending = false;
    let gestureRafPending = false;

    function clampPan(desX, desY, sc) {
      const vpW = viewportEl.clientWidth || logicalW;
      const vpH = viewportEl.clientHeight || logicalH;
      const scaledW = logicalW * sc;
      const scaledH = logicalH * sc;

      let cx = 0;
      if (scaledW <= vpW) {
        cx = round1((vpW - scaledW) / 2);
      } else {
        cx = round1(Math.max(vpW - scaledW, Math.min(0, desX)));
      }

      let cy = 0;
      if (scaledH <= vpH) {
        cy = 0;
      } else {
        cy = round1(Math.max(vpH - scaledH, Math.min(0, desY)));
      }
      return { cx, cy };
    }

    function applyZoomTransform() {
      const clamped = clampPan(panX, panY, zoomScale);
      panX = clamped.cx;
      panY = clamped.cy;

      const btnZoom = document.getElementById("wbBtnResetZoom");
      if (btnZoom) {
        btnZoom.textContent = `${Math.round(zoomScale * 100)}%`;
      }

      if (Math.abs(zoomScale - 1) > 0.005 || Math.abs(panX) > 0.5 || Math.abs(panY) > 0.5) {
        stageEl.style.transformOrigin = "0 0";
        stageEl.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${zoomScale.toFixed(3)})`;
      } else {
        zoomScale = 1;
        panX = 0;
        panY = 0;
        stageEl.style.transform = "";
        stageEl.style.transformOrigin = "";
      }
    }

    function zoomAroundViewportPoint(targetScale, clientX, clientY) {
      const nextScale = Math.max(0.70, Math.min(3.00, Number(targetScale) || 1));
      const vpRect = viewportEl.getBoundingClientRect();
      const focalX = (typeof clientX === "number") ? (clientX - vpRect.left) : (vpRect.width / 2);
      const focalY = (typeof clientY === "number") ? (clientY - vpRect.top) : (vpRect.height / 2);
      const worldX = (focalX - panX) / zoomScale;
      const worldY = (focalY - panY) / zoomScale;
      zoomScale = nextScale;
      const clamped = clampPan(focalX - worldX * nextScale, focalY - worldY * nextScale, nextScale);
      panX = clamped.cx;
      panY = clamped.cy;
      applyZoomTransform();
      resizeAndRedraw();
    }

    function getCanvasPoint(ev) {
      const rect = canvasEl.getBoundingClientRect();
      const scaleX = rect.width > 0 ? (logicalW / rect.width) : (1 / zoomScale);
      const scaleY = rect.height > 0 ? (logicalH / rect.height) : (1 / zoomScale);
      const x = round1((ev.clientX - rect.left) * scaleX);
      const y = round1((ev.clientY - rect.top) * scaleY);
      let p = 0.5;
      if (ev.pointerType === "pen" && typeof ev.pressure === "number" && ev.pressure > 0) {
        p = round2(ev.pressure);
      } else if (typeof ev.pressure === "number" && ev.pressure > 0 && ev.pressure !== 0.5) {
        p = round2(ev.pressure);
      }
      return [x, y, p];
    }

    function getTwoFingerMetrics() {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return null;
      const p1 = pts[0], p2 = pts[1];
      return {
        midX: (p1.x + p2.x) / 2,
        midY: (p1.y + p2.y) / 2,
        dist: Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y))
      };
    }

    function cancelAccidentalStrokeForGesture() {
      if (activePointerId !== null) {
        activePointerId = null;
      }
      if (currentStroke) {
        const elapsed = performance.now() - strokeStartedAt;
        if (currentStroke.points.length > 16 && elapsed > 420) {
          currentStroke.points = currentStroke.points.slice(0, -2);
          rec.strokes.push(currentStroke);
          persistQuestionStrokes(qid);
          updateToolbarButtons();
        }
        currentStroke = null;
        redrawAll();
      }
    }

    function startTwoFingerGesture(midX, midY, dist) {
      gestureMode = true;
      pinchUnlocked = false;
      initialPinchDist = dist;
      initialMidX = midX;
      initialMidY = midY;
      prevGestureMidX = midX;
      prevGestureMidY = midY;
      prevGestureDist = dist;
      cancelAccidentalStrokeForGesture();
    }

    function updateTwoFingerGesture(midX, midY, dist) {
      const totalDistChange = Math.abs(dist - initialPinchDist);
      const totalMidTravel = Math.hypot(midX - initialMidX, midY - initialMidY);
      if (!pinchUnlocked && totalDistChange > 11 && totalDistChange > totalMidTravel * 0.38) {
        pinchUnlocked = true;
      }

      const frameDistDelta = dist - prevGestureDist;
      const frameMidDeltaY = midY - prevGestureMidY;
      const isPinchDominantFrame = pinchUnlocked && Math.abs(frameDistDelta) > Math.max(2.5, Math.abs(frameMidDeltaY) * 1.15);

      let nextScale = zoomScale;
      if (pinchUnlocked && prevGestureDist > 12) {
        const ratio = dist / prevGestureDist;
        nextScale = Math.max(0.70, Math.min(3.00, zoomScale * ratio));
      }

      const vpRect = viewportEl.getBoundingClientRect();
      const prevLocalX = prevGestureMidX - vpRect.left;
      const prevLocalY = prevGestureMidY - vpRect.top;
      const curLocalX = midX - vpRect.left;
      const curLocalY = midY - vpRect.top;

      const worldX = (prevLocalX - panX) / zoomScale;
      const worldY = (prevLocalY - panY) / zoomScale;

      const desiredPanX = curLocalX - worldX * nextScale;
      const desiredPanY = curLocalY - worldY * nextScale;
      const clamped = clampPan(desiredPanX, desiredPanY, nextScale);

      zoomScale = nextScale;
      panX = clamped.cx;
      panY = clamped.cy;
      applyZoomTransform();

      // Parallel two-finger drag (إصبعين جنب بعض ينزلون تحت / يرقون فوق):
      // Any vertical motion not absorbed by stage panning smoothly scrolls the page!
      const unabsorbedY = desiredPanY - clamped.cy;
      if (!isPinchDominantFrame && Math.abs(unabsorbedY) > 0.4) {
        window.scrollBy(0, -unabsorbedY);
      }

      prevGestureMidX = midX;
      prevGestureMidY = midY;
      prevGestureDist = dist;
    }

    function finalizeGestureState() {
      gestureMode = false;
      pinchUnlocked = false;
      if (Math.abs(zoomScale - 1) < 0.02) {
        zoomScale = 1;
        panX = 0;
        panY = 0;
        applyZoomTransform();
      }
      const targetDpr = Math.min(3.5, Math.max(1, window.devicePixelRatio || 1) * Math.max(1, zoomScale));
      if (Math.abs(effDpr - targetDpr) > 0.12) {
        resizeAndRedraw();
      }
    }

    function onPointerDown(e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      try { canvasEl.setPointerCapture(e.pointerId); } catch (err) {}

      // TWO-FINGER GESTURE (activePointers.size >= 2):
      // Spread apart = Zoom IN, Pinch together = Zoom OUT, Parallel move = Pan/Scroll!
      if (activePointers.size >= 2) {
        e.preventDefault();
        const m = getTwoFingerMetrics();
        if (m) startTwoFingerGesture(m.midX, m.midY, m.dist);
        return;
      }

      if (gestureMode) return;

      // Single pointer (activePointers.size === 1): check Palm Rejection (Apple Pencil Only)
      if (prefs.pencilOnly && e.pointerType !== "pen") {
        return;
      }
      if (activePointerId !== null) return;

      e.preventDefault();
      activePointerId = e.pointerId;
      strokeStartedAt = performance.now();

      const pt = getCanvasPoint(e);
      currentStroke = {
        tool: prefs.tool,
        color: prefs.color,
        width: round2(prefs.penWidth / Math.max(1, zoomScale)),
        opacity: prefs.tool === "highlighter" ? 0.32 : 1,
        cw: logicalW,
        points: [pt]
      };
      redrawAll(currentStroke);
    }

    function onPointerMove(e) {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      }

      if (activePointers.size >= 2 || gestureMode) {
        if (activePointers.size >= 2) {
          e.preventDefault();
          if (!gestureRafPending) {
            gestureRafPending = true;
            queueMicrotask(() => {
              gestureRafPending = false;
              if (activePointers.size >= 2 && gestureMode) {
                const m = getTwoFingerMetrics();
                if (m) updateTwoFingerGesture(m.midX, m.midY, m.dist);
              }
            });
          }
        }
        return;
      }

      if (activePointerId === null || e.pointerId !== activePointerId || !currentStroke) return;
      if (prefs.pencilOnly && e.pointerType !== "pen") return;
      e.preventDefault();

      // Use coalesced events on 120Hz iPad ProMotion displays for ultra-smooth curves
      const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [e];
      const list = events && events.length ? events : [e];

      for (let i = 0; i < list.length; i++) {
        const pt = getCanvasPoint(list[i]);
        const pts = currentStroke.points;
        const prev = pts[pts.length - 1];
        const dx = pt[0] - prev[0];
        const dy = pt[1] - prev[1];
        if (dx * dx + dy * dy >= 1.2 / Math.max(1, zoomScale)) {
          pts.push(pt);
        }
      }

      if (!rafPending) {
        rafPending = true;
        window.requestAnimationFrame(() => {
          rafPending = false;
          if (currentStroke) redrawAll(currentStroke);
        });
      }
    }

    function finishPointer(e) {
      if (gestureRafPending && activePointers.size >= 2 && gestureMode) {
        gestureRafPending = false;
        const m = getTwoFingerMetrics();
        if (m) updateTwoFingerGesture(m.midX, m.midY, m.dist);
      }
      activePointers.delete(e.pointerId);
      try { canvasEl.releasePointerCapture(e.pointerId); } catch (err) {}

      if (activePointers.size === 0 && gestureMode) {
        finalizeGestureState();
      }
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      activePointerId = null;

      if (currentStroke && currentStroke.points.length > 0 && !gestureMode) {
        rec.strokes.push(currentStroke);
        redoStacks[qid] = []; // Clear redo history upon new stroke
        persistQuestionStrokes(qid);
        currentStroke = null;
        redrawAll();
        updateToolbarButtons();
      } else {
        currentStroke = null;
        redrawAll();
      }
    }

    function onPointerCancel(e) {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0 && gestureMode) {
        finalizeGestureState();
      }
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      activePointerId = null;
      currentStroke = null;
      redrawAll();
    }

    // Native Touch & Safari Gesture Fallback + Browser Pinch Hijack Blocker
    function onTouchStart(e) {
      if (e.touches && e.touches.length >= 2) {
        e.preventDefault();
        if (activePointers.size < 2) {
          const t1 = e.touches[0], t2 = e.touches[1];
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          const dist = Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
          startTwoFingerGesture(midX, midY, dist);
        }
      }
    }

    function onTouchMove(e) {
      if (e.touches && e.touches.length >= 2) {
        e.preventDefault();
        if (activePointers.size < 2) {
          const t1 = e.touches[0], t2 = e.touches[1];
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          const dist = Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
          if (!gestureMode) startTwoFingerGesture(midX, midY, dist);
          else updateTwoFingerGesture(midX, midY, dist);
        }
      }
    }

    function onTouchEndWindow(e) {
      if (e.touches && e.touches.length === 0) {
        if (activePointers.size > 0) activePointers.clear();
        if (gestureMode) finalizeGestureState();
        activePointerId = null;
      }
    }

    function onSafariGesturePrevent(e) {
      e.preventDefault();
    }

    function onWheelZoom(e) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        zoomAroundViewportPoint(zoomScale * factor, e.clientX, e.clientY);
      }
    }

    canvasEl.addEventListener("pointerdown", onPointerDown);
    canvasEl.addEventListener("pointermove", onPointerMove);
    canvasEl.addEventListener("pointerup", finishPointer);
    canvasEl.addEventListener("pointercancel", onPointerCancel);
    canvasEl.addEventListener("touchstart", onTouchStart, { passive: false });
    canvasEl.addEventListener("touchmove", onTouchMove, { passive: false });
    canvasEl.addEventListener("gesturestart", onSafariGesturePrevent, { passive: false });
    canvasEl.addEventListener("gesturechange", onSafariGesturePrevent, { passive: false });
    viewportEl.addEventListener("wheel", onWheelZoom, { passive: false });
    window.addEventListener("touchend", onTouchEndWindow, { passive: true });
    window.addEventListener("touchcancel", onTouchEndWindow, { passive: true });

    // Wire Toolbar Controls
    const toolbarEl = document.getElementById("wbToolbar");
    if (toolbarEl) {
      // Colors
      toolbarEl.querySelectorAll("[data-wb-color]").forEach(btn => {
        btn.addEventListener("click", () => {
          prefs.color = btn.getAttribute("data-wb-color");
          if (prefs.tool === "eraser") prefs.tool = "pen";
          savePrefs();
          toolbarEl.querySelectorAll("[data-wb-color]").forEach(b => b.classList.toggle("active", b === btn));
          toolbarEl.querySelectorAll("[data-wb-tool]").forEach(b => b.classList.toggle("active", b.getAttribute("data-wb-tool") === prefs.tool));
        });
      });

      // Tools (Pen / Highlighter / Eraser)
      toolbarEl.querySelectorAll("[data-wb-tool]").forEach(btn => {
        btn.addEventListener("click", () => {
          prefs.tool = btn.getAttribute("data-wb-tool");
          savePrefs();
          toolbarEl.querySelectorAll("[data-wb-tool]").forEach(b => b.classList.toggle("active", b === btn));
        });
      });

      // Width Slider
      const widthSlider = document.getElementById("wbWidthSlider");
      const widthVal = document.getElementById("wbWidthVal");
      if (widthSlider) {
        widthSlider.addEventListener("input", () => {
          prefs.penWidth = Number(widthSlider.value) || 3;
          if (widthVal) widthVal.textContent = `${prefs.penWidth}px`;
          savePrefs();
        });
      }

      // Backdrop Opacity Slider (0% .. 95%)
      const bdSlider = document.getElementById("wbBackdropSlider");
      const bdVal = document.getElementById("wbBackdropVal");
      if (bdSlider) {
        bdSlider.addEventListener("input", () => {
          prefs.backdropPct = Number(bdSlider.value) || 0;
          if (bdVal) bdVal.textContent = `${prefs.backdropPct}%`;
          applyBackdropStyle();
          savePrefs();
        });
      }

      // Apple Pencil Only Toggle
      const btnPencil = document.getElementById("wbBtnPencilOnly");
      if (btnPencil) {
        btnPencil.addEventListener("click", () => {
          prefs.pencilOnly = !prefs.pencilOnly;
          btnPencil.classList.toggle("active", prefs.pencilOnly);
          savePrefs();
          if (onToast) {
            onToast(prefs.pencilOnly
              ? "تم تفعيل وضع قلم الآيباد فقط (تجاهل لمس اليد) ✒️"
              : "تم إيقاف وضع قلم الآيباد — الرسم متاح باللمس والماوس والقلم");
          }
        });
      }

      // Undo
      const btnUndo = document.getElementById("wbBtnUndo");
      if (btnUndo) {
        btnUndo.addEventListener("click", () => {
          if (rec.strokes.length === 0) return;
          const popped = rec.strokes.pop();
          redoStacks[qid].push(popped);
          persistQuestionStrokes(qid);
          redrawAll();
          updateToolbarButtons();
        });
      }

      // Redo
      const btnRedo = document.getElementById("wbBtnRedo");
      if (btnRedo) {
        btnRedo.addEventListener("click", () => {
          if (!redoStacks[qid] || redoStacks[qid].length === 0) return;
          const restored = redoStacks[qid].pop();
          rec.strokes.push(restored);
          persistQuestionStrokes(qid);
          redrawAll();
          updateToolbarButtons();
        });
      }

      // Expand Extra Scratch Space
      const btnExpand = document.getElementById("wbBtnExpand");
      if (btnExpand) {
        btnExpand.addEventListener("click", () => {
          rec.extraHeight = Math.min(900, (rec.extraHeight || 90) + 180);
          persistQuestionStrokes(qid);
          resizeAndRedraw();
          if (onToast) onToast("تمت إضافة مساحة حل إضافية أسفل السؤال 📐");
        });
      }

      // Clear Board (reversible via Undo if we push snapshot or clear cleanly)
      const btnClear = document.getElementById("wbBtnClear");
      if (btnClear) {
        btnClear.addEventListener("click", () => {
          if (rec.strokes.length === 0) return;
          // Push all cleared strokes onto redo stack in reverse so Undo/Redo still works if needed
          while (rec.strokes.length > 0) {
            redoStacks[qid].push(rec.strokes.pop());
          }
          rec.extraHeight = 0;
          persistQuestionStrokes(qid);
          resizeAndRedraw();
          updateToolbarButtons();
          if (onToast) onToast("تم مسح السبورة (يمكنك استعادتها بزر التراجع ↪)");
        });
      }

      // Download PNG Snapshot
      const btnDownload = document.getElementById("wbBtnDownload");
      if (btnDownload) {
        btnDownload.addEventListener("click", () => {
          exportWhiteboardPng(qid, logicalW, logicalH, rec.strokes, onToast);
        });
      }

      // Close Whiteboard
      const btnClose = document.getElementById("wbBtnClose");
      if (btnClose) {
        btnClose.addEventListener("click", () => {
          zoomScale = 1;
          panX = 0;
          panY = 0;
          stageEl.style.transform = "";
          if (typeof onClose === "function") onClose();
        });
      }

      // Zoom Out / Reset 100% / Zoom In buttons
      const btnZoomOut = document.getElementById("wbBtnZoomOut");
      if (btnZoomOut) {
        btnZoomOut.addEventListener("click", () => zoomAroundViewportPoint(zoomScale - 0.25));
      }
      const btnZoomIn = document.getElementById("wbBtnZoomIn");
      if (btnZoomIn) {
        btnZoomIn.addEventListener("click", () => zoomAroundViewportPoint(zoomScale + 0.25));
      }
      const btnResetZoom = document.getElementById("wbBtnResetZoom");
      if (btnResetZoom) {
        btnResetZoom.addEventListener("click", () => {
          zoomScale = 1;
          panX = 0;
          panY = 0;
          applyZoomTransform();
          resizeAndRedraw();
        });
      }

      // M9: AI Vision Whiteboard Grader button
      const btnVision = document.getElementById("wbBtnVisionGrade");
      if (btnVision) {
        btnVision.addEventListener("click", () => {
          if (rec.strokes.length === 0) {
            if (onToast) onToast("اكتب خطوات حلك على السبورة أولاً ثم اضغط لتصحيحها بالـ AI ✏️");
            return;
          }
          if (window.CHEM101_AI && typeof window.CHEM101_AI.gradeWhiteboardSnapshot === "function") {
            const snap = captureVisionSnapshotBase64(qid, logicalW, logicalH, rec.strokes);
            window.CHEM101_AI.gradeWhiteboardSnapshot(snap);
          }
        });
      }
    }

    // Keyboard shortcuts Ctrl+Z / Ctrl+Y while whiteboard is open
    function onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (rec.strokes.length > 0) {
          e.preventDefault();
          redoStacks[qid].push(rec.strokes.pop());
          persistQuestionStrokes(qid);
          redrawAll();
          updateToolbarButtons();
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        if (redoStacks[qid] && redoStacks[qid].length > 0) {
          e.preventDefault();
          rec.strokes.push(redoStacks[qid].pop());
          persistQuestionStrokes(qid);
          redrawAll();
          updateToolbarButtons();
        }
      } else if (e.key === "Escape") {
        if (typeof onClose === "function") onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);

    activeController = {
      redraw: () => {
        applyBackdropStyle();
        redrawAll();
      },
      getZoomState: () => ({ zoomScale: round2(zoomScale), panX, panY }),
      destroy: () => {
        if (ro) ro.disconnect();
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("touchend", onTouchEndWindow);
        window.removeEventListener("touchcancel", onTouchEndWindow);
        canvasEl.removeEventListener("pointerdown", onPointerDown);
        canvasEl.removeEventListener("pointermove", onPointerMove);
        canvasEl.removeEventListener("pointerup", finishPointer);
        canvasEl.removeEventListener("pointercancel", onPointerCancel);
        canvasEl.removeEventListener("touchstart", onTouchStart);
        canvasEl.removeEventListener("touchmove", onTouchMove);
        canvasEl.removeEventListener("gesturestart", onSafariGesturePrevent);
        canvasEl.removeEventListener("gesturechange", onSafariGesturePrevent);
        viewportEl.removeEventListener("wheel", onWheelZoom);
      }
    };
    return activeController;
  }

  /**
   * Exports a high-DPI PNG image of the student's drawn strokes with a clean themed header & grid.
   */
  function exportWhiteboardPng(qid, w, h, strokes, onToast) {
    try {
      const scale = 2;
      const headerH = 44;
      const out = document.createElement("canvas");
      out.width = w * scale;
      out.height = (h + headerH) * scale;
      const octx = out.getContext("2d");
      const theme = document.documentElement.getAttribute("data-theme") || "dark";
      const isLight = theme === "light";

      // Background
      octx.scale(scale, scale);
      octx.fillStyle = isLight ? "#f8fafc" : "#0b0f17";
      octx.fillRect(0, 0, w, h + headerH);

      // Subtle dot grid
      octx.fillStyle = isLight ? "rgba(15,23,42,0.08)" : "rgba(148,163,184,0.12)";
      for (let gx = 20; gx < w; gx += 24) {
        for (let gy = headerH + 20; gy < h + headerH; gy += 24) {
          octx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      // Header bar
      octx.fillStyle = isLight ? "#e2e8f0" : "#151c2c";
      octx.fillRect(0, 0, w, headerH);
      octx.fillStyle = isLight ? "#0284c7" : "#38bdf8";
      octx.font = "bold 14px Inter, monospace";
      octx.fillText(`CHEM 101 Smart Whiteboard — ${qid}`, 16, 27);

      // Render strokes onto separate layer so destination-out eraser only affects ink!
      const inkCanvas = document.createElement("canvas");
      inkCanvas.width = w * scale;
      inkCanvas.height = h * scale;
      const ictx = inkCanvas.getContext("2d");
      ictx.scale(scale, scale);
      for (let i = 0; i < strokes.length; i++) {
        drawVectorStroke(ictx, strokes[i], w, theme);
      }

      octx.drawImage(inkCanvas, 0, headerH, w, h);

      const url = out.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `chem101_solution_${qid}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (onToast) onToast("تم حفظ رسمة الحل كصورة PNG ⬇");
    } catch (e) {
      if (onToast) onToast("تعذّر تصدير الصورة في هذا المتصفح");
    }
  }

  /**
   * Captures a clean, high-contrast PNG base64 string of the student's handwritten strokes
   * for Gemini Vision M9 step-by-step grading.
   */
  function captureVisionSnapshotBase64(qid, w, h, strokes) {
    try {
      const width = Math.max(480, w || 680);
      const height = Math.max(320, h || 420);
      const S = Math.min(1.5, 760 / width);
      const out = document.createElement("canvas");
      out.width = Math.round(width * S);
      out.height = Math.round(height * S);
      const octx = out.getContext("2d");
      octx.scale(S, S);
      octx.fillStyle = "#ffffff";
      octx.fillRect(0, 0, width, height);

      const inkCanvas = document.createElement("canvas");
      inkCanvas.width = Math.round(width * S);
      inkCanvas.height = Math.round(height * S);
      const ictx = inkCanvas.getContext("2d");
      ictx.scale(S, S);
      const list = strokes || (memoryStore[qid] ? memoryStore[qid].strokes : []);
      for (let i = 0; i < list.length; i++) {
        drawVectorStroke(ictx, list[i], width, "light");
      }
      octx.drawImage(inkCanvas, 0, 0, width, height);
      const dataUrl = out.toDataURL("image/jpeg", 0.8);
      return dataUrl.replace(/^data:image\/jpeg;base64,/, "");
    } catch (e) {
      return null;
    }
  }

  window.CHEM101_WB = {
    hasDrawing,
    getStrokeCount,
    getQuestionRecord,
    renderToolbarHtml,
    mount,
    unmountActive,
    getZoomState: () => (activeController && typeof activeController.getZoomState === "function") ? activeController.getZoomState() : null,
    captureVisionSnapshotBase64,
    refreshTheme: () => {
      if (activeController && typeof activeController.redraw === "function") {
        activeController.redraw();
      }
    },
    onHydrate: (fn) => { onHydrateCallback = fn; },
    exportAllVectors: () => {
      const out = {};
      Object.keys(memoryStore).forEach(qid => {
        if (memoryStore[qid] && memoryStore[qid].strokes && memoryStore[qid].strokes.length > 0) {
          out[qid] = memoryStore[qid];
        }
      });
      return out;
    },
    importAllVectors: (map) => {
      if (!map || typeof map !== "object") return;
      Object.keys(map).forEach(qid => {
        if (map[qid] && Array.isArray(map[qid].strokes)) {
          memoryStore[qid] = map[qid];
          persistQuestionStrokes(qid);
        }
      });
    }
  };
})();
