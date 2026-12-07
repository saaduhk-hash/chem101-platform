#!/usr/bin/env python3
"""
build_shatha_banks.py
=====================
توليد قاعدة بيانات «بنوك شذى» (أسئلة البنك الأساسي بعد استبعاد أسئلة البنك المختصر)
تلقائياً وبشكل مطابق 100% لبنية منصة CHEM 101 لتعمل مباشرة في Antigravity وعلى GitHub Pages
دون الحاجة لرفع ملفات الـ PDF الثمانية (80MB).

الاستخدام:
    python3 build_shatha_banks.py
    python3 build_shatha_banks.py --project-dir . --threshold 0.86
    python3 build_shatha_banks.py --pdfs-dir ./raw_pdfs/shatha

المخرجات:
    - data/shatha/ch1.json ... data/shatha/ch8.json
    - data/shatha_data.js  (يعرّف window.SHATHA_BANKS بنفس بنية window.CONCISE_BANKS)
    - data/shatha_report.json (تقرير تحقق ومقارنة الأعداد مع ملفات شذى الثمانية)
"""

from __future__ import annotations

import argparse
import copy
import difflib
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

# الأعداد المرجعية الدقيقة من ملفات بنوك شذى الثمانية (الإجمالي: 1,234 سؤالاً)
# ملاحظة: ch12_short_testbank_leftovers.pdf يوافق الشابتر 8 (المحاليل) في منهج كيم 101
PDF_TARGETS: dict[str, dict[str, Any]] = {
    "1": {"pdf": "ch1_short_testbank_leftovers.pdf", "pages": 182, "title": "Chapter 1"},
    "2": {"pdf": "ch2_short_testbank_leftovers.pdf", "pages": 230, "title": "Chapter 2"},
    "3": {"pdf": "ch3_short_testbank_leftovers.pdf", "pages": 231, "title": "Chapter 3"},
    "4": {"pdf": "ch4_short_testbank_sorted.pdf", "pages": 77, "title": "Chapter 4"},
    "5": {"pdf": "ch5_short_testbank_leftovers.pdf", "pages": 162, "title": "Chapter 5"},
    "6": {"pdf": "ch6_short_testbank_leftovers.pdf", "pages": 138, "title": "Chapter 6"},
    "7": {"pdf": "ch7_short_testbank_leftovers.pdf", "pages": 90, "title": "Chapter 7"},
    "8": {"pdf": "ch12_short_testbank_leftovers.pdf", "pages": 124, "title": "Chapter 8 (Ch 12)"},
}

CHAPTER_ALIASES = {
    "1": "1", "ch1": "1", "chapter1": "1", "chapter_1": "1",
    "2": "2", "ch2": "2", "chapter2": "2", "chapter_2": "2",
    "3": "3", "ch3": "3", "chapter3": "3", "chapter_3": "3",
    "4": "4", "ch4": "4", "chapter4": "4", "chapter_4": "4",
    "5": "5", "ch5": "5", "chapter5": "5", "chapter_5": "5",
    "6": "6", "ch6": "6", "chapter6": "6", "chapter_6": "6",
    "7": "7", "ch7": "7", "chapter7": "7", "chapter_7": "7",
    "8": "8", "ch8": "8", "chapter8": "8", "chapter_8": "8",
    "12": "8", "ch12": "8", "chapter12": "8", "chapter_12": "8",
}


def detect_project_root(explicit_dir: str | None) -> Path:
    if explicit_dir:
        return Path(explicit_dir).resolve()
    cwd = Path.cwd().resolve()
    if (cwd / "data").is_dir():
        return cwd
    script_dir = Path(__file__).resolve().parent
    if (script_dir / "data").is_dir():
        return script_dir
    if (script_dir.parent / "data").is_dir():
        return script_dir.parent
    return cwd


def canonical_chapter_key(raw_key: Any) -> str | None:
    s = str(raw_key).strip().lower().replace(" ", "")
    if s in CHAPTER_ALIASES:
        return CHAPTER_ALIASES[s]
    m = re.search(r"(\d+)", s)
    if m and m.group(1) in CHAPTER_ALIASES:
        return CHAPTER_ALIASES[m.group(1)]
    return None


def strip_js_comments(text: str) -> str:
    """يزيل تعليقات JS خارج السلاسل النصية لتهيئة التحويل إلى JSON."""
    out: list[str] = []
    i, n = 0, len(text)
    in_str: str | None = None
    while i < n:
        ch = text[i]
        if in_str:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
        else:
            if ch in ('"', "'"):
                in_str = ch
                out.append(ch)
                i += 1
            elif ch == "/" and i + 1 < n and text[i + 1] == "/":
                i += 2
                while i < n and text[i] != "\n":
                    i += 1
            elif ch == "/" and i + 1 < n and text[i + 1] == "*":
                i += 2
                while i + 1 < n and not (text[i] == "*" and text[i + 1] == "/"):
                    i += 1
                i += 2
            else:
                out.append(ch)
                i += 1
    return "".join(out)


def parse_js_or_json(path: Path) -> Any:
    raw = path.read_text(encoding="utf-8-sig").strip()
    if path.suffix.lower() == ".json":
        return json.loads(raw)

    cleaned = strip_js_comments(raw).strip()
    # استخراج أول بنية JSON بعد علامة '=' مثل window.CONCISE_BANKS = {...};
    eq_idx = cleaned.find("=")
    if eq_idx != -1:
        cleaned = cleaned[eq_idx + 1:].strip()
    cleaned = cleaned.rstrip(";").strip()
    # إزالة الفواصل الزائدة قبل الإغلاق إن وجدت
    cleaned = re.sub(r",(\s*[}\]])", r"\1", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        # محاولة استخراج أكبر كائن {...} أو مصفوفة [...]
        start = min(
            [idx for idx in (cleaned.find("{"), cleaned.find("[")) if idx != -1],
            default=-1,
        )
        end = max(cleaned.rfind("}"), cleaned.rfind("]"))
        if start != -1 and end > start:
            snippet = re.sub(r",(\s*[}\]])", r"\1", cleaned[start : end + 1])
            return json.loads(snippet)
        raise


def extract_question_list(node: Any) -> list[dict[str, Any]]:
    if isinstance(node, list):
        return [q for q in node if isinstance(q, dict)]
    if isinstance(node, dict):
        for key in ("questions", "items", "list", "data"):
            if isinstance(node.get(key), list):
                return [q for q in node[key] if isinstance(q, dict)]
    return []


def extract_chapters_map(payload: Any) -> tuple[dict[str, list[dict[str, Any]]], dict[str, dict[str, Any]]]:
    """يعيد قاموس (رقم الشابتر -> قائمة الأسئلة) + البيانات الوصفية لكل شابتر إن وجدت."""
    chapters: dict[str, list[dict[str, Any]]] = {}
    meta: dict[str, dict[str, Any]] = {}

    if isinstance(payload, dict):
        if isinstance(payload.get("chapters"), dict):
            payload = payload["chapters"]
        elif isinstance(payload.get("banks"), dict):
            payload = payload["banks"]

        for k, v in payload.items():
            ck = canonical_chapter_key(k)
            if not ck:
                continue
            qs = extract_question_list(v)
            if qs:
                chapters[ck] = qs
                if isinstance(v, dict):
                    meta[ck] = {mk: mv for mk, mv in v.items() if mk not in ("questions", "items", "list", "data")}
    elif isinstance(payload, list):
        # في حال كانت الأسئلة مسطّحة وبها حقل chapter
        for q in payload:
            if not isinstance(q, dict):
                continue
            ck = canonical_chapter_key(q.get("chapter") or q.get("ch") or q.get("chapter_id"))
            if ck:
                chapters.setdefault(ck, []).append(q)

    return chapters, meta


def load_main_bank(data_dir: Path) -> tuple[dict[str, list[dict[str, Any]]], dict[str, dict[str, Any]], str]:
    chapters: dict[str, list[dict[str, Any]]] = {}
    meta: dict[str, dict[str, Any]] = {}

    # 1) الأولوية لملفات data/ch1.json .. data/ch8.json (أو ch12.json)
    json_files = sorted(data_dir.glob("ch*.json"))
    for jf in json_files:
        ck = canonical_chapter_key(jf.stem)
        if not ck:
            continue
        payload = parse_js_or_json(jf)
        qs = extract_question_list(payload)
        if qs:
            chapters[ck] = qs
            if isinstance(payload, dict):
                meta[ck] = {mk: mv for mk, mv in payload.items() if mk not in ("questions", "items", "list", "data")}

    if chapters:
        return chapters, meta, "data/ch*.json"

    # 2) البديل: data/questions_data.js
    for candidate in ("questions_data.js", "main_data.js", "questions.json"):
        p = data_dir / candidate
        if p.exists():
            payload = parse_js_or_json(p)
            chapters, meta = extract_chapters_map(payload)
            if chapters:
                return chapters, meta, f"data/{candidate}"

    raise FileNotFoundError(
        f"لم يتم العثور على ملفات البنك الأساسي داخل {data_dir} "
        "(تأكد من وجود data/ch1.json..ch8.json أو data/questions_data.js)."
    )


def load_concise_bank(data_dir: Path) -> tuple[dict[str, list[dict[str, Any]]], str, str]:
    """يعيد (خريطة الشابترات، مصدر الملف، أسلوب البنية: 'list' أو 'object_with_questions')."""
    # 1) الأولوية لملف data/concise_data.js أو concise_data.js في جذر المشروع
    for search_dir, prefix in ((data_dir, "data/"), (data_dir.parent, "")):
        for candidate in ("concise_data.js", "concise_banks.js", "concise.json", "concise_data.json"):
            p = search_dir / candidate
            if p.exists():
                payload = parse_js_or_json(p)
                chapters, _ = extract_chapters_map(payload)
                shape = "list"
                if isinstance(payload, dict):
                    sample_val = next(iter(payload.values()), None)
                    if isinstance(sample_val, dict) and "questions" in sample_val:
                        shape = "object_with_questions"
                if chapters:
                    return chapters, f"{prefix}{candidate}", shape

    # 2) البديل: مجلد data/concise/ch*.json
    concise_dir = data_dir / "concise"
    if concise_dir.is_dir():
        chapters: dict[str, list[dict[str, Any]]] = {}
        for jf in sorted(concise_dir.glob("*.json")):
            ck = canonical_chapter_key(jf.stem)
            if ck:
                qs = extract_question_list(parse_js_or_json(jf))
                if qs:
                    chapters[ck] = qs
        if chapters:
            return chapters, "data/concise/*.json", "list"

    raise FileNotFoundError(
        f"لم يتم العثور على ملفات البنك المختصر داخل {data_dir} أو جذر المشروع "
        "(تأكد من وجود concise_data.js أو data/concise/*.json)."
    )


def get_question_text(q: dict[str, Any]) -> str:
    for field in ("question", "q", "text", "stem", "prompt", "question_text"):
        val = q.get(field)
        if isinstance(val, str) and val.strip():
            return val
    return ""


def normalize_text(text: str) -> str:
    if not text:
        return ""
    s = unicodedata.normalize("NFKC", text)
    # إزالة وسوم HTML مثل <sub> و <sup>
    s = re.sub(r"<[^>]+>", " ", s)
    # إزالة أرقام الأسئلة في البداية مثل "Q12." أو "12)" أو "12 -"
    s = re.sub(r"^\s*(?:q(?:uestion)?\s*)?\d+\s*[\.\)\-:]\s*", "", s, flags=re.IGNORECASE)
    s = s.lower()
    # توحيد علامات الترقيم والمسافات
    s = re.sub(r"[^\w\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def is_in_concise(
    norm_q: str,
    concise_exact: set[str],
    concise_list: list[str],
    threshold: float,
) -> tuple[bool, float]:
    if not norm_q:
        return False, 0.0
    if norm_q in concise_exact:
        return True, 1.0

    best_ratio = 0.0
    for c_norm in concise_list:
        if not c_norm:
            continue
        len_ratio = min(len(norm_q), len(c_norm)) / max(len(norm_q), len(c_norm))
        if len_ratio < threshold - 0.12:
            continue
        ratio = difflib.SequenceMatcher(None, norm_q, c_norm).ratio()
        if ratio > best_ratio:
            best_ratio = ratio
            if best_ratio >= threshold:
                return True, best_ratio
    return False, best_ratio


def optional_check_pdfs(pdfs_dir: Path | None) -> dict[str, int]:
    """يفحص عدد صفحات ملفات PDF الثمانية محلياً إن تم تمرير مجلدها."""
    if not pdfs_dir or not pdfs_dir.is_dir():
        return {}
    try:
        from pypdf import PdfReader  # type: ignore
    except ImportError:
        return {}

    counts: dict[str, int] = {}
    for ch, info in PDF_TARGETS.items():
        pdf_path = pdfs_dir / info["pdf"]
        if pdf_path.exists():
            reader = PdfReader(str(pdf_path))
            counts[ch] = len(reader.pages)
    return counts


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    parser = argparse.ArgumentParser(
        description="توليد ملفات بنوك شذى (البنك الأساسي بدون البنك المختصر) لمنصة CHEM 101."
    )
    parser.add_argument("--project-dir", default=None, help="مسار مجلد مشروع المنصة (يُكتشف تلقائياً).")
    parser.add_argument("--threshold", type=float, default=0.907, help="حد التشابه النصي لاستبعاد أسئلة المختصر (الافتراضي المعاير: 0.907).")
    parser.add_argument("--pdfs-dir", default=None, help="(اختياري) مسار مجلد ملفات PDF الثمانية للتحقق من أعداد الصفحات.")
    parser.add_argument("--keep-original-ids", action="store_true", help="الإبقاء على أرقام الأسئلة الأصلية دون إعادة ترقيم.")
    args = parser.parse_args()

    root = detect_project_root(args.project_dir)
    data_dir = root / "data"
    if not data_dir.is_dir():
        print(f"[خطأ] لم يتم العثور على مجلد البيانات: {data_dir}", file=sys.stderr)
        return 1

    main_bank, main_meta, main_src = load_main_bank(data_dir)
    concise_bank, concise_src, concise_shape = load_concise_bank(data_dir)
    local_pdf_counts = optional_check_pdfs(Path(args.pdfs_dir) if args.pdfs_dir else None)

    shatha_dir = data_dir / "shatha"
    shatha_dir.mkdir(parents=True, exist_ok=True)

    shatha_js_payload: dict[str, Any] = {}
    report_chapters: dict[str, Any] = {}
    total_main = total_concise = total_removed = total_shatha = 0

    print("=" * 78)
    print("  مولّد بنوك شذى — CHEM 101 Platform")
    print(f"  المصدر الأساسي  : {main_src}")
    print(f"  المصدر المختصر  : {concise_src}")
    print(f"  حد التطابق      : {args.threshold}")
    print("=" * 78)
    print(f"{'الشابتر':<10} | {'الأساسي':>8} | {'المختصر':>8} | {'المستبعد':>8} | {'بنك شذى':>8} | {'هدف PDF':>8} | {'الفرق':>6}")
    print("-" * 78)

    for ch in sorted(main_bank.keys(), key=lambda x: int(x)):
        main_qs = main_bank[ch]
        concise_qs = concise_bank.get(ch, [])

        concise_norms = [normalize_text(get_question_text(q)) for q in concise_qs]
        concise_exact = set(n for n in concise_norms if n)

        kept: list[dict[str, Any]] = []
        removed_count = 0

        for q in main_qs:
            nq = normalize_text(get_question_text(q))
            matched, _ = is_in_concise(nq, concise_exact, concise_norms, args.threshold)
            if matched:
                removed_count += 1
            else:
                q_copy = copy.deepcopy(q)
                if not args.keep_original_ids:
                    if "id" in q_copy and "original_id" not in q_copy:
                        q_copy["original_id"] = q_copy["id"]
                    q_copy["id"] = len(kept) + 1
                q_copy["bank"] = "shatha"
                kept.append(q_copy)

        # حفظ JSON مستقل لكل شابتر في data/shatha/ch{N}.json
        ch_json_path = shatha_dir / f"ch{ch}.json"
        ch_json_path.write_text(
            json.dumps(kept, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        # تجهيز بنية window.SHATHA_BANKS مطابقة لبنية concise_data.js ("ch1".."ch8")
        ch_key = f"ch{ch}"
        if concise_shape == "object_with_questions":
            entry = copy.deepcopy(main_meta.get(ch, {}))
            entry["questions"] = kept
            shatha_js_payload[ch_key] = entry
        else:
            shatha_js_payload[ch_key] = kept

        target_pages = local_pdf_counts.get(ch, PDF_TARGETS.get(ch, {}).get("pages", 0))
        diff = len(kept) - target_pages

        total_main += len(main_qs)
        total_concise += len(concise_qs)
        total_removed += removed_count
        total_shatha += len(kept)

        report_chapters[ch] = {
            "main_count": len(main_qs),
            "concise_count": len(concise_qs),
            "removed_count": removed_count,
            "shatha_count": len(kept),
            "pdf_target_pages": target_pages,
            "diff_vs_pdf": diff,
            "source_pdf": PDF_TARGETS.get(ch, {}).get("pdf", ""),
            "output_json": f"data/shatha/ch{ch}.json",
        }

        diff_str = f"{diff:+d}" if target_pages else "N/A"
        print(
            f"Ch {ch:<7} | {len(main_qs):>8} | {len(concise_qs):>8} | "
            f"{removed_count:>8} | {len(kept):>8} | {target_pages:>8} | {diff_str:>6}"
        )

    # كتابة data/shatha_data.js للعمل المباشر عبر file:// و GitHub Pages
    js_path = data_dir / "shatha_data.js"
    js_header = (
        "// Auto-generated by build_shatha_banks.py — بنوك شذى (الأسئلة المتبقية من البنك الأساسي)\n"
        "// Do not edit manually; re-run python3 build_shatha_banks.py after any data update.\n"
    )
    js_body = f"window.SHATHA_BANKS = {json.dumps(shatha_js_payload, ensure_ascii=False, indent=2)};\n"
    js_path.write_text(js_header + js_body, encoding="utf-8")

    # كتابة تقرير التحقق
    report_path = data_dir / "shatha_report.json"
    report = {
        "bank_name": "بنوك شذى",
        "main_source": main_src,
        "concise_source": concise_src,
        "threshold": args.threshold,
        "totals": {
            "main": total_main,
            "concise": total_concise,
            "removed": total_removed,
            "shatha": total_shatha,
            "pdf_target": sum(v["pages"] for v in PDF_TARGETS.values()),
        },
        "chapters": report_chapters,
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print("-" * 78)
    print(
        f"{'الإجمالي':<10} | {total_main:>8} | {total_concise:>8} | "
        f"{total_removed:>8} | {total_shatha:>8} | {report['totals']['pdf_target']:>8} | "
        f"{total_shatha - report['totals']['pdf_target']:+d}"
    )
    print("=" * 78)
    print(f"[تم] تم إنشاء: {js_path.relative_to(root)}")
    print(f"[تم] تم إنشاء: {shatha_dir.relative_to(root)}/ch1.json .. ch8.json")
    print(f"[تم] تم إنشاء: {report_path.relative_to(root)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
