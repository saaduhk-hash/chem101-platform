/**
 * CHEM 101 Super-Platform — Heisenberg AI 2.0 ("هايزنبيرج 🤖")
 * - Adaptive Speed Router (< 1ms local classification):
 *   * Fast Lane (?lane=fast): gemini-3.5-flash-lite (zero thinking delay, < 1s first word)
 *   * Deep Lane (?lane=deep): gemini-3.5-flash (thinkingBudget: 1024, maxOutputTokens: 8192)
 * - Zero-Truncation Stream Reader: Proper SSE chunk line buffering + MAX_TOKENS seamless continuation
 * - 5 Harmonious Specialist Agents:
 *   1) ⚡ وكيل الدردشة السريعة (Fast Chat)
 *   2) 🧪 وكيل الشرح الكيميائي (Deep Chemistry Tutor + KaTeX mhchem)
 *   3) 👁 وكيل الرؤية والسبورة (Handwriting Vision Grader)
 *   4) 📄 وكيل الملخصات والـ PDF (ACTION_PDF — Connected RTL Arabic + KaTeX PDF generator)
 *   5) 🎯 وكيل الاختبارات التفاعلية (ACTION_QUIZ — Custom Quiz launcher + Auto Score Feedback)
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

  function resolveEndpoint(cfg, stream, laneOrModelOverride) {
    const c = cfg || getAiConfig();
    const isFast = laneOrModelOverride === "fast";
    const explicitModel = (laneOrModelOverride && laneOrModelOverride !== "fast" && laneOrModelOverride !== "deep")
      ? laneOrModelOverride
      : null;

    const baseModel = (c.model === "gemini-2.5-flash" ? "gemini-3.5-flash" : (c.model || "gemini-3.5-flash")).trim();
    const model = explicitModel || (isFast ? "gemini-3.5-flash-lite" : baseModel);
    const lane = isFast ? "fast" : "deep";

    const hasKey = !!(c.apiKey && c.apiKey.trim().length > 10);
    const hasProxy = !!(c.proxyUrl && c.proxyUrl.trim().startsWith("http"));

    if (c.mode === "direct" && hasKey) {
      const action = stream ? "streamGenerateContent?alt=sse&" : "generateContent?";
      return {
        ok: true,
        via: "direct",
        model,
        lane,
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}key=${encodeURIComponent(c.apiKey.trim())}`
      };
    }
    if (c.mode === "proxy" && hasProxy) {
      const base = c.proxyUrl.trim().replace(/\/+$/, "");
      return {
        ok: true,
        via: "proxy",
        model,
        lane,
        url: `${base}${stream ? "/stream" : "/generate"}?model=${encodeURIComponent(model)}&lane=${lane}`
      };
    }
    // Auto mode: always prefer the 10-channel hedged load balancer proxy; direct key is only a last resort
    if (hasProxy) {
      const base = c.proxyUrl.trim().replace(/\/+$/, "");
      return {
        ok: true,
        via: "proxy",
        model,
        lane,
        url: `${base}${stream ? "/stream" : "/generate"}?model=${encodeURIComponent(model)}&lane=${lane}`
      };
    }
    if (hasKey) {
      const action = stream ? "streamGenerateContent?alt=sse&" : "generateContent?";
      return {
        ok: true,
        via: "direct",
        model,
        lane,
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}key=${encodeURIComponent(c.apiKey.trim().split(/[\s,]+/)[0])}`
      };
    }
    return { ok: false, reason: "missing_credentials" };
  }

  function buildProxyHeaders(cfg, endpoint) {
    const h = { "Content-Type": "application/json" };
    if (endpoint && endpoint.via === "proxy" && cfg) {
      const gk = (cfg.apiKey || "").trim();
      if (gk.length > 10) h["X-Extra-Gemini-Keys"] = gk.split(/[\s,]+/).filter(Boolean).join(",");
      const qk = (cfg.groqKeys || "").trim();
      if (qk.length > 10) h["X-Extra-Groq-Keys"] = qk.split(/[\s,]+/).filter(Boolean).join(",");
    }
    return h;
  }

  // Injected Hooks from app.js
  let contextProvider = () => null;
  let bankQuestionsProvider = () => [];
  let startAiQuizCallback = null;
  let pinExplanationCallback = null;
  let onToastCallback = null;

  // =========================================================================
  // 5-AGENT ADAPTIVE ROUTER & ORCHESTRATOR (< 1ms Local Classification)
  // =========================================================================
  const TOPIC_RULES = [
    { label: "أعداد التأكسد والأكسدة والاختزال", ch: 4, re: /تأكسد|تاكسد|أكسدة|اكسدة|اختزال|redox|oxidation|reducing|oxidizing/i, bankRe: /oxidation|redox|reducing|oxidizing|oxidized|reduced/i },
    { label: "قوانين الغازات والضغط الجزئي", ch: 5, re: /غاز|الغازات|بويل|شارل|افوجادرو|أفوجادرو|ضغط جزئي|جراهام|تدفق|gas|pressure|atm|stp|effusion/i, bankRe: /gas|pressure|atm|mmhg|torr|effusion|diffusion|stp|partial/i },
    { label: "الكيمياء الحرارية والمحتوى الحراري ΔH", ch: 6, re: /حراري|حرارية|هس|مسعر|محتوى حراري|طارد|ماص|enthalpy|Δh|calorim|specific heat|hess/i, bankRe: /enthalpy|Δh|Δe|heat|calorim|exothermic|endothermic|work/i },
    { label: "المتفاعل المحدّد والمولات ونسبة المردود", ch: 3, re: /متفاعل محد|مردود|مولات|ستوكيومتر|صيغة أولية|صيغة اولية|limiting|yield|stoich|empirical|moles/i, bankRe: /limiting|yield|moles|empirical|molecular formula|grams of/i },
    { label: "أعداد الكم والأفلاك والتوزيع الإلكتروني", ch: 7, re: /كم|الكم|أفلاك|افلاك|توزيع إلكتروني|توزيع الكتروني|فوتون|طول موجي|تردد|quantum|orbital|wavelength|photon|electron config/i, bankRe: /quantum|orbital|wavelength|frequency|photon|electron configuration|unpaired|paramagnetic/i },
    { label: "الخواص التجميعية والمولالية والضغط الأسموزي", ch: 8, re: /تجميعية|مولالية|تجمد|غليان|أسموزي|اسموزي|راؤول|ذائبية|molality|freezing|boiling|osmotic|vapor pressure/i, bankRe: /molality|molal|freezing|boiling|osmotic|vapor pressure|mole fraction/i },
    { label: "المحاليل المائية والمعايرة والتخفيف", ch: 4, re: /معايرة|تخفيف|رواسب|ترسيب|إلكتروليت|الكتروليت|مولارية|titrat|dilut|precipit|electrolyte|molarity/i, bankRe: /titrat|dilut|precipit|electrolyte|molarity|spectator/i },
    { label: "الذرات والنظائر والتسمية الكيميائية", ch: 2, re: /نظائر|نظير|تسمية|بروتون|نيوترون|أيون|ايون|isotope|proton|neutron|naming|formula/i, bankRe: /isotope|proton|neutron|named|correct formula|cation|anion/i },
    { label: "الأرقام المعنوية والكثافة والتحويلات", ch: 1, re: /معنوية|كثافة|تحويل|حرارة|كلفن|فهرنهايت|significant|density|celsius|kelvin/i, bankRe: /significant|density|celsius|kelvin|fahrenheit|si unit/i }
  ];

  function detectTopicAndCount(userText) {
    const txt = String(userText || "");
    // Parse requested question count (Arabic/English digits, default 5, clamped 3..15)
    const arDigits = txt.replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    const numMatch = arDigits.match(/(\d+)\s*(?:سؤال|أسئلة|اسئلة|اسئله|سوال|questions?|qs?)/i) || arDigits.match(/\b([3-9]|1[0-5])\b/);
    const count = numMatch ? Math.max(3, Math.min(15, parseInt(numMatch[1], 10) || 5)) : 5;

    // Check explicit chapter mention first ("الشابتر 5", "شابتر 3", "ch 7")
    const chMatch = arDigits.match(/(?:شابتر|الشابتر|فصل|الفصل|chapter|ch)\s*([1-8])/i);
    for (const rule of TOPIC_RULES) {
      if (rule.re.test(txt)) {
        return { topicLabel: rule.label, chapter: chMatch ? Number(chMatch[1]) : rule.ch, bankRe: rule.bankRe, count };
      }
    }
    if (chMatch) {
      const c = Number(chMatch[1]);
      return { topicLabel: `الشابتر ${c}`, chapter: c, bankRe: null, count };
    }
    return { topicLabel: "مراجعة شاملة في CHEM 101", chapter: 0, bankRe: null, count };
  }

  function selectMatchingBankQuestions(topicInfo) {
    const allQs = typeof bankQuestionsProvider === "function" ? bankQuestionsProvider() : [];
    if (!Array.isArray(allQs) || allQs.length === 0) return [];

    let matches = allQs.filter(q => {
      if (topicInfo.bankRe && topicInfo.bankRe.test(q.question || "")) return true;
      if (!topicInfo.bankRe && topicInfo.chapter > 0 && q.chapter === topicInfo.chapter) return true;
      return false;
    });

    if (matches.length < topicInfo.count && topicInfo.chapter > 0) {
      const chExtra = allQs.filter(q => q.chapter === topicInfo.chapter);
      matches = Array.from(new Set([...matches, ...chExtra]));
    }
    if (matches.length === 0) {
      matches = allQs.slice();
    }

    // Shuffle and pick exact requested count (prefer concise high-yield non-repetitive questions first!)
    const shuffled = matches.slice().sort(() => Math.random() - 0.5);
    shuffled.sort((a, b) => Number(!!b.isConcise) - Number(!!a.isConcise));
    return shuffled.slice(0, topicInfo.count);
  }

  function classifySpecialistAgent(userText, hasVisionImage, isQuizReport) {
    const t = String(userText || "").trim();

    if (hasVisionImage) {
      return {
        id: "vision_board",
        badge: "👁 وكيل الرؤية والسبورة",
        lane: "deep"
      };
    }

    if (isQuizReport) {
      return {
        id: "chem_tutor",
        badge: "📊 محلّل نتائج الاختبار",
        lane: "fast"
      };
    }

    // Specialist 4: PDF & Study Summary Agent (ACTION_PDF)
    if (/(?:ملخص|لخص|تلخيص|ورقة مراجعة|شيت|pdf|بي دي اف|بي دي إف)/i.test(t) && !/اختبرني|كويز/.test(t)) {
      return {
        id: "pdf_summarizer",
        badge: "📄 وكيل الملخصات والـ PDF",
        lane: "deep"
      };
    }

    // Specialist 5: Interactive Quiz Builder Agent (ACTION_QUIZ)
    if (/(?:اختبرني|امتحني|اختبار قصير|سوي لي اختبار|سو لي اختبار|أعطني اختبار|اعطني اختبار|كويز|quiz|اختبر فهمي)/i.test(t) ||
        (/(?:أسئلة|اسئلة)\s+(?:عن|على|في)/i.test(t) && /(?:اختبر|اعطني|أعطني|سوي|سو|ابغى|أبغى|اريد|أريد|\d+)/i.test(t))) {
      return {
        id: "quiz_builder",
        badge: "🎯 وكيل الاختبارات التفاعلية",
        lane: "fast"
      };
    }

    // Specialist 1: Ultra-Fast Chat Agent (< 1s Fast Lane, thinkingBudget: 0)
    const isShortConversational =
      t.length <= 58 &&
      !/اشرح لي فكرة هذا السؤال|ليش جوابي غلط|الوضع السقراطي|ولّد لي مسألة|احسب|معادلة|قوانين|شتق|فصّل|بالتفصيل|\d+\s*(?:g|mol|L|atm|K|kJ|M)\b/i.test(t);

    if (isShortConversational) {
      return {
        id: "fast_chat",
        badge: "⚡ وكيل الدردشة السريعة",
        lane: "fast"
      };
    }

    // Specialist 2: Deep Chemistry Tutor Agent
    return {
      id: "chem_tutor",
      badge: "🧪 وكيل الشرح الكيميائي",
      lane: "deep"
    };
  }

  function buildSpecialistSystemInstruction(agent, topicInfoForQuiz) {
    const ctx = typeof contextProvider === "function" ? contextProvider() : null;

    if (agent.id === "fast_chat") {
      return `أنت "هايزنبيرج 🤖"، المعلّم الذكي والودود لمقرر الكيمياء العامة CHEM 101.
رد بإيجاز وذكاء وود باللغة العربية الطبيعية (في سطر إلى 4 أسطر فقط للتحيات أو التعريفات السريعة). إذا تضمن ردك رمزاً كيميائياً ضعه داخل $ ... $ بمسافات واضحة.`;
    }

    let base = `أنت "هايزنبيرج 🤖"، المعلّم الخصوصي الذكي لمقرر الكيمياء العامة (CHEM 101).
قواعد التنسيق الإلزامية:
1. اكتب الشرح بعربية واضحة ومنظمة بعناوين قصيرة (###) ونقاط مرتبة دون الإكثار من الفواصل (---)، وأكمل جميع النقاط والأمثلة للنهاية دون اختصار مخل.
2. اكتب كل معادلة كيميائية أو رياضية بصيغة LaTeX سليمة:
   - داخل السطر: $ ... $ مع ترك مسافة قبل وبعد علامة $ وسط الكلام العربي.
   - في سطر مستقل: $$ ... $$ (يدعم \\ce{...} و \\text{...}).
   - لا تترك أوامر مثل \\text أو \\rightarrow خارج علامات $ أبداً.`;

    if (agent.id === "pdf_summarizer") {
      base += `\n\n[مهمتك الآن — وكيل الملخصات والـ PDF]:
أعِدّ ملخصاً دراسياً شاملاً ومرتباً يصلح للطباعة والمذاكرة السريعة كملف PDF، يتضمن:
- عنواناً رئيسياً واضحاً في أول سطر بصيغة: ### ملخص: [اسم الموضوع]
- القوانين الأساسية منسّقة بمعادلات $$ ... $$ مع توضيح الوحدات لكل متغير.
- خطوات الحل الذهبية ومثالين محلولين بالأرقام خطوة بخطوة.
- أشهر الفخاخ في اختبارات الفاينل وكيف يتجنبها الطالب.`;
      return base;
    }

    if (agent.id === "quiz_builder" && topicInfoForQuiz) {
      base += `\n\n[مهمتك الآن — وكيل الاختبارات التفاعلية]:
طلب الطالب اختباراً تفاعلياً حول «${topicInfoForQuiz.topicLabel}» (${topicInfoForQuiz.count} أسئلة).
رحّب بطلبه بحماس في 3 أسطر قصيرة، واذكر له أهم قانون أو نصيحة سريعة يركّز عليها قبل الضغط على بطاقة «🎯 ابدأ الاختبار» التي ستظهر أسفل رسالتك، وأخبره أنك ستستقبل درجته فور انتهائه لتحليل أدائه! (لا تكتب الأسئلة نصياً داخل الرسالة لأن البطاقة التفاعلية ستفتح الاختبار الكامل).`;
      return base;
    }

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

  function guardStreamingIncompleteMath(src) {
    let text = src;
    let hasTrailingPendingMath = false;

    const dblMatches = text.match(/\$\$/g);
    if (dblMatches && dblMatches.length % 2 === 1) {
      const lastDbl = text.lastIndexOf("$$");
      text = text.slice(0, lastDbl);
      hasTrailingPendingMath = true;
      return { text, hasTrailingPendingMath };
    }

    const openBrk = text.lastIndexOf("\\[");
    const closeBrk = text.lastIndexOf("\\]");
    if (openBrk !== -1 && openBrk > closeBrk) {
      text = text.slice(0, openBrk);
      hasTrailingPendingMath = true;
      return { text, hasTrailingPendingMath };
    }

    const lastNl = text.lastIndexOf("\n");
    const tailLine = text.slice(lastNl + 1);
    const singleDollars = tailLine.replace(/\$\$/g, "").match(/\$/g);
    if (singleDollars && singleDollars.length % 2 === 1 && (text.length - text.lastIndexOf("$")) <= 120) {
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
      return part
        .replace(/\\longrightarrow|\\rightarrow/g, "→")
        .replace(/\\rightleftharpoons/g, "⇌")
        .replace(/\\leftarrow/g, "←")
        .replace(/\\Delta\b/g, "Δ")
        .replace(/\\times\b/g, "×")
        .replace(/\\cdot\b/g, "·")
        .replace(/\\approx\b/g, "≈")
        .replace(/\\text\{([^{}]+)\}/g, "$1")
        .replace(/\b([A-Z][a-z]?)_(\d+)\b/g, '<span dir="ltr" class="chem-ltr">$1<sub>$2</sub></span>');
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

    input = input.replace(/\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (full) => {
      const idx = mathSlots.length;
      mathSlots.push({ display: false, tex: full });
      return `@@MATHINLINE${idx}END@@`;
    });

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

    html = html.replace(/@@CODEBLOCK(\d+)END@@/g, (_, i) => codeSlots[Number(i)] || "");
    html = html.replace(/@@CODEINLINE(\d+)END@@/g, (_, i) => codeSlots[Number(i)] || "");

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

    html = applyPlainChemFallbacksOutsideTags(html);
    return html + pendingMathBadge;
  }

  // =========================================================================
  // ACTION_PDF GENERATOR (Connected RTL Arabic + Vector KaTeX Print/PDF Document)
  // =========================================================================
  function openAiSummaryPdfWindow(summaryTitle, rawMarkdown) {
    const renderedBodyHtml = formatAiMessageHtml(rawMarkdown, false);
    const cleanTitle = String(summaryTitle || "ملخص الكيمياء العامة CHEM 101").replace(/[#*]/g, "").trim();

    const docHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtmlBasic(cleanTitle)} — هايزنبيرج CHEM 101</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" crossorigin="anonymous" />
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'IBM Plex Sans Arabic', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #ffffff;
      max-width: 850px;
      margin: 0 auto;
      padding: 28px 32px;
      line-height: 1.8;
      font-size: 14.5px;
    }
    .pdf-hdr {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      border-bottom: 2.5px solid #0284c7;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .pdf-badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      background: #e0f2fe;
      color: #0369a1;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 4px;
    }
    h1, h2, h3, h4 { color: #0369a1; margin: 16px 0 8px; line-height: 1.45; }
    p { margin: 0 0 10px; }
    ul, ol { margin: 6px 0 12px; padding-inline-start: 22px; }
    li { margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: right; }
    th { background: #f1f5f9; }
    .math-block {
      direction: ltr !important;
      unicode-bidi: isolate !important;
      text-align: center;
      margin: 12px 0;
      padding: 12px 16px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      page-break-inside: avoid;
    }
    .math-inline, .katex {
      direction: ltr !important;
      unicode-bidi: isolate !important;
      display: inline-block;
    }
    .print-btn {
      padding: 10px 18px;
      border-radius: 999px;
      border: none;
      background: linear-gradient(135deg, #0284c7, #2563eb);
      color: #fff;
      font-family: inherit;
      font-weight: 700;
      font-size: 13.5px;
      cursor: pointer;
    }
    .pdf-ftr {
      margin-top: 28px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      font-size: 12px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      .no-print { display: none !important; }
      body { padding: 10px 14px; }
    }
  </style>
</head>
<body>
  <div class="pdf-hdr">
    <div>
      <span class="pdf-badge">هايزنبيرج AI • ملخص مذاكرة CHEM 101</span>
      <h2 style="margin:2px 0 0;color:#0f172a;">📄 ${escapeHtmlBasic(cleanTitle)}</h2>
    </div>
    <button type="button" class="print-btn no-print" onclick="window.print()">🖨️ حفظ كـ PDF / طباعة</button>
  </div>
  <div class="pdf-content">${renderedBodyHtml}</div>
  <div class="pdf-ftr">
    <span>منصة CHEM 101 التفاعلية — صُنع بكل حب من خلال: سعد</span>
    <span dir="ltr">CHEM 101 Study Summary</span>
  </div>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { try { window.print(); } catch (e) {} }, 450);
    });
  </script>
</body>
</html>`;

    const win = window.open("", "_blank");
    if (win && win.document) {
      win.document.open();
      win.document.write(docHtml);
      win.document.close();
    } else {
      // Popup-blocked fallback: downloadable self-contained printable HTML/PDF sheet
      const blob = new Blob([docHtml], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ملخص_${cleanTitle.replace(/\s+/g, "_")}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      if (onToastCallback) onToastCallback("📄 تم تنزيل ملف الملخص الجاهز للطباعة كـ PDF!");
    }
  }

  // =========================================================================
  // CHAT DRAWER UI & STREAMING RUNTIME
  // =========================================================================
  let drawerEl = null;
  let isOpen = false;
  let isStreaming = false;
  let abortCtrl = null;
  const chatHistory = [];

  function setHeaderAgentBadge(text) {
    const sub = document.getElementById("hzSubStatus");
    if (sub) sub.textContent = text;
  }

  function ensureDrawerDom() {
    if (drawerEl) return drawerEl;
    const ICONS = window.CHEM101_ICONS;
    const botSvg = ICONS ? ICONS.svg("bot", 19) : "🤖";
    const micSvg = ICONS ? ICONS.svg("mic", 17) : "🎙";
    const sendSvg = ICONS ? ICONS.svg("send", 15) : "←";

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
    wrap.setAttribute("aria-label", "هايزنبيرج 2.0 — وكيل الذكاء الاصطناعي للكيمياء");
    wrap.innerHTML = `
      <div class="hz-header liquid-glass">
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="liquid-glass-icon tone-cyan">${botSvg}</div>
          <div>
            <div style="font-weight:700;font-size:14.5px;">هايزنبيرج 2.0 — المعلّم الذكي</div>
            <div style="font-size:11px;color:var(--text-muted);" id="hzSubStatus">5 وكلاء متناغمين • سرعة تكيّفية + ملخصات PDF واختبارات</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm liquid-glass" id="hzClearBtn" title="مسح المحادثة" style="padding:4px 10px;font-size:12px;border-radius:9999px;">مسح</button>
          <button type="button" class="btn btn-sm liquid-glass" id="hzCloseBtn" title="إغلاق" style="padding:4px 10px;font-size:12px;border-radius:9999px;">✕</button>
        </div>
      </div>

      <div class="hz-chips">
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="simple">اشرح لي ببساطة 💡</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="quiz_me">اختبرني 🎯</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="pdf_sheet">ملخص PDF 📄</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="why_wrong">ليش جوابي غلط؟ 🧐</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="socratic">الوضع السقراطي 🧠</button>
        <button type="button" class="hz-chip liquid-glass" data-hz-quick="vision">صحّح السبورة 👁</button>
      </div>

      <div class="hz-messages" id="hzMessages">
        <div class="hz-msg ai">
          <div class="hz-markdown">
            أهلاً بك! أنا <strong>هايزنبيرج 2.0</strong> معلّمك الذكي في <span dir="ltr" class="chem-ltr"><strong>CHEM 101</strong></span>.<br/>
            أعمل الآن بـ <strong>5 وكلاء متخصصين</strong>: أشرح المعادلات مثل <span dir="ltr" class="math-inline">${renderKatexSafe("\\ce{2NO(g) + O2(g) -> 2NO2(g)}", false)}</span> بسرعة فائقة، أولّد لك <strong>ملخصات PDF جاهزة للطباعة 📄</strong>، أو أبني لك <strong>اختباراً تفاعلياً مخصصاً 🎯</strong> وأحلل نتيجتك فور انتهائك!
          </div>
        </div>
      </div>

      <div class="hz-input-bar liquid-glass">
        <button type="button" class="hz-mic-btn liquid-glass-icon" id="hzMicBtn" title="اسأل هايزنبيرج بصوتك (العربية — M8)">${micSvg}</button>
        <input type="text" class="input" id="hzTextInput" placeholder="اسأل، أو اطلب «ملخص PDF لقوانين الغازات» أو «اختبرني 5 أسئلة»..." style="flex:1;font-size:13px;border-radius:9999px;" autocomplete="off" />
        <button type="button" class="btn btn-primary btn-sm" id="hzSendBtn" style="min-width:68px;border-radius:9999px;gap:5px;"><span>إرسال</span>${sendSvg}</button>
      </div>
    `;
    document.body.appendChild(wrap);
    drawerEl = wrap;

    document.getElementById("hzCloseBtn").addEventListener("click", () => toggleDrawer(false));
    document.getElementById("hzClearBtn").addEventListener("click", () => {
      chatHistory.length = 0;
      const box = document.getElementById("hzMessages");
      box.innerHTML = `<div class="hz-msg ai"><div class="hz-markdown">تم بدء محادثة جديدة ✨ تفضل بسؤالك أو اطلب ملخص PDF أو اختباراً مخصصاً!</div></div>`;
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
        const ctx = contextProvider();
        const chHint = (ctx && ctx.question) ? `الشابتر ${ctx.question.chapter}` : "قوانين الغازات";
        if (kind === "simple") {
          sendUserPrompt("اشرح لي فكرة هذا السؤال المفتوح أمامي ببساطة وخطوة بخطوة كأني أسمعها لأول مرة.");
        } else if (kind === "quiz_me") {
          sendUserPrompt(`اختبرني 5 أسئلة تدريبية في ${chHint}`);
        } else if (kind === "pdf_sheet") {
          sendUserPrompt(`سوّ لي ملخص PDF منظم وشامل لأهم قوانين وأفكار ${chHint}`);
        } else if (kind === "why_wrong") {
          sendUserPrompt("وضح لي لماذا قد يخطئ الطالب في هذا السؤال (أو لماذا اختياري الحالي خاطئ إن وجد) وكيف أتجنب الفخ في الاختبار.");
        } else if (kind === "socratic") {
          sendUserPrompt("فعّل الوضع السقراطي معي في هذا السؤال: لا تعطني الجواب النهائي، بل اسألني سؤالاً بسيطاً يقودني للخطوة الأولى فقط!");
        } else if (kind === "vision") {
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

  /**
   * Core Adaptive Streaming Dispatcher (Supports Fast Lane, Deep Lane, ACTION_PDF, ACTION_QUIZ & Auto-Continuation)
   */
  async function sendUserPrompt(userText, imageBase64Png, opts) {
    const options = opts || {};
    ensureDrawerDom();
    if (!isOpen) toggleDrawer(true);

    const cfg = getAiConfig();
    if (cfg.enabled === false) {
      appendSystemNotice("🔒 تم إيقاف وكيل الذكاء الاصطناعي مؤقتاً من لوحة الأدمن.");
      return;
    }

    // 1. Route in < 1ms to the specialized agent & speed lane
    const agent = classifySpecialistAgent(userText, !!imageBase64Png, !!options.isQuizReport);
    const quizTopicInfo = agent.id === "quiz_builder" ? detectTopicAndCount(userText) : null;
    const pdfTopicInfo = agent.id === "pdf_summarizer" ? detectTopicAndCount(userText) : null;

    setHeaderAgentBadge(`${agent.badge} • ${agent.lane === "fast" ? "المسار الصاروخي ⚡" : "المسار العميق 🧠"}`);

    const endpoint = resolveEndpoint(cfg, true, agent.lane);
    if (!endpoint.ok) {
      appendSystemNotice(
        `⚠️ <strong>لم يتم ربط مفتاح أو وسيط Gemini API بعد:</strong><br/>` +
        `لتفعيل <strong>هايزنبيرج 🤖</strong>، افتح <strong>«🔒 لوحة الأدمن»</strong> أسفل الصفحة ثم أدخل <code>Gemini API Key</code> أو رابط الـ <code>Proxy URL</code>.`
      );
      return;
    }

    const box = document.getElementById("hzMessages");
    const ctx = contextProvider();
    const currentQid = ctx && ctx.question ? ctx.question.id : null;

    if (!options.appendToBubble) {
      const uDiv = document.createElement("div");
      uDiv.className = "hz-msg user";
      uDiv.innerHTML = `<div class="hz-markdown">${imageBase64Png ? `<div style="font-size:11.5px;color:var(--accent);margin-bottom:4px;">📷 [مرفق: لقطة خط اليد من سبورة الحل]</div>` : ""}${formatAiMessageHtml(userText, false)}</div>`;
      box.appendChild(uDiv);
    }

    const aiDiv = options.appendToBubble || document.createElement("div");
    if (!options.appendToBubble) {
      aiDiv.className = "hz-msg ai";
      aiDiv.innerHTML = `<div class="hz-markdown"><span style="color:var(--text-muted);">${agent.badge} يكتب الآن... ⚡</span></div>`;
      box.appendChild(aiDiv);
    }
    box.scrollTop = box.scrollHeight;

    // Build history context (compact 4 turns on Fast Lane for sub-second response; 10 turns on Deep Lane)
    const contents = [];
    const historyWindow = imageBase64Png ? chatHistory.slice(-2) : (agent.lane === "fast" ? chatHistory.slice(-4) : chatHistory.slice(-10));
    historyWindow.forEach(turn => {
      contents.push({ role: turn.role, parts: [{ text: turn.text }] });
    });

    const userParts = [];
    if (imageBase64Png) {
      const imgMime = imageBase64Png.startsWith("/9j/") ? "image/jpeg" : "image/png";
      userParts.push({ inline_data: { mime_type: imgMime, data: imageBase64Png } });
    }
    userParts.push({ text: userText });
    contents.push({ role: "user", parts: userParts });

    // Tailor generationConfig per model & lane (8192 maxOutputTokens = Zero-Truncation!)
    const genCfg = {
      temperature: agent.lane === "fast" ? 0.35 : 0.42,
      maxOutputTokens: 8192
    };
    if (!endpoint.model.includes("lite")) {
      genCfg.thinkingConfig = { thinkingBudget: (agent.lane === "fast" || imageBase64Png) ? 0 : 1024 };
    }

    const payload = {
      system_instruction: { parts: [{ text: buildSpecialistSystemInstruction(agent, quizTopicInfo) }] },
      contents,
      generationConfig: genCfg
    };

    isStreaming = true;
    const sendBtn = document.getElementById("hzSendBtn");
    if (sendBtn) sendBtn.disabled = true;
    abortCtrl = new AbortController();

    let fullReply = options.prefixText ? (options.prefixText + (options.autoContinueDepth ? "" : "\n\n")) : "";
    let finishReason = null;

    function processSseDataLine(dataStr) {
      if (!dataStr || dataStr === "[DONE]") return;
      try {
        const obj = JSON.parse(dataStr);
        const cand = obj.candidates && obj.candidates[0];
        if (!cand) return;
        if (cand.finishReason) finishReason = cand.finishReason;
        const parts = cand.content && cand.content.parts;
        if (Array.isArray(parts)) {
          parts.forEach(p => {
            if (p.text && !p.thought) fullReply += p.text;
          });
        }
      } catch (_) {}
    }

    try {
      let resp = await fetch(endpoint.url, {
        method: "POST",
        headers: buildProxyHeaders(cfg, endpoint),
        body: JSON.stringify(payload),
        signal: abortCtrl.signal
      });

      if ((resp.status === 404 || resp.status === 503 || resp.status === 429) && endpoint.via === "direct" && endpoint.model !== "gemini-3.5-flash-lite") {
        const fbEndpoint = resolveEndpoint(cfg, true, "gemini-3.5-flash-lite");
        const fbPayload = Object.assign({}, payload, {
          generationConfig: { temperature: 0.4, maxOutputTokens: 8192 }
        });
        if (fbEndpoint.ok) {
          resp = await fetch(fbEndpoint.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(fbPayload),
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
          if (done) {
            buffer += decoder.decode();
            // Flush any final complete SSE line remaining in buffer!
            if (buffer.trim()) {
              for (const tailLine of buffer.split(/\r?\n/)) {
                const tr = tailLine.trim();
                if (tr.startsWith("data:")) processSseDataLine(tr.slice(5).trim());
              }
            }
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";

          let updatedInChunk = false;
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            processSseDataLine(trimmed.slice(5).trim());
            updatedInChunk = true;
          }
          if (updatedInChunk && fullReply) {
            aiDiv.innerHTML = `<div class="hz-markdown">${formatAiMessageHtml(fullReply, true)}</div>`;
            box.scrollTop = box.scrollHeight;
          }
        }
      } else {
        const json = await resp.json();
        const cand = json.candidates && json.candidates[0];
        if (cand && cand.finishReason) finishReason = cand.finishReason;
        const parts = cand && cand.content && cand.content.parts;
        if (Array.isArray(parts)) {
          parts.forEach(p => { if (p.text && !p.thought) fullReply += p.text; });
        }
      }

      if (!fullReply.trim()) {
        fullReply = "لم أتمكن من استخراج نص من الاستجابة — حاول إعادة صياغة السؤال.";
      }

      chatHistory.push({ role: "user", text: userText });
      chatHistory.push({ role: "model", text: fullReply });

      // Build Interactive Specialist Tool Cards (ACTION_PDF / ACTION_QUIZ / MAX_TOKENS Continue / M7 Pin)
      let extrasHtml = "";

      // 1) Zero-Truncation MAX_TOKENS Seamless Continue Button
      if (finishReason === "MAX_TOKENS") {
        extrasHtml += `
          <div style="margin-top:10px;display:flex;justify-content:center;">
            <button type="button" class="btn btn-primary btn-sm hz-continue-btn" style="border-radius:9999px;">
              متابعة الشرح من حيث توقف ↓
            </button>
          </div>`;
      }

      // 2) Specialist 4: ACTION_PDF Interactive Summary Download Card
      let extractedPdfTitle = "";
      if (agent.id === "pdf_summarizer") {
        const headingMatch = fullReply.match(/^#{1,3}\s*(.+)$/m);
        extractedPdfTitle = headingMatch
          ? headingMatch[1].replace(/[*`]/g, "").trim()
          : `ملخص ${pdfTopicInfo ? pdfTopicInfo.topicLabel : "CHEM 101"}`;

        extrasHtml += `
          <div class="hz-tool-card liquid-glass" style="margin-top:12px;padding:12px 14px;border-radius:16px;border:1px solid var(--accent-border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="flex:1;min-width:180px;">
              <div style="font-weight:700;font-size:13.5px;color:var(--accent);">📄 ملخص PDF جاهز للتحميل والطباعة</div>
              <div style="font-size:12px;color:var(--text-muted);">${escapeHtmlBasic(extractedPdfTitle)} • عربي متصل + معادلات KaTeX</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm hz-action-pdf-btn" style="border-radius:9999px;">
              📄 تحميل ملخص PDF جاهز
            </button>
          </div>`;
      }

      // 3) Specialist 5: ACTION_QUIZ Interactive Quiz Card
      let preparedQuizQuestions = [];
      if (agent.id === "quiz_builder" && quizTopicInfo) {
        preparedQuizQuestions = selectMatchingBankQuestions(quizTopicInfo);
        if (preparedQuizQuestions.length > 0) {
          extrasHtml += `
            <div class="hz-tool-card liquid-glass" style="margin-top:12px;padding:12px 14px;border-radius:16px;border:1px solid var(--green-border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="flex:1;min-width:180px;">
                <div style="font-weight:700;font-size:13.5px;color:var(--green);">🎯 اختبار مخصص جاهز: ${escapeHtmlBasic(quizTopicInfo.topicLabel)}</div>
                <div style="font-size:12px;color:var(--text-muted);">${preparedQuizQuestions.length} أسئلة تفاعلية بالسبورة والحاسبة ورصد تلقائي للنتيجة</div>
              </div>
              <button type="button" class="btn btn-primary btn-sm hz-action-quiz-btn" style="border-radius:9999px;">
                🎯 ابدأ اختبار: ${escapeHtmlBasic(quizTopicInfo.topicLabel)} (${preparedQuizQuestions.length} أسئلة) ←
              </button>
            </div>`;
        }
      }

      // 4) M7 Pin AI Explanation Button
      if (currentQid && pinExplanationCallback && agent.id !== "fast_chat" && agent.id !== "quiz_builder") {
        extrasHtml += `
          <div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--border);display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-sm liquid-glass hz-pin-btn" style="padding:4px 11px;font-size:11.5px;border-radius:9999px;">
              📌 تثبيت هذا الشرح تحت السؤال (M7)
            </button>
          </div>`;
      }

      aiDiv.innerHTML = `<div class="hz-markdown">${formatAiMessageHtml(fullReply, false)}</div>${extrasHtml}`;

      // Wire interactive buttons inside this message bubble
      const contBtn = aiDiv.querySelector(".hz-continue-btn");
      if (contBtn) {
        contBtn.addEventListener("click", () => {
          contBtn.remove();
          sendUserPrompt("أكمل الشرح مباشرة من آخر نقطة توقفت عندها دون تكرار ما سبق.", null, {
            appendToBubble: aiDiv,
            prefixText: fullReply
          });
        });
      }

      const pdfBtn = aiDiv.querySelector(".hz-action-pdf-btn");
      if (pdfBtn) {
        pdfBtn.addEventListener("click", () => {
          openAiSummaryPdfWindow(extractedPdfTitle, fullReply);
        });
      }

      const quizBtn = aiDiv.querySelector(".hz-action-quiz-btn");
      if (quizBtn && startAiQuizCallback && preparedQuizQuestions.length > 0) {
        quizBtn.addEventListener("click", () => {
          toggleDrawer(false);
          startAiQuizCallback(quizTopicInfo.topicLabel, preparedQuizQuestions);
        });
      }

      const pinBtn = aiDiv.querySelector(".hz-pin-btn");
      if (pinBtn) {
        pinBtn.addEventListener("click", () => {
          pinExplanationCallback(currentQid, fullReply);
          pinBtn.textContent = "✓ تم التثبيت تحت السؤال 📌";
          pinBtn.disabled = true;
        });
      }

      // Zero-Truncation self-healing: auto-continue seamlessly in the same bubble (max 2 times)
      const depth = options.autoContinueDepth || 0;
      const tailTxt = fullReply.trim().slice(-3);
      const endsCleanly = /[.!?؟:…)\]}$\u06D4*`\-🌟✅👍😊🙂✨]\s*$/u.test(tailTxt) || /[\u{1F300}-\u{1FAFF}]\s*$/u.test(tailTxt);
      const cutOff = finishReason === "INTERRUPTED" || finishReason === "MAX_TOKENS" ||
        (finishReason === null && fullReply.trim().length > 40 && !endsCleanly);
      if (cutOff && depth < 2) {
        if (contBtn) contBtn.parentElement && contBtn.parentElement.remove();
        const snapshotReply = fullReply;
        setTimeout(() => {
          sendUserPrompt("أكمل مباشرة من آخر كلمة توقفت عندها دون تكرار أو مقدمة.", null, {
            appendToBubble: aiDiv,
            prefixText: snapshotReply,
            autoContinueDepth: depth + 1
          });
        }, 0);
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

  /**
   * Automatic Result Feedback Handler when Student Completes an ACTION_QUIZ Session!
   */
  function reportCompletedAiQuiz(report) {
    if (!report) return;
    toggleDrawer(true);
    const { title, score, total, mistakes } = report;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    let msg = `أنهيت للتو اختبار «${title}» وحصلت على نتيجة **${score} من ${total}** (${pct}%). `;
    if (Array.isArray(mistakes) && mistakes.length > 0) {
      const sample = mistakes.slice(0, 3).map((m, i) => `(${i + 1}) ${m.question}`).join(" | ");
      msg += `أخطأت في هذه الأسئلة: ${sample}. حلّل نتيجتي بإيجاز واشرح لي الفكرة التي أحتاج لتقويتها واقترح الخطوة التالية!`;
    } else {
      msg += `أجبت على جميع الأسئلة بشكل صحيح 100%! هنّئني واقترح التحدي أو الدرس التالي.`;
    }
    sendUserPrompt(msg, null, { isQuizReport: true });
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
    const endpoint = resolveEndpoint(cfg, false, "fast");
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
      generationConfig: { temperature: 0.4, maxOutputTokens: 2048, responseMimeType: "application/json" }
    });

    try {
      let resp = await fetch(endpoint.url, {
        method: "POST",
        headers: buildProxyHeaders(cfg, endpoint),
        body: reqBody
      });
      if ((resp.status === 404 || resp.status === 503 || resp.status === 429) && endpoint.via === "direct" && endpoint.model !== "gemini-3.5-flash-lite") {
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
    const endpoint = resolveEndpoint(cfg, false, "fast");
    if (!endpoint.ok) {
      return { ok: false, error: "لم يتم إدخال Gemini API Key أو رابط Proxy URL صالح بعد." };
    }

    const testBody = JSON.stringify({
      contents: [{
        role: "user",
        parts: [{ text: "رد بجملة عربية قصيرة واحدة فقط تؤكد أنك هايزنبيرج 2.0 مساعد الكيمياء CHEM 101 وتعمل بسرعة فائقة." }]
      }],
      generationConfig: { maxOutputTokens: 100, temperature: 0.2 }
    });
    const t0 = performance.now();
    try {
      let usedModel = endpoint.model;
      let resp = await fetch(endpoint.url, {
        method: "POST",
        headers: buildProxyHeaders(cfg, endpoint),
        body: testBody
      });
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
    reportCompletedAiQuiz,
    openAiSummaryPdfWindow,
    getAiConfig,
    saveAiConfig,
    testConnectionNow,
    renderRichAiHtml: (txt) => formatAiMessageHtml(txt, false),
    setContextProvider: (fn) => { contextProvider = fn; },
    setBankQuestionsProvider: (fn) => { bankQuestionsProvider = fn; },
    onStartAiQuiz: (fn) => { startAiQuizCallback = fn; },
    onPinExplanation: (fn) => { pinExplanationCallback = fn; },
    onToast: (fn) => { onToastCallback = fn; }
  };
})();
