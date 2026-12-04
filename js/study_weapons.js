/**
 * CHEM 101 Super-Platform — M1–M10 Study Weapons, Anki SM-2, 3D Flashcards & Mini Chem Lab
 * - M1: Smart Partial Scientific Glossing (<ruby> Arabic tooltips over hard English terms)
 * - M2: 3-Line Word-Problem Deconstructor (Given | Required | Formula — zero spoiler)
 * - M4: Root-Cause Mistake Diagnosis (Forgot Law | Unit Error | Rushed | Concept Gap)
 * - M5: Personal 2-Page Rescue Sheet PDF Generator
 * - M6: Side-by-Side Trap Diff (highlights the critical trap word in red)
 * - #9: Question Importance Stars (★★★)
 * - #11: Progressive Step-by-Step Explanation Unlocker
 * - #21/#25: Anki SM-2 Spaced Repetition Scheduler
 * - #23: Interactive Flashcards Deck (All 8 Chapters)
 * - Mini Chem Lab: Matrix Chemical Equation Balancer + Aufbau/Hund Orbital Box Drawer
 */
(function () {
  "use strict";

  // =========================================================================
  // M1 + #17: SMART PARTIAL SCIENTIFIC GLOSSARY (130+ CHEM 101 TERMS)
  // =========================================================================
  const CHEM_GLOSSARY = [
    ["limiting reagent", "المتفاعل المحدّد"],
    ["limiting reactant", "المتفاعل المحدّد"],
    ["excess reactant", "المتفاعل الفائض"],
    ["theoretical yield", "المردود النظري"],
    ["actual yield", "المردود الفعلي"],
    ["percent yield", "نسبة المردود"],
    ["percentage yield", "نسبة المردود"],
    ["percent composition", "النسبة المئوية بالكتلة"],
    ["empirical formula", "الصيغة الأولية"],
    ["molecular formula", "الصيغة الجزيئية"],
    ["significant figures", "الأرقام المعنوية"],
    ["scientific notation", "الترميز العلمي"],
    ["homogeneous mixture", "مخلوط متجانس"],
    ["heterogeneous mixture", "مخلوط غير متجانس"],
    ["pure substance", "مادة نقية"],
    ["alkaline earth metals", "فلزات قلوية ترابية"],
    ["alkali metals", "فلزات قلوية"],
    ["transition metals", "فلزات انتقالية"],
    ["noble gases", "غازات نبيلة"],
    ["oxidation number", "عدد التأكسد"],
    ["oxidation state", "حالة التأكسد"],
    ["reducing agent", "عامل مختزل"],
    ["oxidizing agent", "عامل مؤكسد"],
    ["disproportionation", "عدم التناسب"],
    ["spectator ions", "أيونات متفرجة"],
    ["spectator ion", "أيون متفرج"],
    ["net ionic equation", "المعادلة الأيونية الصافية"],
    ["net ionic", "أيونية صافية"],
    ["equivalence point", "نقطة التكافؤ"],
    ["strong electrolyte", "إلكتروليت قوي"],
    ["weak electrolyte", "إلكتروليت ضعيف"],
    ["nonelectrolyte", "لا إلكتروليت"],
    ["osmotic pressure", "الضغط الأسموزي"],
    ["freezing point", "درجة التجمد"],
    ["boiling point", "درجة الغليان"],
    ["vapor pressure", "الضغط البخاري"],
    ["partial pressure", "الضغط الجزئي"],
    ["mole fraction", "الكسر المولي"],
    ["molar mass", "الكتلة المولية"],
    ["molecular weight", "الوزن الجزيئي"],
    ["atomic mass", "الكتلة الذرية"],
    ["atomic number", "العدد الذري"],
    ["mass number", "العدد الكتلي"],
    ["specific heat", "الحرارة النوعية"],
    ["heat capacity", "السعة الحرارية"],
    ["internal energy", "الطاقة الداخلية"],
    ["standard enthalpy of formation", "حرارة التكوين القياسية"],
    ["heat of formation", "حرارة التكوين"],
    ["state function", "دالة حالة"],
    ["work function", "دالة الشغل"],
    ["kinetic energy", "الطاقة الحركية"],
    ["quantum numbers", "أعداد الكم"],
    ["quantum number", "عدد الكم"],
    ["angular momentum", "الزخم الزاوي (l)"],
    ["unpaired electrons", "إلكترونات مفردة"],
    ["valence electrons", "إلكترونات التكافؤ"],
    ["ground state", "الحالة المستقرة"],
    ["electron configuration", "التوزيع الإلكتروني"],
    ["root-mean-square", "متوسط الجذر التربيعي"],
    ["semipermeable membrane", "غشاء شبه منفذ"],
    ["precipitate", "راسب"],
    ["precipitation", "ترسيب"],
    ["neutralization", "تعادل"],
    ["neutralize", "يعادل"],
    ["decomposition", "تفكّك"],
    ["combination", "اتحاد"],
    ["displacement", "إحلال"],
    ["titrated", "عُوير"],
    ["titrate", "يعاير"],
    ["titration", "معايرة"],
    ["diluted", "مُخفّف"],
    ["dilute", "يخفف"],
    ["endothermic", "ماص للحرارة"],
    ["exothermic", "طارد للحرارة"],
    ["enthalpy", "المحتوى الحراري"],
    ["calorimeter", "مِسعر"],
    ["combustion", "احتراق"],
    ["vaporizes", "يتبخر"],
    ["compressed", "مضغوط"],
    ["expands", "يتمدد"],
    ["effusion", "تدفّق"],
    ["diffusion", "انتشار"],
    ["solubility", "الذائبية"],
    ["unsaturated", "غير مشبع"],
    ["supersaturated", "فوق مشبع"],
    ["saturated", "مشبع"],
    ["molarity", "مولارية (M)"],
    ["molality", "مولالية (m)"],
    ["molal", "مولالي"],
    ["isotopes", "نظائر"],
    ["isotope", "نظير"],
    ["polyatomic", "متعدد الذرات"],
    ["monatomic", "أحادي الذرة"],
    ["diatomic", "ثنائي الذرة"],
    ["triprotic", "ثلاثي البروتون"],
    ["hydrates", "أملاح مائية"],
    ["hydrate", "ملح مائي"],
    ["anhydrous", "لا مائي"],
    ["metalloid", "شبه فلز"],
    ["nonmetal", "لافلز"],
    ["halogens", "هالوجينات"],
    ["cation", "كاتيون (+)"],
    ["cations", "كاتيونات (+)"],
    ["anion", "أنيون (-)"],
    ["anions", "أنيونات (-)"],
    ["wavelength", "الطول الموجي (λ)"],
    ["frequency", "التردد (ν)"],
    ["photon", "فوتون"],
    ["orbitals", "أفلاك"],
    ["orbital", "فلك"],
    ["subshell", "مستوى فرعي"],
    ["spherical", "كروي"],
    ["paramagnetic", "بارامغناطيسي"],
    ["diamagnetic", "دايامغناطيسي"],
    ["density", "الكثافة"]
  ];

  // Build single combined regex sorted by phrase length descending
  const sortedGlossary = CHEM_GLOSSARY.slice().sort((a, b) => b[0].length - a[0].length);
  const glossMap = {};
  sortedGlossary.forEach(([en, ar]) => { glossMap[en.toLowerCase()] = ar; });
  const glossPattern = new RegExp(
    "\\b(" + sortedGlossary.map(([en]) => en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b",
    "gi"
  );

  function applyPartialGlossingToHtml(formattedHtml) {
    // Split by HTML tags so we NEVER replace inside <...> attributes or tags
    const tokens = String(formattedHtml || "").split(/(<[^>]+>)/g);
    let insideSubSup = 0;
    return tokens.map(tok => {
      if (tok.startsWith("<")) {
        if (/^<(sub|sup)\b/i.test(tok)) insideSubSup++;
        else if (/^<\/(sub|sup)>/i.test(tok)) insideSubSup = Math.max(0, insideSubSup - 1);
        return tok;
      }
      if (insideSubSup > 0) return tok;
      return tok.replace(glossPattern, (matched) => {
        const ar = glossMap[matched.toLowerCase()];
        if (!ar) return matched;
        return `<ruby class="chem-gloss" title="${ar}">${matched}<rt>${ar}</rt></ruby>`;
      });
    }).join("");
  }

  // =========================================================================
  // M2: 3-LINE WORD-PROBLEM DECONSTRUCTOR (ZERO SPOILER)
  // =========================================================================
  function deconstructQuestionM2(q) {
    if (!q) return null;
    const txt = String(q.question || "");

    // 1. Extract numerical givens + units
    const numMatches = txt.match(/(?:\d+(?:\.\d+)?(?:\s*[×x*]\s*10\^?[-−+]?\d+)?)\s*(?:g\/cm[³3*®]?|kg\/m[³3*]?|g\/mL|g\/L|g\/mol|kJ\/mol|J\/g[·.]?°?C|°C\/m|mmHg|torr|atm|kPa|Pa|mL|dm[³3]?|cm[³3]?|nm|pm|mm|cm|km|kg|mg|μg|ug|lb|oz|mol|mmol|M|m\b|K\b|°C|°F|kJ|J\b|s⁻¹|Hz|m\/s|km\/h|%)/g) || [];
    const givens = numMatches.length > 0
      ? Array.from(new Set(numMatches.map(s => s.trim()))).join("  •  ")
      : "سؤال مفاهيمي / صيغة بدون أرقام معطاة مباشرة";

    // 2. Detect target unknown ("المطلوب")
    const low = txt.toLowerCase();
    let required = "تحديد الخيار العلمي الصحيح وفق معطيات السؤال";
    const targetRules = [
      [/what\s+(?:is\s+)?(?:the\s+)?volume|volume\s*\(in\s*([^)]+)\)/i, "حساب الحجم (Volume - V)"],
      [/what\s+(?:is\s+)?(?:the\s+)?mass|how\s+many\s+grams|mass\s*\(in\s*([^)]+)\)/i, "حساب الكتلة (Mass - m)"],
      [/density/i, "حساب الكثافة (Density - d)"],
      [/molarity|concentration.*\(in\s*m\)/i, "حساب التركيز المولاري (Molarity - M = mol/L)"],
      [/molality/i, "حساب التركيز المولالي (Molality - m = mol/kg)"],
      [/mole\s+fraction/i, "حساب الكسر المولي (Mole Fraction - X)"],
      [/molar\s+mass|molecular\s+weight|atomic\s+mass|atomic\s+weight/i, "حساب الكتلة المولية / الذرية (Mwt)"],
      [/empirical\s+formula/i, "إيجاد الصيغة الأولية (Empirical Formula)"],
      [/molecular\s+formula/i, "إيجاد الصيغة الجزيئية (Molecular Formula)"],
      [/percent\s+yield|percentage\s+yield|%\s*yield/i, "حساب نسبة المردود المئوية (% Yield)"],
      [/theoretical\s+yield/i, "حساب المردود النظري (Theoretical Yield)"],
      [/limiting/i, "تحديد المتفاعل المحدّد (Limiting Reactant)"],
      [/oxidation\s+(?:number|state)/i, "إيجاد عدد التأكسد (Oxidation Number)"],
      [/partial\s+pressure/i, "حساب الضغط الجزئي للغاز (Partial Pressure)"],
      [/pressure/i, "حساب الضغط (Pressure - P)"],
      [/freezing\s+point/i, "حساب درجة التجمد للمحلول (T_f)"],
      [/boiling\s+point/i, "حساب درجة الغليان للمحلول (T_b)"],
      [/osmotic\s+pressure/i, "حساب الضغط الأسموزي (π)"],
      [/wavelength/i, "حساب الطول الموجي (Wavelength - λ)"],
      [/frequency/i, "حساب التردد (Frequency - ν)"],
      [/kinetic\s+energy/i, "حساب الطاقة الحركية للإلكترون (KE)"],
      [/quantum\s+numbers?/i, "تحديد أعداد الكم الصحيحة (n, l, m_l, m_s)"],
      [/unpaired\s+electrons/i, "حساب عدد الإلكترونات المفردة"],
      [/significant\s+figures/i, "تحديد عدد الأرقام المعنوية الصحيحة"],
      [/Δh|enthalpy|heat/i, "حساب التغير في المحتوى الحراري / كمية الحرارة (q / ΔH)"],
      [/Δe|internal\s+energy/i, "حساب التغير في الطاقة الداخلية (ΔE)"],
      [/how\s+many\s+(?:atoms|molecules)/i, "حساب عدد الذرات أو الجزيئات (باستخدام عدد أفوجادرو Nₐ)"],
      [/how\s+many\s+moles|number\s+of\s+moles/i, "حساب عدد المولات (n)"]
    ];
    for (let [re, label] of targetRules) {
      if (re.test(low)) { required = label; break; }
    }

    // 3. Governing Law (using Smart Hint engine so zero spoilers!)
    const law = window.CHEM101_TOOLS ? window.CHEM101_TOOLS.getSmartHint(q) : "";

    return { givens, required, law };
  }

  // =========================================================================
  // M4: ROOT-CAUSE MISTAKE DIAGNOSIS
  // =========================================================================
  const MISTAKE_REASONS = [
    { id: "forgot_law", label: "🧠 نسيت القانون" },
    { id: "unit_error", label: "📏 خطأ تحويل وحدات" },
    { id: "rushed", label: "⚡ تسرّع وعدم انتباه" },
    { id: "concept_gap", label: "❓ عدم فهم الفكرة" }
  ];

  function getMistakeDiagnosisSummary(reasonsMap) {
    const counts = { forgot_law: 0, unit_error: 0, rushed: 0, concept_gap: 0 };
    let total = 0;
    Object.values(reasonsMap || {}).forEach(r => {
      if (counts[r] !== undefined) {
        counts[r]++;
        total++;
      }
    });
    let topReason = null;
    let topCount = 0;
    MISTAKE_REASONS.forEach(mr => {
      if (counts[mr.id] > topCount) {
        topCount = counts[mr.id];
        topReason = mr;
      }
    });
    return { counts, total, topReason, topCount };
  }

  // =========================================================================
  // M6: SIDE-BY-SIDE TRAP DIFF FINDER
  // =========================================================================
  const TRAP_PAIRS = [
    ["molarity", "molality"],
    ["empirical", "molecular"],
    ["endothermic", "exothermic"],
    ["oxidized", "reduced"],
    ["oxidizing", "reducing"],
    ["paramagnetic", "diamagnetic"],
    ["homogeneous", "heterogeneous"],
    ["cation", "anion"],
    ["atoms", "molecules"],
    ["molecules", "moles"],
    ["g/cm³", "kg/m³"],
    ["°c", "k"],
    ["°f", "k"],
    ["strong", "weak"],
    ["not", "correct"],
    ["incorrect", "correct"],
    ["except", "only"]
  ];

  function findTrapTwinQuestion(q, allQuestionsList) {
    if (!q || !Array.isArray(allQuestionsList)) return null;
    const wordsA = new Set(String(q.question || "").toLowerCase().match(/[a-z]{3,}/g) || []);
    if (wordsA.size === 0) return null;

    let bestMatch = null;
    let bestScore = -1;

    for (let cand of allQuestionsList) {
      if (!cand || cand.id === q.id || cand.chapter !== q.chapter) continue;
      if (cand.question === q.question) continue;
      const wordsB = new Set(String(cand.question || "").toLowerCase().match(/[a-z]{3,}/g) || []);
      let overlap = 0;
      wordsA.forEach(w => { if (wordsB.has(w)) overlap++; });
      const union = wordsA.size + wordsB.size - overlap;
      const jaccard = union > 0 ? overlap / union : 0;
      // Sweet spot: very similar structure (0.35 .. 0.92) but NOT identical!
      if (jaccard >= 0.32 && jaccard <= 0.93 && jaccard > bestScore) {
        bestScore = jaccard;
        bestMatch = cand;
      }
    }
    if (!bestMatch) return null;

    // Highlight differing words in red between q.question and bestMatch.question
    const setA = new Set(String(q.question).toLowerCase().split(/\s+/));
    const setB = new Set(String(bestMatch.question).toLowerCase().split(/\s+/));

    function highlightDiffTokens(str, otherSet) {
      return String(str).split(/(\s+)/).map(tok => {
        if (/^\s+$/.test(tok) || !tok) return tok;
        const clean = tok.toLowerCase();
        const escaped = tok.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        if (!otherSet.has(clean) && tok.length >= 1) {
          return `<span class="trap-word">${escaped}</span>`;
        }
        return escaped;
      }).join("");
    }

    return {
      twin: bestMatch,
      similarityPct: Math.round(bestScore * 100),
      htmlCurrent: highlightDiffTokens(q.question, setB),
      htmlTwin: highlightDiffTokens(bestMatch.question, setA)
    };
  }

  // =========================================================================
  // #9: QUESTION IMPORTANCE RATING (★★★ / ★★ / ★)
  // =========================================================================
  function getQuestionImportanceStars(q) {
    if (!q) return 2;
    if (q.isConcise) return 3; // Concise high-yield bank = ★★★ core exam concepts
    const txt = String(q.question || "").toLowerCase();
    // Multi-concept & high-frequency exam staples get ★★★
    if (/limiting|yield|molarity|molality|freezing|boiling|osmotic|quantum|wavelength|enthalpy|Δh|Δe|titrat|oxidation|partial pressure|density/.test(txt)) {
      return 3;
    }
    if ((q.qnum || 1) % 3 === 0) return 3;
    return 2;
  }

  // =========================================================================
  // #11: PROGRESSIVE STEP-BY-STEP EXPLANATION SPLITTER
  // =========================================================================
  function splitExplanationSteps(explanationAr) {
    const raw = String(explanationAr || "").trim();
    if (!raw) return [];
    if (raw.includes("←")) {
      const parts = raw.split("←").map(s => s.trim()).filter(Boolean);
      if (parts.length >= 2) return parts;
    }
    const sentences = raw.split(/(?<=[.؛])\s+/).map(s => s.trim()).filter(Boolean);
    if (sentences.length >= 2) return sentences;
    const commaParts = raw.split(/،\s+(?=و|ثم|حيث|بالتعويض|لذا|إذن|فتكون)/).map(s => s.trim()).filter(Boolean);
    return commaParts.length >= 2 ? commaParts : [raw];
  }

  // =========================================================================
  // #21 + #25: ANKI SM-2 SPACED REPETITION ENGINE
  // =========================================================================
  function rateAnkiCard(ankiMap, qid, difficulty) {
    const now = Date.now();
    const prev = (ankiMap && ankiMap[qid]) || { reps: 0, intervalDays: 0, ease: 2.5, dueAt: 0 };
    let { reps, intervalDays, ease } = prev;

    const qScore = difficulty === "easy" ? 5 : difficulty === "good" ? 4 : 2;
    if (qScore < 3) {
      reps = 0;
      intervalDays = 0.04; // ~1 hour review for "صعب"
    } else {
      if (reps === 0) intervalDays = difficulty === "easy" ? 3 : 1;
      else if (reps === 1) intervalDays = difficulty === "easy" ? 6 : 3;
      else intervalDays = Math.round(intervalDays * ease * (difficulty === "easy" ? 1.25 : 1));
      reps++;
    }
    ease = Math.max(1.3, ease + (0.1 - (5 - qScore) * (0.08 + (5 - qScore) * 0.02)));
    const dueAt = now + Math.round(intervalDays * 86400000);

    const updated = { reps, intervalDays, ease: Math.round(ease * 100) / 100, dueAt, lastRated: difficulty };
    ankiMap[qid] = updated;
    return updated;
  }

  // =========================================================================
  // #23: HIGH-YIELD FLASHCARDS DECK (ALL 8 CHAPTERS)
  // =========================================================================
  const FLASHCARDS_DECK = [
    { ch: 1, front: "تحويل درجات الحرارة بين °C و K و °F", back: "K = °C + 273.15  |  °F = 1.8(°C) + 32  |  يتساوى °C و °F عند −40°" },
    { ch: 1, front: "قواعد التقريب في الأرقام المعنوية (الجمع مقابل الضرب)", back: "في الجمع والطرح: أقل منازل عشرية بعد الفاصلة • في الضرب والقسمة: أقل عدد أرقام معنوية إجمالاً" },
    { ch: 1, front: "تحويل الكثافة من g/cm³ إلى وحدة النظام الدولي kg/m³", back: "نضرب في 1000 مباشرة (مثال: 11.4 g/cm³ = 11400 kg/m³)" },
    { ch: 2, front: "حساب البروتونات والنيوترونات والإلكترونات في الأيون", back: "p = العدد الذري Z  |  n = A − Z  |  e = Z − الشحنة (نطرح الموجبة ونجمع السالبة)" },
    { ch: 2, front: "العناصر السبعة ثنائية الذرة في الطبيعة (Diatomic)", back: "H₂ , N₂ , O₂ , F₂ , Cl₂ , Br₂ , I₂ — بينما الغازات النبيلة أحادية الذرة (He, Ne, Ar...)" },
    { ch: 2, front: "سلسلة أنيونات الكلور الأكسجينية وأحماضها", back: "ClO₄⁻ perchlorate (HClO₄) • ClO₃⁻ chlorate (HClO₃) • ClO₂⁻ chlorite (HClO₂) • ClO⁻ hypochlorite (HClO)" },
    { ch: 3, front: "كيف تحدّد المتفاعل المحدّد (Limiting Reactant) بأسرع طريقة؟", back: "احسب مولات كل متفاعل واقسمها على معامله في المعادلة الموزونة؛ الناتج الأصغر هو المتفاعل المحدّد!" },
    { ch: 3, front: "قانون نسبة المردود المئوية (% Yield)", back: "% Yield = (Actual Yield / Theoretical Yield) × 100%" },
    { ch: 3, front: "العلاقة بين المولات والكتلة وعدد الذرات", back: "n = m / Mwt  |  عدد الجزيئات = n × 6.022×10²³  |  انتبه للضرب في عدد ذرات العنصر داخل الصيغة!" },
    { ch: 4, front: "الأحماض القوية الستة في CHEM 101", back: "HCl , HBr , HI , HNO₃ , H₂SO₄ , HClO₄ — أما HF و CH₃COOH و H₃PO₄ فأحماض ضعيفة!" },
    { ch: 4, front: "تفاعل عدم التناسب (Disproportionation Reaction)", back: "تفاعل أكسدة واختزال يتأكسد فيه نفس العنصر ويُختزل في آنٍ واحد (مثل Cl₂ → Cl⁻ + ClO⁻)" },
    { ch: 4, front: "قانون التخفيف والمعايرة الحجمية", back: "التخفيف: M₁V₁ = M₂V₂  |  المعايرة: (M_a · V_a) / a = (M_b · V_b) / b حسب معاملات المعادلة الموزونة" },
    { ch: 5, front: "قانون الغاز المثالي وكثافة الغاز والكتلة المولية", back: "PV = nRT (R = 0.08206 L·atm/mol·K)  |  d = P·M / (R·T)  |  عند STP: 1 mol = 22.414 L" },
    { ch: 5, front: "قانون جراهام للتدفق والانتشار + السرعة الجذرية u_rms", back: "r₁ / r₂ = √(M₂ / M₁)  |  u_rms = √(3RT / M) مع R = 8.314 و M بالكيلوجرام/مول (kg/mol)!" },
    { ch: 5, front: "متى يسلك الغاز الحقيقي سلوكاً مثالياً؟ ومتى ينحرف؟", back: "أقرب للمثالية: حرارة عالية وضغط منخفض (High T, Low P) • أشد انحراف: حرارة منخفضة وضغط عالٍ" },
    { ch: 6, front: "إشارات الحرارة q والشغل w في القانون الأول ΔE = q + w", back: "q موجبة (ماص) وسالبة (طارد) • w = −PΔV موجبة عند انضغاط الغاز وسالبة عند تمدده (شغل يبذله النظام)" },
    { ch: 6, front: "العلاقة بين ΔH و ΔE للتفاعلات الغازية", back: "ΔH = ΔE + Δn_g · R · T (حيث R = 8.314×10⁻³ kJ/mol·K و Δn_g = مولات غازات النواتج − المتفاعلات)" },
    { ch: 7, front: "قواعد أعداد الكم الأربعة (n, l, m_l, m_s)", back: "n ≥ 1  |  0 ≤ l ≤ n−1  |  −l ≤ m_l ≤ +l  |  m_s = ±½  |  عدد الأفلاك في المستوى الرئيسي = n² وسعته = 2n²" },
    { ch: 7, front: "طاقة الفوتون وطول موجة دي برولي", back: "E = hν = hc / λ  |  دي برولي: λ = h / (m · v) مع الكتلة m بالكيلوجرام والسرعة بـ m/s" },
    { ch: 7, front: "استثناءا التوزيع الإلكتروني الأشهر في الكروم والنحاس", back: "Cr (24): [Ar] 4s¹ 3d⁵  |  Cu (29): [Ar] 4s¹ 3d¹⁰ (استقرار الامتلاء النصفي والكامل لـ d)" },
    { ch: 8, front: "قوانين الخواص التجميعية الأربعة للمحاليل", back: "راؤول: P = X_solvent·P°  |  ΔT_b = i·K_b·m  |  ΔT_f = i·K_f·m  |  الأسموزية: π = i·M·R·T" },
    { ch: 8, front: "الفرق الجوهري بين المولارية (M) والمولالية (m)", back: "M = mol / L(محلول) تتأثر بالحرارة • m = mol / kg(مذيب) لا تتأثر بالحرارة؛ وللتحويل بينهما نحتاج الكثافة d" }
  ];

  // =========================================================================
  // MINI CHEM LAB — 1) MATRIX CHEMICAL EQUATION BALANCER
  // =========================================================================
  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b) { const t = b; b = a % b; a = t; }
    return a || 1;
  }
  function lcm(a, b) {
    return Math.abs((a * b) / gcd(a, b));
  }

  function balanceChemicalEquation(rawEq) {
    const tools = window.CHEM101_TOOLS;
    if (!tools) return { ok: false, error: "أدوات الصيغ غير محمّلة" };
    const clean = String(rawEq || "").trim().replace(/⟶|→|=>|=/g, "->");
    const sides = clean.split("->");
    if (sides.length !== 2) {
      return { ok: false, error: "اكتب المعادلة بطرفين يفصل بينهما سهم مثل: C4H10 + O2 -> CO2 + H2O" };
    }

    const parseSide = (str) => str.split("+").map(s => s.trim().replace(/^\d+\s*/, "")).filter(Boolean);
    const leftFormulas = parseSide(sides[0]);
    const rightFormulas = parseSide(sides[1]);
    if (!leftFormulas.length || !rightFormulas.length) {
      return { ok: false, error: "تأكد من كتابة المتفاعلات والنواتج بشكل صحيح" };
    }

    const allFormulas = [...leftFormulas, ...rightFormulas];
    const speciesMaps = [];
    const elementSet = new Set();

    for (let i = 0; i < allFormulas.length; i++) {
      const mm = tools.calculateMolarMass(allFormulas[i]);
      if (!mm.ok) return { ok: false, error: `خطأ في الصيغة (${allFormulas[i]}): ${mm.error}` };
      const map = {};
      mm.breakdown.forEach(b => {
        map[b.sym] = b.count;
        elementSet.add(b.sym);
      });
      speciesMaps.push(map);
    }

    const elements = Array.from(elementSet);
    const cols = allFormulas.length;
    const rows = elements.length;

    // Build matrix M (rows x cols): positive for reactants, negative for products
    const M = elements.map(el =>
      speciesMaps.map((smap, cIdx) => {
        const cnt = smap[el] || 0;
        return cIdx < leftFormulas.length ? cnt : -cnt;
      })
    );

    // Exact floating Gaussian elimination to RREF, setting last variable = 1
    const mat = M.map(r => r.slice());
    let lead = 0;
    const pivotCols = [];
    for (let r = 0; r < rows && lead < cols - 1; r++) {
      let i = r;
      while (i < rows && Math.abs(mat[i][lead]) < 1e-9) {
        i++;
      }
      if (i === rows) {
        lead++;
        r--;
        continue;
      }
      [mat[r], mat[i]] = [mat[i], mat[r]];
      const lv = mat[r][lead];
      for (let j = 0; j < cols; j++) mat[r][j] /= lv;
      for (let k = 0; k < rows; k++) {
        if (k !== r && Math.abs(mat[k][lead]) > 1e-9) {
          const factor = mat[k][lead];
          for (let j = 0; j < cols; j++) mat[k][j] -= factor * mat[r][j];
        }
      }
      pivotCols.push({ row: r, col: lead });
      lead++;
    }

    // Set free column (cols - 1) = 1 and solve pivot columns
    const rawCoeffs = new Array(cols).fill(1);
    pivotCols.forEach(({ row, col }) => {
      let sumOther = 0;
      for (let j = col + 1; j < cols; j++) {
        sumOther += mat[row][j] * rawCoeffs[j];
      }
      rawCoeffs[col] = -sumOther;
    });

    if (rawCoeffs.some(c => !(c > 1e-6) || !Number.isFinite(c))) {
      return { ok: false, error: "تعذّر موازنة المعادلة كيميائياً — تأكد من وجود جميع العناصر في الطرفين بشكل صحيح." };
    }

    // Rationalize decimals into smallest integers (test denominators 1..60)
    let scale = 1;
    for (let c of rawCoeffs) {
      let bestDen = 1;
      for (let d = 1; d <= 60; d++) {
        if (Math.abs(c * d - Math.round(c * d)) < 1e-4) {
          bestDen = d;
          break;
        }
      }
      scale = lcm(scale, bestDen);
    }

    let intCoeffs = rawCoeffs.map(c => Math.round(c * scale));
    const commonGcd = intCoeffs.reduce((acc, v) => gcd(acc, v), intCoeffs[0]);
    intCoeffs = intCoeffs.map(v => v / commonGcd);

    // Verify exact atom conservation
    for (let el of elements) {
      let net = 0;
      for (let cIdx = 0; cIdx < cols; cIdx++) {
        const sign = cIdx < leftFormulas.length ? 1 : -1;
        net += sign * intCoeffs[cIdx] * (speciesMaps[cIdx][el] || 0);
      }
      if (net !== 0) {
        return { ok: false, error: `المعادلة غير قابلة للموازنة بالنسبة للعنصر (${el}).` };
      }
    }

    const formatSpecies = (f, coeff) => {
      const subF = f.replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
      return `<span class="chem-ltr"><strong style="color:var(--accent);">${coeff > 1 ? coeff + " " : "1 "}</strong>${subF}</span>`;
    };

    const leftHtml = leftFormulas.map((f, idx) => formatSpecies(f, intCoeffs[idx])).join(" + ");
    const rightHtml = rightFormulas.map((f, idx) => formatSpecies(f, intCoeffs[leftFormulas.length + idx])).join(" + ");

    return {
      ok: true,
      coefficients: intCoeffs,
      balancedHtml: `${leftHtml} &nbsp;⟶&nbsp; ${rightHtml}`
    };
  }

  // =========================================================================
  // MINI CHEM LAB — 2) AUFBAU & HUND ORBITAL BOX DRAWER (Z = 1..118)
  // =========================================================================
  const SUBSHELL_ORDER = [
    ["1s", 2], ["2s", 2], ["2p", 6], ["3s", 2], ["3p", 6],
    ["4s", 2], ["3d", 10], ["4p", 6], ["5s", 2], ["4d", 10],
    ["5p", 6], ["6s", 2], ["4f", 14], ["5d", 10], ["6p", 6],
    ["7s", 2], ["5f", 14], ["6d", 10], ["7p", 6]
  ];
  const ANOMALIES = {
    24: { "4s": 1, "3d": 5 },  // Cr
    29: { "4s": 1, "3d": 10 }, // Cu
    42: { "5s": 1, "4d": 5 },  // Mo
    47: { "5s": 1, "4d": 10 }  // Ag
  };

  function buildOrbitalDiagram(zInput) {
    const z = Math.max(1, Math.min(118, parseInt(zInput, 10) || 26));
    const elArr = (window.CHEM101_ELEMENTS || []).find(e => e[0] === z) || [26, "Fe", "Iron", 55.845];
    let rem = z;
    const filled = [];

    for (let [name, cap] of SUBSHELL_ORDER) {
      if (rem <= 0) break;
      const take = Math.min(cap, rem);
      filled.push({ name, cap, count: take });
      rem -= take;
    }

    if (ANOMALIES[z]) {
      const ov = ANOMALIES[z];
      filled.forEach(s => {
        if (ov[s.name] !== undefined) s.count = ov[s.name];
      });
    }

    let totalUnpaired = 0;
    const subshellBoxes = filled.map(s => {
      const numOrbitals = s.cap / 2;
      const boxes = new Array(numOrbitals).fill("");
      // Hund's Rule: fill singly with ↑ first, then pair with ↓
      for (let e = 0; e < s.count; e++) {
        if (e < numOrbitals) boxes[e] = "↑";
        else boxes[e - numOrbitals] = "↑↓";
      }
      boxes.forEach(b => { if (b === "↑") totalUnpaired++; });
      return {
        name: s.name,
        count: s.count,
        supText: `${s.name}<sup>${s.count}</sup>`,
        boxes
      };
    });

    const maxShell = Math.max(...filled.map(s => Number(s.name[0])));
    const valenceElectrons = filled
      .filter(s => Number(s.name[0]) === maxShell)
      .reduce((acc, s) => acc + s.count, 0);

    return {
      z,
      sym: elArr[1],
      name: elArr[2],
      configHtml: subshellBoxes.map(b => b.supText).join(" "),
      unpaired: totalUnpaired,
      valence: valenceElectrons,
      magnetic: totalUnpaired > 0 ? "بارامغناطيسي (Paramagnetic)" : "دايامغناطيسي (Diamagnetic)",
      subshellBoxes
    };
  }

  // =========================================================================
  // M5: PERSONAL RESCUE SHEET PDF GENERATOR (2-Page Print View)
  // =========================================================================
  function openPersonalRescueSheet(stateObj, questionMap) {
    const mistakeIds = Object.keys((stateObj && stateObj.mistakes) || {}).filter(id => !!questionMap[id]);
    const answeredWrongIds = Object.keys((stateObj && stateObj.answered) || {})
      .filter(id => stateObj.answered[id] && !stateObj.answered[id].correct && !!questionMap[id]);
    const combinedIds = Array.from(new Set([...mistakeIds, ...answeredWrongIds]));

    const byCh = {};
    combinedIds.forEach(id => {
      const q = questionMap[id];
      if (!byCh[q.chapter]) byCh[q.chapter] = [];
      byCh[q.chapter].push(q);
    });

    const diag = getMistakeDiagnosisSummary((stateObj && stateObj.mistakeReasons) || {});
    let rowsHtml = "";
    if (combinedIds.length === 0) {
      rowsHtml = `<p style="padding:18px;border:1px solid #cbd5e1;border-radius:10px;">✨ لا توجد أخطاء مسجلة حالياً! حل المزيد من الأسئلة لتوليد ورقة الإنقاذ المخصصة لنقاط ضعفك.</p>`;
    } else {
      Object.keys(byCh).sort((a, b) => Number(a) - Number(b)).forEach(chNum => {
        const qs = byCh[chNum].slice(0, 12);
        rowsHtml += `<h3 style="margin:14px 0 6px;color:#0284c7;border-bottom:1.5px solid #e2e8f0;padding-bottom:4px;">الشابتر ${chNum} (${byCh[chNum].length} نقاط إنقاذ)</h3>`;
        qs.forEach(q => {
          const hint = window.CHEM101_TOOLS ? window.CHEM101_TOOLS.getSmartHint(q) : q.explanation_ar;
          const corrOpt = q.options[q.answer];
          rowsHtml += `
            <div style="margin-bottom:9px;padding:8px 11px;border:1px solid #cbd5e1;border-radius:8px;page-break-inside:avoid;">
              <div style="direction:ltr;text-align:left;font-size:12.5px;font-weight:600;color:#0f172a;">• ${q.question} <span style="color:#15803d;">[Ans: ${corrOpt}]</span></div>
              <div style="font-size:12px;color:#334155;margin-top:3px;">🔑 <strong>الخلاصة والقانون:</strong> ${hint}</div>
            </div>`;
        });
      });
    }

    const win = window.open("", "_blank");
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`<!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <title>ورقة الإنقاذ الشخصية — CHEM 101</title>
        <style>
          body { font-family: 'IBM Plex Sans Arabic', system-ui, sans-serif; color: #0f172a; padding: 24px; max-width: 860px; margin: 0 auto; line-height: 1.6; }
          .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0284c7; padding-bottom:10px; margin-bottom:14px; }
          @media print { .no-print { display: none !important; } body { padding: 8px; } }
        </style>
      </head>
      <body>
        <div class="hdr">
          <div>
            <h2 style="margin:0;">📄 ورقة الإنقاذ الشخصية قبل اختبار CHEM 101</h2>
            <div style="font-size:12px;color:#64748b;">مُجمّعة تلقائياً من أخطائك الشخصية فقط • الجهاز: ${(stateObj && stateObj.deviceId) || ""}</div>
          </div>
          <button class="no-print" onclick="window.print()" style="padding:8px 16px;background:#0284c7;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🖨️ طباعة / حفظ كـ PDF</button>
        </div>
        ${diag.topReason ? `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:8px 12px;border-radius:8px;font-size:13px;margin-bottom:12px;">⚠️ <strong>أكبر سبب مشخص لضياع درجاتك:</strong> ${diag.topReason.label} (${diag.topCount} مرات) — انتبه له جيداً في القاعة!</div>` : ""}
        ${rowsHtml}
      </body>
      </html>`);
    win.document.close();
  }

  window.CHEM101_WEAPONS = {
    applyPartialGlossingToHtml,
    deconstructQuestionM2,
    MISTAKE_REASONS,
    getMistakeDiagnosisSummary,
    findTrapTwinQuestion,
    getQuestionImportanceStars,
    splitExplanationSteps,
    rateAnkiCard,
    FLASHCARDS_DECK,
    balanceChemicalEquation,
    buildOrbitalDiagram,
    openPersonalRescueSheet
  };
})();
