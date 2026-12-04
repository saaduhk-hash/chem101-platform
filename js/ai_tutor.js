/**
 * CHEM 101 Super-Platform — Live AI Chemistry Tutor: "هايزنبيرج 🤖"
 * - Real Gemini API (gemini-2.5-flash) with SSE Streaming
 * - Dual Connection Architecture:
 *   1) Secure Serverless Proxy URL (for Friends / Public Visitors — zero exposed API key!)
 *   2) Direct Personal API Key in owner's local browser storage (via Admin Panel)
 * - Strictly ZERO fake/canned AI responses: clear Arabic guidance if unconfigured
 * - Automatic live awareness of current open question, options, student choice & official solution
 * - M3 (Twin Question Generator), M7 (Pin AI Explanation), M8 (Arabic Voice Input), M9 (Vision Whiteboard Grader)
 */
(function () {
  "use strict";

  const AI_CFG_LS_KEY = "chem101_ai_config_v1";
  // Default public serverless proxy endpoint (updated automatically when Cloudflare Worker is deployed, or via Admin Panel)
  const DEFAULT_PUBLIC_PROXY_URL = window.CHEM101_DEFAULT_AI_PROXY || "";

  let aiConfig = {
    enabled: true,
    mode: "auto", // "auto" | "proxy" | "direct"
    proxyUrl: DEFAULT_PUBLIC_PROXY_URL,
    apiKey: "",   // Stored locally ONLY if owner enters it in Admin Panel; NEVER hardcoded in code
    model: "gemini-3.5-flash"
  };

  try {
    const raw = window.localStorage.getItem(AI_CFG_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        // Auto-migrate retired gemini-2.5-flash default to active gemini-3.5-flash
        if (parsed.model === "gemini-2.5-flash") parsed.model = "gemini-3.5-flash";
        aiConfig = Object.assign({}, aiConfig, parsed);
        // If code ships a new DEFAULT_PUBLIC_PROXY_URL and stored proxyUrl was empty, adopt it automatically!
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
    // Auto mode: prefer direct key if owner set one locally, else public proxyUrl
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

  // Context getter injected by app.js so Heisenberg always knows the open question & student's choice!
  let contextProvider = () => null;
  let pinExplanationCallback = null;
  let onToastCallback = null;

  function buildSystemInstruction() {
    const ctx = typeof contextProvider === "function" ? contextProvider() : null;
    let base = `أنت "هايزنبيرج 🤖"، المعلّم الخصوصي الذكي والودود لمقرر الكيمياء العامة (CHEM 101).
تحدث بالعربية الواضحة والطبيعية (يمكنك المزج بلمسة سعودية ودودة ومشجعة دون مبالغة)، واكتب الصيغ والمعادلات والوحدات الإنجليزية بدقة علمية واضحة.
اشرح القوانين خطوة بخطوة، وإذا طلب الطالب تلميحاً أو الوضع السقراطي لا تحرق الناتج النهائي بل قُده بسؤال ذكي. يمكنك أيضاً الدردشة الحرة مع الطالب والإجابة عن أي سؤال علمي أو دراسي بكل رحابة صدر.`;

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

  // Chat UI & Conversation History
  let drawerEl = null;
  let isOpen = false;
  let isStreaming = false;
  let abortCtrl = null;
  const chatHistory = []; // [{ role: "user"|"model", text: string, qid?: string }]

  function formatAiMessageHtml(rawText) {
    let s = String(rawText || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    // Code blocks / formulas
    s = s.replace(/```([\s\S]*?)```/g, '<pre class="mono" dir="ltr" style="background:var(--bg);padding:8px 10px;border-radius:8px;overflow-x:auto;margin:6px 0;">$1</pre>');
    s = s.replace(/`([^`]+)`/g, '<code class="mono chem-ltr" style="background:var(--bg);padding:1px 5px;border-radius:5px;">$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\n/g, "<br/>");
    return s;
  }

  function ensureDrawerDom() {
    if (drawerEl) return drawerEl;

    // Floating Action Button: "هايزنبيرج 🤖"
    const fab = document.createElement("button");
    fab.type = "button";
    fab.id = "heisenbergFab";
    fab.className = "heisenberg-fab";
    fab.innerHTML = `<span>هايزنبيرج 🤖</span>`;
    fab.addEventListener("click", () => toggleDrawer());
    document.body.appendChild(fab);

    const wrap = document.createElement("section");
    wrap.id = "heisenbergDrawer";
    wrap.className = "heisenberg-drawer";
    wrap.setAttribute("aria-label", "هايزنبيرج — وكيل الذكاء الاصطناعي للكيمياء");
    wrap.innerHTML = `
      <div class="hz-header">
        <div style="display:flex;align-items:center;gap:9px;">
          <div class="brand-icon" style="width:34px;height:34px;font-size:16px;background:linear-gradient(135deg,#0284c7,#6366f1);">🤖</div>
          <div>
            <div style="font-weight:700;font-size:14.5px;">هايزنبيرج — المعلّم الذكي</div>
            <div style="font-size:11px;color:var(--text-muted);" id="hzSubStatus">مدعوم بـ Gemini 3.5 Flash • مدرك لسؤالك الحالي</div>
          </div>
        </div>
        <div style="display:flex;gap:5px;">
          <button type="button" class="btn btn-sm" id="hzClearBtn" title="مسح المحادثة" style="padding:4px 8px;font-size:12px;">مسح</button>
          <button type="button" class="btn btn-sm" id="hzCloseBtn" title="إغلاق" style="padding:4px 9px;font-size:12px;">✕</button>
        </div>
      </div>

      <div class="hz-chips">
        <button type="button" class="hz-chip" data-hz-quick="simple">اشرح لي ببساطة 💡</button>
        <button type="button" class="hz-chip" data-hz-quick="why_wrong">ليش جوابي غلط؟ 🧐</button>
        <button type="button" class="hz-chip" data-hz-quick="socratic">الوضع السقراطي 🧠</button>
        <button type="button" class="hz-chip" data-hz-quick="twin">مغيّر الأرقام 🎲</button>
        <button type="button" class="hz-chip" data-hz-quick="vision">صحّح السبورة 👁</button>
      </div>

      <div class="hz-messages" id="hzMessages">
        <div class="hz-msg ai">
          أهلاً بك! أنا <strong>هايزنبيرج 🤖</strong> معلّمك الذكي في <strong>CHEM 101</strong>.<br/>
          أقدر أشرح لك أي سؤال مفتوح قدامك، أفكك لك المسائل، أصحح خط يدك على السبورة، أو نسولف ونتناقش في أي فكرة كيميائية بحرية!
        </div>
      </div>

      <div class="hz-input-bar">
        <button type="button" class="hz-mic-btn" id="hzMicBtn" title="اسأل هايزنبيرج بصوتك (العربية — M8)">🎙</button>
        <input type="text" class="input" id="hzTextInput" placeholder="اسأل هايزنبيرج أي شيء أو دردش بحرية..." style="flex:1;font-size:13.5px;" autocomplete="off" />
        <button type="button" class="btn btn-primary btn-sm" id="hzSendBtn" style="min-width:62px;">إرسال</button>
      </div>
    `;
    document.body.appendChild(wrap);
    drawerEl = wrap;

    document.getElementById("hzCloseBtn").addEventListener("click", () => toggleDrawer(false));
    document.getElementById("hzClearBtn").addEventListener("click", () => {
      chatHistory.length = 0;
      const box = document.getElementById("hzMessages");
      box.innerHTML = `<div class="hz-msg ai">تم بدء محادثة جديدة ✨ تفضل بسؤالك!</div>`;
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

    // Quick Context Chips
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

    // M8: Voice Tutor via Web Speech API (Arabic)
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
    div.innerHTML = msgHtml;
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

    // Render User Bubble
    const uDiv = document.createElement("div");
    uDiv.className = "hz-msg user";
    uDiv.innerHTML = (imageBase64Png ? `<div style="font-size:11.5px;color:var(--accent);margin-bottom:4px;">📷 [مرفق: لقطة خط اليد من سبورة الحل]</div>` : "") + formatAiMessageHtml(userText);
    box.appendChild(uDiv);

    // Render AI Streaming Bubble
    const aiDiv = document.createElement("div");
    aiDiv.className = "hz-msg ai";
    aiDiv.innerHTML = `<span style="color:var(--text-muted);">هايزنبيرج يفكّر ويكتب الآن... ⏳</span>`;
    box.appendChild(aiDiv);
    box.scrollTop = box.scrollHeight;

    // Build Gemini contents payload (last 10 turns + current turn)
    const contents = [];
    const recent = chatHistory.slice(-10);
    recent.forEach(turn => {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text }]
      });
    });

    const userParts = [];
    if (imageBase64Png) {
      userParts.push({
        inline_data: {
          mime_type: "image/png",
          data: imageBase64Png
        }
      });
    }
    userParts.push({ text: userText });
    contents.push({ role: "user", parts: userParts });

    const payload = {
      system_instruction: {
        parts: [{ text: buildSystemInstruction() }]
      },
      contents,
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 1400
      }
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
                aiDiv.innerHTML = formatAiMessageHtml(fullReply);
                box.scrollTop = box.scrollHeight;
              }
            } catch (e) {}
          }
        }
      } else {
        // Fallback if proxy returns standard JSON response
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

      // Add M7 "Pin Explanation Under Question" button when a question is open!
      let pinBtnHtml = "";
      if (currentQid && pinExplanationCallback) {
        pinBtnHtml = `
          <div style="margin-top:8px;padding-top:6px;border-top:1px dashed var(--border);display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-sm hz-pin-btn" style="padding:3px 9px;font-size:11.5px;">
              📌 تثبيت هذا الشرح تحت السؤال (M7)
            </button>
          </div>`;
      }
      aiDiv.innerHTML = `<div>${formatAiMessageHtml(fullReply)}</div>${pinBtnHtml}`;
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
      aiDiv.innerHTML = `⚠️ <strong>تعذّر الاتصال بـ Gemini API:</strong><br/><span class="mono" style="font-size:12px;color:var(--red);">${ formatAiMessageHtml(err.message || String(err)) }</span><br/><span style="font-size:12px;color:var(--text-muted);">تحقق من المفتاح أو رابط الـ Proxy داخل «لوحة الأدمن 🔒».</span>`;
    } finally {
      isStreaming = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  /**
   * M9: AI Whiteboard Vision Grader
   */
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

  /**
   * M3: Generate Dynamic Number-Changed Twin Problem via Gemini JSON
   */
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
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json"
      }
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

  /**
   * Real Live Connection Test for Admin Panel ("اختبار اتصال الـ AI الآن")
   */
  async function testConnectionNow(overrideCfg) {
    const cfg = Object.assign({}, getAiConfig(), overrideCfg || {});
    const endpoint = resolveEndpoint(cfg, false);
    if (!endpoint.ok) {
      return {
        ok: false,
        error: "لم يتم إدخال Gemini API Key أو رابط Proxy URL صالح بعد."
      };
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
      return {
        ok: true,
        latencyMs,
        via: endpoint.via,
        model: usedModel,
        reply: reply.trim()
      };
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
    setContextProvider: (fn) => { contextProvider = fn; },
    onPinExplanation: (fn) => { pinExplanationCallback = fn; },
    onToast: (fn) => { onToastCallback = fn; }
  };
})();
