/**
 * CHEM 101 Super-Platform — Live AI Chemistry Tutor: "هايزنبيرج 🤖"
 * - Real Gemini API (gemini-3.5-flash + automatic fallback) with SSE Streaming
 * - Full Markdown + KaTeX + mhchem (\ce{...}) + DOMPurify + Strict RTL/LTR Math Isolation
 * - Dual Connection Architecture:
 *   1) Secure Serverless Proxy URL (for Friends / Public Visitors — zero exposed API key!)
 *   2) Direct Personal API Key in owner's local browser storage (via Admin Panel)
 * - M3 (Twin Question Generator), M7 (Pin AI Explanation), M8 (Arabic Voice Input), M9 (Vision Whiteboard Grader)
 */
(function () {
  "use strict";

  const AI_CFG_LS_KEY = "chem101_ai_config_v1";
  const DEFAULT_PUBLIC_PROXY_URL = window.CHEM101_DEFAULT_AI_PROXY || "";

  let aiConfig = {
    enabled: true,
    mode: "auto",
    proxyUrl: DEFAULT_PUBLIC_PROXY_URL,
    apiKey: "",
    model: "gemini-3.5-flash"
  };

  try {
    const raw = window.localStorage.getItem(AI_CFG_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (parsed.model === "gemini-2.5-flash") parsed.model = "gemini-3.5-flash";
        aiConfig = Object.assign({}, aiConfig, parsed);
        if (!aiConfig.proxyUrl && DEFAULT_PUBLIC_PROXY_URL) {
          aiConfig.proxyUrl = DEFAULT_PUBLIC_PROXY_URL;
        }
      }
    }
  } catch (e) {}

  function saveAiConfig(patch) {
    aiConfig = Object.assign({}, aiConfig, patch || {});
    try {
      window.localStorage.setItem(AI_CFG_LS_KEY, JSON.stringify(aiConfig));
    } catch (e) {}
    return aiConfig;
  }

  function getAiConfig() {
    if (!aiConfig.proxyUrl && window.CHEM101_DEFAULT_AI_PROXY) {
      aiConfig.proxyUrl = window.CHEM101_DEFAULT_AI_PROXY;
    }
    return Object.assign({}, aiConfig);
  }

  function resolveEndpoint(cfg, stream, overrideModel) {
    const c = cfg || getAiConfig();
    const rawM = overrideModel || c.model || "gemini-3.5-flash";
    const model = (rawM === "gemini-2.5-flash" ? "gemini-3.5-flash" : rawM).trim();
    const hasKey = !!(c.apiKey && c.apiKey.trim().length > 10);
    const hasProxy = !!(c.proxyUrl && c.proxyUrl.trim().startsWith("http"));

    if (c.mode === "direct" && hasKey) {
      const action = stream ? "streamGenerateContent?alt=sse&" : "generateContent?";
      return {
        ok: true,
        via: "direct",
        model,
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}key=${encodeURIComponent(c.apiKey.trim())}`
      };
    }
    if (c.mode === "proxy" && hasProxy) {
      const base = c.proxyUrl.trim().replace(/\/+$/, "");
      return {
        ok: true,
        via: "proxy",
        model,
        url: `${base}${stream ? "/stream" : "/generate"}?model=${encodeURIComponent(model)}`
      };
    }
    if (hasKey) {
      const action = stream ? "streamGenerateContent?alt=sse&" : "generateContent?";
      return {
        ok: true,
        via: "direct",
        model,
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}key=${encodeURIComponent(c.apiKey.trim())}`
      };
    }
    if (hasProxy) {
      const base = c.proxyUrl.trim().replace(/\/+$/, "");
      return {
        ok: true,
        via: "proxy",
        model,
        url: `${base}${stream ? "/stream" : "/generate"}?model=${encodeURIComponent(model)}`
      };
    }
    return { ok: false, reason: "missing_credentials" };
  }

  let contextProvider = () => null;
  let pinExplanationCallback = null;
  let onToastCallback = null;

  function buildSystemInstruction() {
    const ctx = typeof contextProvider === "function" ? contextProvider() : null;
    let base = `أنت "هايزنبيرج 🤖"، المعلّم الخصوصي الذكي والودود لمقرر الكيمياء العامة (CHEM 101).
قواعد التنسيق الإلزامية ليكون شرحك مريحاً وجميلاً للعين:
1. اشرح بعربية واضحة ومنظمة باستخدام عناوين قصيرة (###) ونقاط مرتبة، ولا تكثر من الفواصل الأفقية (---).
2. اكتب كل معادلة كيميائية أو رياضية أو رمز مثل ΔH بصيغة LaTeX سليمة:
   - للمعادلة داخل السطر: أحطها بعلامتي دولار مفردة هكذا $ ... $ مع ترك مسافة قبل وبعد علامة $ عند وجود نص عربي (مثال: قيمة $\\Delta H^\\circ$ تساوي $-114\\text{ kJ}$).
   - للمعادلة في سطر مستقل: ضعها في سطر خاص محاطة بـ $$ ... $$ (ويمكنك استخدام \\ce{2NO(g) + O2(g) -> 2NO2(g)} أو \\text{...}).
   - لا تكتب أوامر LaTeX خام مثل \\text أو \\rightarrow أو \\Delta خارج علامات $ أبداً.
3. للصيغ الكيميائية البسيطة وسط الكلام، اكتبها إما بأسس سفلية مقروءة (مثل H₂O و CO₂) أو داخل $ مثل $\\ce{H2O}$.
4. إذا طلب الطالب تلميحاً أو الوضع السقراطي، لا تحرق الجواب النهائي بل قُده بسؤال ذكي خطوة بخطوة. يمكنك أيضاً الدردشة الحرة مع الطالب بكل ود.`;

    if (ctx && ctx.question) {
      const q = ctx.question;
      const optsText = (q.options || []).map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join(" | ");
      const corrLtr = String.fromCharCode(65 + (q.answer || 0));
      const chosenTxt = ctx.selectedOpt !== null && ctx.selectedOpt !== undefined
        ? `${String.fromCharCode(65 + ctx.selectedOpt)}) ${q.options[ctx.selectedOpt]} (${ctx.selectedOpt === q.answer ? "إجابة صحيحة" : "إجابة خاطئة"})`
        : "لم يختر إجابة بعد";

      base += `\n\n[السؤال المفتوح أمام الطالب الآن على الشاشة]:
- المعرّف: ${q.id} (الشابتر ${q.chapter})
- نص السؤال: ${q.question}
- الخيارات: ${optsText}
- الخيار الصحيح المعتمد: ${corrLtr}) ${q.options[q.answer]}
- اختيار الطالب الحالي: ${chosenTxt}
- الشرح العربي المرجعي في البنك: ${q.explanation_ar || ""}`;
    }
    return base;
  }

  // =========================================================================
  // MARKDOWN + KATEX (MHCHEM) + DOMPURIFY + STREAMING + RTL/LTR ISOLATION
  // =========================================================================
  function escapeHtmlBasic(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function humanizeTexFallback(tex) {
    let s = escapeHtmlBasic(tex);
    s = s
      .replace(/\\ce\{([^{}]*)\}/g, "$1")
      .replace(/\\text\{([^{}]*)\}/g, "$1")
      .replace(/\\mathrm\{([^{}]*)\}/g, "$1")
      .replace(/\\Delta\b/g, "Δ")
      .replace(/\\longrightarrow|\\rightarrow|->/g, " → ")
      .replace(/\\rightleftharpoons|<=>/g, " ⇌ ")
      .replace(/\\leftarrow/g, " ← ")
      .replace(/\\times/g, " × ")
      .replace(/\\cdot/g, "·")
      .replace(/\\approx/g, " ≈ ")
      .replace(/\\pm/g, "±")
      .replace(/\^\\circ|\^\{\\circ\}/g, "°")
      .replace(/_\{([^{}]+)\}/g, "<sub>$1</sub>")
      .replace(/_([0-9a-zA-Z]+)/g, "<sub>$1</sub>")
      .replace(/\^\{([^{}]+)\}/g, "<sup>$1</sup>")
      .replace(/\^([0-9+-]+)/g, "<sup>$1</sup>")
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
      .replace(/\\[a-zA-Z]+/g, "");
    return s;
  }

  function renderKatexSafe(tex, displayMode) {
    const cleanTex = String(tex || "").trim();
    if (!cleanTex) return "";
    if (window.katex && typeof window.katex.renderToString === "function") {
      try {
        return window.katex.renderToString(cleanTex, {
          displayMode: !!displayMode,
          throwOnError: false,
          strict: false,
          trust: false
        });
      } catch (e) {
        return humanizeTexFallback(cleanTex);
      }
    }
    return humanizeTexFallback(cleanTex);
  }

  /**
   * Handles trailing incomplete $... or $$... during live SSE streaming so raw LaTeX
   * commands never flash on screen while tokens are arriving.
   */
  function guardStreamingIncompleteMath(src) {
    let text = src;
    let hasTrailingPendingMath = false;

    // 1) Check unclosed $$ block
    const dblMatches = text.match(/\$\$/g);
    if (dblMatches && dblMatches.length % 2 === 1) {
      const lastDbl = text.lastIndexOf("$$");
      text = text.slice(0, lastDbl);
      hasTrailingPendingMath = true;
      return { text, hasTrailingPendingMath };
    }

    // 2) Check unclosed \[ block
    const openBrk = text.lastIndexOf("\\[");
    const closeBrk = text.lastIndexOf("\\]");
    if (openBrk !== -1 && openBrk > closeBrk) {
      text = text.slice(0, openBrk);
      hasTrailingPendingMath = true;
      return { text, hasTrailingPendingMath };
    }

    // 3) Check unclosed inline $ on the final line
    const lastNl = text.lastIndexOf("\n");
    const tailLine = text.slice(lastNl + 1);
    const singleDollars = tailLine.replace(/\$\$/g, "").match(/\$/g);
    if (singleDollars && singleDollars.length % 2 === 1) {
      const lastDollarInFull = text.lastIndexOf("$");
      text = text.slice(0, lastDollarInFull);
      hasTrailingPendingMath = true;
    }

    return { text, hasTrailingPendingMath };
  }

  function applyPlainChemFallbacksOutsideTags(html) {
    const parts = String(html || "").split(/(<[^>]+>)/g);
    let skipDepth = 0;
    return parts.map(part => {
      if (part.startsWith("<")) {
        if (/^<(span|div|code|pre)\b[^>]*(?:katex|math-inline|math-block|mono)/i.test(part)) {
          skipDepth++;
        } else if (/^<\/(span|div|code|pre)>/i.test(part) && skipDepth > 0) {
          skipDepth = Math.max(0, skipDepth - 1);
        }
        return part;
      }
      if (skipDepth > 0) return part;
      // Convert any leftover raw LaTeX tokens or H_2O subscript patterns in plain prose
      let s = part
        .replace(/\\longrightarrow|\\rightarrow/g, "→")
        .replace(/\\rightleftharpoons/g, "⇌")
        .replace(/\\leftarrow/g, "←")
        .replace(/\\Delta\b/g, "Δ")
        .replace(/\\times\b/g, "×")
        .replace(/\\cdot\b/g, "·")
        .replace(/\\approx\b/g, "≈")
        .replace(/\\text\{([^{}]+)\}/g, "$1")
        .replace(/\b([A-Z][a-z]?)_(\d+)\b/g, '<span dir="ltr" class="chem-ltr">$1<sub>$2</sub></span>');
      return s;
    }).join("");
  }

  function formatAiMessageHtml(rawText, isStreamingNow) {
    let input = String(rawText || "");
    if (!input.trim()) return "";

    let pendingMathBadge = "";
    if (isStreamingNow) {
      const guarded = guardStreamingIncompleteMath(input);
      input = guarded.text;
      if (guarded.hasTrailingPendingMath) {
        pendingMathBadge = ` <span dir="ltr" class="math-streaming-pill">⚗️ ...</span>`;
      }
    }

    const codeSlots = [];
    const mathSlots = [];

    // 1. Protect fenced code blocks & inline code spans (zero underscores in placeholder tokens!)
    input = input.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeSlots.length;
      codeSlots.push(`<pre class="mono hz-code-block" dir="ltr"><code>${escapeHtmlBasic(code.trim())}</code></pre>`);
      return `@@CODEBLOCK${idx}END@@`;
    });
    input = input.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = codeSlots.length;
      codeSlots.push(`<code class="mono chem-ltr hz-inline-code" dir="ltr">${escapeHtmlBasic(code)}</code>`);
      return `@@CODEINLINE${idx}END@@`;
    });

    // 2. Extract Display Math: $$...$$ and \[...\]
    input = input.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
      const idx = mathSlots.length;
      mathSlots.push({ display: true, tex });
      return `\n\n@@MATHBLOCK${idx}END@@\n\n`;
    });
    input = input.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => {
      const idx = mathSlots.length;
      mathSlots.push({ display: true, tex });
      return `\n\n@@MATHBLOCK${idx}END@@\n\n`;
    });

    // 3. Extract Inline Math: $...$ and \(...\)
    input = input.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => {
      const idx = mathSlots.length;
      mathSlots.push({ display: false, tex });
      return `@@MATHINLINE${idx}END@@`;
    });
    input = input.replace(/\$([^\n$]+?)\$/g, (_, tex) => {
      const idx = mathSlots.length;
      mathSlots.push({ display: false, tex });
      return `@@MATHINLINE${idx}END@@`;
    });

    // 4. Catch bare \ce{...} if the model ever forgot $ delimiters around \ce{...}
    input = input.replace(/\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (full) => {
      const idx = mathSlots.length;
      mathSlots.push({ display: false, tex: full });
      return `@@MATHINLINE${idx}END@@`;
    });

    // 5. Parse Markdown -> Clean Sanitized HTML
    let html = "";
    if (window.marked && typeof window.marked.parse === "function") {
      try {
        html = window.marked.parse(input, { breaks: true, gfm: true });
      } catch (e) {
        html = escapeHtmlBasic(input).replace(/\n/g, "<br/>");
      }
    } else {
      html = escapeHtmlBasic(input)
        .replace(/^###\s+(.+)$/gm, "<h3>$1</h3>")
        .replace(/^##\s+(.+)$/gm, "<h2>$1</h2>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\n/g, "<br/>");
    }

    if (window.DOMPurify && typeof window.DOMPurify.sanitize === "function") {
      html = window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
    }

    // 6. Reinject Code Blocks
    html = html.replace(/@@CODEBLOCK(\d+)END@@/g, (_, i) => codeSlots[Number(i)] || "");
    html = html.replace(/@@CODEINLINE(\d+)END@@/g, (_, i) => codeSlots[Number(i)] || "");

    // 7. Reinject KaTeX Equations Strictly Isolated in dir="ltr" Containers
    html = html.replace(/(?:<p>\s*)?@@MATHBLOCK(\d+)END@@(?:\s*<\/p>)?/g, (_, i) => {
      const slot = mathSlots[Number(i)];
      if (!slot) return "";
      return `<div dir="ltr" class="math-block">${renderKatexSafe(slot.tex, true)}</div>`;
    });
    html = html.replace(/@@MATHINLINE(\d+)END@@/g, (_, i) => {
      const slot = mathSlots[Number(i)];
      if (!slot) return "";
      return `<span dir="ltr" class="math-inline">${renderKatexSafe(slot.tex, false)}</span>`;
    });

    // 8. Final prose fallback for any stray arrows / plain formulas
    html = applyPlainChemFallbacksOutsideTags(html);

    return html + pendingMathBadge;
  }

  // Chat UI & Conversation History
  let drawerEl = null;
  let isOpen = false;
  let isStreaming = false;
  let abortCtrl = null;
  const chatHistory = [];

  function ensureDrawerDom() {
    if (drawerEl) return drawerEl;
    const ICONS = window.CHEM101_ICONS;
    const botSvg = ICONS ? ICONS.svg("bot", 19) : "🤖";
    const micSvg = ICONS ? ICONS.svg("mic", 17) : "🎙";
    const sendSvg = ICONS ? ICONS.svg("send", 15) : "←";

    // Floating Liquid Glass Action Capsule: "هايزنبيرج"
    const fab = document.createElement("button");
    fab.type = "button";
    fab.id = "heisenbergFab";
    fab.className = "heisenberg-fab liquid-glass liquid-capsule";
    fab.innerHTML = `<span class="liquid-glass-icon tone-cyan" style="width:30px;height:30px;border-radius:9999px;">${botSvg}</span><span>هايزنبيرج</span>`;
    fab.addEventListener("click", () => toggleDrawer());
    document.body.appendChild(fab);

    const wrap = document.createElement("section");
    wrap.id = "heisenbergDrawer";
    wrap.className = "heisenberg-drawer";
    wrap.setAttribute("aria-label", "هايزنبيرج — وكيل الذكاء الاصطناعي للكيمياء");
    wrap.innerHTML = `
      <div class="hz-header liquid-glass">
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="liquid-glass-icon tone-cyan">${botSvg}</div>
          <div>
            <div style="font-weight:700;font-size:14.5px;">هايزنبيرج — المعلّم الذكي</div>
            <div style="font-size:11px;color:var(--text-muted);" id="hzSubStatus">مدعوم بـ Gemini 3.5 Flash • معادلات كيميائية حية</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm liquid-glass" id="hzClearBtn" title="مسح المحادثة" style="padding:4px 10px;font-size:12px;border-radius:9999px;">مسح</button>
          <button type="button" class="btn btn-sm liquid-glass" id="hzCloseBtn" title="إغلاق" style="padding:4px 10px;font-size:12px;border-radius:9999px;">✕</button>
        </div>
      </div>

      <div class="hz-chips">
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="simple">اشرح لي ببساطة 💡</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="why_wrong">ليش جوابي غلط؟ 🧐</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="socratic">الوضع السقراطي 🧠</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="twin">مغيّر الأرقام 🎲</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="vision">صحّح السبورة 👁</button>
      </div>

      <div class="hz-messages" id="hzMessages">
        <div class="hz-msg ai">
          <div class="hz-markdown">
            أهلاً بك! أنا <strong>هايزنبيرج</strong> معلّمك الذكي في <span dir="ltr" class="chem-ltr"><strong>CHEM 101</strong></span>.<br/>
            أشرح لك أي سؤال أو معادلة كيميائية مثل <span dir="ltr" class="math-inline">${renderKatexSafe("\\ce{2NO(g) + O2(g) -> 2NO2(g)}", false)}</span> خطوة بخطوة، وأصحح خط يدك على السبورة أو ندردش في أي فكرة علمية بحرية!
          </div>
        </div>
      </div>

      <div class="hz-input-bar liquid-glass">
        <button type="button" class="hz-mic-btn liquid-glass-icon" id="hzMicBtn" title="اسأل هايزنبيرج بصوتك (العربية — M8)">${micSvg}</button>
        <input type="text" class="input" id="hzTextInput" placeholder="اسأل هايزنبيرج أي معادلة أو مسألة..." style="flex:1;font-size:13.5px;border-radius:9999px;" autocomplete="off" />
        <button type="button" class="btn btn-primary btn-sm" id="hzSendBtn" style="min-width:68px;border-radius:9999px;gap:5px;"><span>إرسال</span>${sendSvg}</button>
      </div>
    `;
    document.body.appendChild(wrap);
    drawerEl = wrap;

    document.getElementById("hzCloseBtn").addEventListener("click", () => toggleDrawer(false));
    document.getElementById("hzClearBtn").addEventListener("click", () => {
      chatHistory.length = 0;
      const box = document.getElementById("hzMessages");
      box.innerHTML = `<div class="hz-msg ai"><div class="hz-markdown">تم بدء محادثة جديدة ✨ تفضل بسؤالك!</div></div>`;
    });

    const inputEl = document.getElementById("hzTextInput");
    const sendBtn = document.getElementById("hzSendBtn");

    function submitCurrentInput() {
      const txt = inputEl.value.trim();
      if (!txt || isStreaming) return;
      inputEl.value = "";
      sendUserPrompt(txt);
    }

    sendBtn.addEventListener("click", submitCurrentInput);
    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitCurrentInput();
      }
    });

    wrap.querySelectorAll("[data-hz-quick]").forEach(chip => {
      chip.addEventListener("click", () => {
        const kind = chip.getAttribute("data-hz-quick");
        if (kind === "simple") {
          sendUserPrompt("اشرح لي فكرة هذا السؤال المفتوح أمامي ببساطة وخطوة بخطوة كأني أسمعها لأول مرة.");
        } else if (kind === "why_wrong") {
          sendUserPrompt("وضح لي لماذا قد يخطئ الطالب في هذا السؤال (أو لماذا اختياري الحالي خاطئ إن وجد) وكيف أتجنب الفخ في الاختبار.");
        } else if (kind === "socratic") {
          sendUserPrompt("فعّل الوضع السقراطي معي في هذا السؤال: لا تعطني الجواب النهائي، بل اسألني سؤالاً بسيطاً يقودني للخطوة الأولى فقط!");
        } else if (kind === "twin") {
          sendUserPrompt("ولّد لي مسألة تدريبية مشابهة تماماً لهذا السؤال ولكن بأرقام جديدة و4 خيارات، ثم ضع الحل النهائي في آخر سطر لأختبر فهمي!");
        } else if (kind === "vision") {
          const ctx = contextProvider();
          if (!ctx || !ctx.question || !window.CHEM101_WB || !window.CHEM101_WB.hasDrawing(ctx.question.id)) {
            appendSystemNotice("✏️ افتح «سبورة الحل» فوق السؤال واكتب خطوات حلك أولاً، ثم اضغط «صحّح السبورة 👁» ليقرأ هايزنبيرج خط يدك!");
            return;
          }
          const b64 = window.CHEM101_WB.captureVisionSnapshotBase64(ctx.question.id);
          gradeWhiteboardSnapshot(b64);
        }
      });
    });

    setupVoiceRecognition(document.getElementById("hzMicBtn"), inputEl);
    return wrap;
  }

  function setupVoiceRecognition(micBtn, inputEl) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      micBtn.addEventListener("click", () => {
        if (onToastCallback) onToastCallback("المتصفح الحالي لا يدعم الإملاء الصوتي المباشر (جرب Safari أو Chrome)");
      });
      return;
    }
    let rec = null;
    let listening = false;

    micBtn.addEventListener("click", () => {
      if (listening && rec) {
        rec.stop();
        return;
      }
      try {
        rec = new SR();
        rec.lang = "ar-SA";
        rec.interimResults = true;
        rec.continuous = false;
        listening = true;
        micBtn.classList.add("listening");
        if (onToastCallback) onToastCallback("🎙 تفضل بالتحدث بالعربية... هايزنبيرج يستمع إليك");

        rec.onresult = (ev) => {
          let transcript = "";
          for (let i = 0; i < ev.results.length; i++) {
            transcript += ev.results[i][0].transcript;
          }
          inputEl.value = transcript;
        };
        rec.onend = () => {
          listening = false;
          micBtn.classList.remove("listening");
          if (inputEl.value.trim() && !isStreaming) {
            const finalSpoken = inputEl.value.trim();
            inputEl.value = "";
            sendUserPrompt(finalSpoken);
          }
        };
        rec.onerror = () => {
          listening = false;
          micBtn.classList.remove("listening");
        };
        rec.start();
      } catch (e) {
        listening = false;
        micBtn.classList.remove("listening");
      }
    });
  }

  function toggleDrawer(force) {
    ensureDrawerDom();
    isOpen = typeof force === "boolean" ? force : !isOpen;
    drawerEl.classList.toggle("open", isOpen);
    if (isOpen) {
      const inp = document.getElementById("hzTextInput");
      if (inp && window.innerWidth > 768) setTimeout(() => inp.focus(), 80);
    }
  }

  function appendSystemNotice(msgHtml) {
    ensureDrawerDom();
    const box = document.getElementById("hzMessages");
    const div = document.createElement("div");
    div.className = "hz-msg ai";
    div.style.borderColor = "var(--amber-border)";
    div.innerHTML = `<div class="hz-markdown">${msgHtml}</div>`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  async function sendUserPrompt(userText, imageBase64Png) {
    ensureDrawerDom();
    if (!isOpen) toggleDrawer(true);

    const cfg = getAiConfig();
    if (cfg.enabled === false) {
      appendSystemNotice("🔒 تم إيقاف وكيل الذكاء الاصطناعي مؤقتاً من لوحة الأدمن.");
      return;
    }

    const endpoint = resolveEndpoint(cfg, true);
    if (!endpoint.ok) {
      appendSystemNotice(
        `⚠️ <strong>لم يتم ربط مفتاح أو وسيط Gemini API بعد:</strong><br/>` +
        `لتفعيل <strong>هايزنبيرج 🤖</strong> بردود حقيقية 100%، افتح <strong>«🔒 لوحة الأدمن»</strong> أسفل الصفحة ثم أدخل <code>Gemini API Key</code> أو رابط الـ <code>Proxy URL</code> واضغط «اختبار الاتصال».`
      );
      return;
    }

    const box = document.getElementById("hzMessages");
    const ctx = contextProvider();
    const currentQid = ctx && ctx.question ? ctx.question.id : null;

    const uDiv = document.createElement("div");
    uDiv.className = "hz-msg user";
    uDiv.innerHTML = `<div class="hz-markdown">${imageBase64Png ? `<div style="font-size:11.5px;color:var(--accent);margin-bottom:4px;">📷 [مرفق: لقطة خط اليد من سبورة الحل]</div>` : ""}${formatAiMessageHtml(userText, false)}</div>`;
    box.appendChild(uDiv);

    const aiDiv = document.createElement("div");
    aiDiv.className = "hz-msg ai";
    aiDiv.innerHTML = `<div class="hz-markdown"><span style="color:var(--text-muted);">هايزنبيرج يفكّر ويكتب الآن... ⏳</span></div>`;
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    const contents = [];
    chatHistory.slice(-10).forEach(turn => {
      contents.push({ role: turn.role, parts: [{ text: turn.text }] });
    });

    const userParts = [];
    if (imageBase64Png) {
      userParts.push({ inline_data: { mime_type: "image/png", data: imageBase64Png } });
    }
    userParts.push({ text: userText });
    contents.push({ role: "user", parts: userParts });

    const payload = {
      system_instruction: { parts: [{ text: buildSystemInstruction() }] },
      contents,
      generationConfig: { temperature: 0.45, maxOutputTokens: 1600 }
    };

    isStreaming = true;
    const sendBtn = document.getElementById("hzSendBtn");
    if (sendBtn) sendBtn.disabled = true;
    abortCtrl = new AbortController();

    let fullReply = "";
    try {
      let resp = await fetch(endpoint.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: abortCtrl.signal
      });

      if ((resp.status === 404 || resp.status === 503 || resp.status === 429) && endpoint.model !== "gemini-3.5-flash-lite") {
        const fbEndpoint = resolveEndpoint(cfg, true, "gemini-3.5-flash-lite");
        if (fbEndpoint.ok) {
          resp = await fetch(fbEndpoint.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: abortCtrl.signal
          });
        }
      }

      if (!resp.ok) {
        let errDetail = `HTTP ${resp.status}`;
        try {
          const errJson = await resp.json();
          errDetail = (errJson.error && (errJson.error.message || errJson.error)) || JSON.stringify(errJson);
        } catch (e) {}
        throw new Error(errDetail);
      }

      const contentType = (resp.headers.get("content-type") || "").toLowerCase();
      if (contentType.includes("text/event-stream") && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";

          for (let line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const dataStr = trimmed.slice(5).trim();
            if (!dataStr || dataStr === "[DONE]") continue;
            try {
              const obj = JSON.parse(dataStr);
              const parts = obj.candidates && obj.candidates[0] && obj.candidates[0].content && obj.candidates[0].content.parts;
              if (Array.isArray(parts)) {
                parts.forEach(p => { if (p.text) fullReply += p.text; });
                aiDiv.innerHTML = `<div class="hz-markdown">${formatAiMessageHtml(fullReply, true)}</div>`;
                box.scrollTop = box.scrollHeight;
              }
            } catch (e) {}
          }
        }
      } else {
        const json = await resp.json();
        const parts = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts;
        if (Array.isArray(parts)) {
          parts.forEach(p => { if (p.text) fullReply += p.text; });
        }
      }

      if (!fullReply.trim()) {
        fullReply = "لم أتمكن من استخراج نص من الاستجابة — حاول إعادة صياغة السؤال.";
      }

      chatHistory.push({ role: "user", text: userText });
      chatHistory.push({ role: "model", text: fullReply });

      let pinBtnHtml = "";
      if (currentQid && pinExplanationCallback) {
        pinBtnHtml = `
          <div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--border);display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-sm liquid-glass hz-pin-btn" style="padding:4px 11px;font-size:11.5px;border-radius:9999px;">
              📌 تثبيت هذا الشرح تحت السؤال (M7)
            </button>
          </div>`;
      }
      aiDiv.innerHTML = `<div class="hz-markdown">${formatAiMessageHtml(fullReply, false)}</div>${pinBtnHtml}`;
      const pinBtn = aiDiv.querySelector(".hz-pin-btn");
      if (pinBtn) {
        pinBtn.addEventListener("click", () => {
          pinExplanationCallback(currentQid, fullReply);
          pinBtn.textContent = "✓ تم التثبيت تحت السؤال 📌";
          pinBtn.disabled = true;
        });
      }
      box.scrollTop = box.scrollHeight;
    } catch (err) {
      aiDiv.style.borderColor = "var(--red-border)";
      aiDiv.innerHTML = `<div class="hz-markdown">⚠️ <strong>تعذّر الاتصال بـ Gemini API:</strong><br/><span class="mono" style="font-size:12px;color:var(--red);">${escapeHtmlBasic(err.message || String(err))}</span><br/><span style="font-size:12px;color:var(--text-muted);">تحقق من المفتاح أو رابط الـ Proxy داخل «لوحة الأدمن 🔒».</span></div>`;
    } finally {
      isStreaming = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  function gradeWhiteboardSnapshot(base64Png) {
    if (!base64Png) {
      if (onToastCallback) onToastCallback("تعذّر التقاط صورة السبورة");
      return;
    }
    toggleDrawer(true);
    sendUserPrompt(
      "انظر إلى صورة خط يدي المرسومة على السبورة لحل هذا السؤال. افحص خطواتي سطراً بسطر: هل القانون والتعويض والوحدات صحيحة؟ إذا كان هناك أي خطأ، حدّد لي في أي خطوة أو سطر بالضبط وقع الخطأ وكيف أصححه.",
      base64Png
    );
  }

  async function generateTwinQuestion(q) {
    const cfg = getAiConfig();
    const endpoint = resolveEndpoint(cfg, false);
    if (!endpoint.ok) {
      return {
        ok: false,
        error: "لتوليد مسألة جديدة بالذكاء الاصطناعي (M3)، يرجى تفعيل مفتاح Gemini أو الـ Proxy من لوحة الأدمن 🔒."
      };
    }

    const prompt = `ولّد مسألة كيميائية تدريبية جديدة باللغة الإنجليزية تحاكي نفس فكرة وقانون السؤال التالي ولكن بأرقام ومعطيات جديدة تماماً (تأكد من دقة الحسابات الرياضية 100%) مع 4 خيارات وشرح عربي موجز للحل:
السؤال الأصلي: ${q.question}
الخيارات الأصلية: ${(q.options || []).join(" | ")}
أرجع النتيجة بصيغة JSON فقط بهذا الشكل الدقيق بدون أي نص إضافي:
{"question":"...","options":["...","...","...","..."],"answer":0,"explanation_ar":"..."}`;

    const reqBody = JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, responseMimeType: "application/json" }
    });

    try {
      let resp = await fetch(endpoint.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: reqBody
      });
      if ((resp.status === 404 || resp.status === 503 || resp.status === 429) && endpoint.model !== "gemini-3.5-flash-lite") {
        const fb = resolveEndpoint(cfg, false, "gemini-3.5-flash-lite");
        if (fb.ok) {
          resp = await fetch(fb.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: reqBody });
        }
      }
      if (!resp.ok) {
        const errTxt = await resp.text();
        throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 140)}`);
      }
      const data = await resp.json();
      const rawTxt = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text;
      const cleanJson = String(rawTxt || "").replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
      const parsed = JSON.parse(cleanJson);
      if (!parsed || !parsed.question || !Array.isArray(parsed.options) || parsed.options.length < 2) {
        throw new Error("تنسيق JSON غير مكتمل من النموذج");
      }
      return { ok: true, twin: parsed };
    } catch (err) {
      return { ok: false, error: err.message || "تعذر توليد السؤال البديل" };
    }
  }

  async function testConnectionNow(overrideCfg) {
    const cfg = Object.assign({}, getAiConfig(), overrideCfg || {});
    const endpoint = resolveEndpoint(cfg, false);
    if (!endpoint.ok) {
      return { ok: false, error: "لم يتم إدخال Gemini API Key أو رابط Proxy URL صالح بعد." };
    }

    const testBody = JSON.stringify({
      contents: [{
        role: "user",
        parts: [{ text: "رد بجملة عربية قصيرة واحدة فقط تؤكد أنك هايزنبيرج مساعد الكيمياء CHEM 101 وتعمل بنجاح." }]
      }],
      generationConfig: { maxOutputTokens: 80, temperature: 0.2 }
    });
    const t0 = performance.now();
    try {
      let usedModel = endpoint.model;
      let resp = await fetch(endpoint.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: testBody
      });
      if ((resp.status === 404 || resp.status === 503 || resp.status === 429) && endpoint.model !== "gemini-3.5-flash-lite") {
        const fb = resolveEndpoint(cfg, false, "gemini-3.5-flash-lite");
        if (fb.ok) {
          usedModel = fb.model;
          resp = await fetch(fb.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: testBody });
        }
      }
      const latencyMs = Math.round(performance.now() - t0);
      if (!resp.ok) {
        let msg = `HTTP ${resp.status}`;
        try {
          const j = await resp.json();
          msg = (j.error && (j.error.message || j.error)) || JSON.stringify(j);
        } catch (e) {}
        return { ok: false, latencyMs, via: endpoint.via, model: usedModel, error: msg };
      }
      const data = await resp.json();
      const reply = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) || "";
      if (!reply.trim()) {
        return { ok: false, latencyMs, via: endpoint.via, model: usedModel, error: "وصلت استجابة فارغة من الخادم" };
      }
      return { ok: true, latencyMs, via: endpoint.via, model: usedModel, reply: reply.trim() };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - t0),
        via: endpoint.via,
        model: endpoint.model,
        error: err.message || "فشل الاتصال بالشبكة"
      };
    }
  }

  window.CHEM101_AI = {
    ensureDrawerDom,
    toggleDrawer,
    sendUserPrompt,
    gradeWhiteboardSnapshot,
    generateTwinQuestion,
    getAiConfig,
    saveAiConfig,
    testConnectionNow,
    renderRichAiHtml: (txt) => formatAiMessageHtml(txt, false),
    setContextProvider: (fn) => { contextProvider = fn; },
    onPinExplanation: (fn) => { pinExplanationCallback = fn; },
    onToast: (fn) => { onToastCallback = fn; }
  };
})();
