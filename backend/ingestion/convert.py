from __future__ import annotations

import argparse
import asyncio
import io
import json
import logging
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path
from typing import Any

SKIP_EXT = {".mp4", ".mkv", ".avi", ".mov", ".webm", ".mp3", ".wav", ".m4a"}
PDF_EXT = {".pdf"}
TEXT_EXT = {".md", ".txt"}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"}

MIN_CHARS_PER_PAGE = 120
MIN_USABLE_CHARS = 30
OCR_DPI = 240

LOG = logging.getLogger("course_converter")


def is_gibberish_line(line: str) -> bool:
    s = line.strip()
    if len(s) < 10 or s.startswith(("```", "|", "#", "-", "*", ">", "!", "[")):
        return False

    suspicious = len(re.findall(r"[~¬¦§¨©ª«®¯±´µ¶·¸¹º»¼½¾¿]", s))
    if suspicious >= 4 and suspicious / len(s) > 0.08:
        return True

    tokens = s.split()
    if len(tokens) >= 8:
        single_alpha = sum(1 for t in tokens if len(t) == 1 and t.isalpha())
        if single_alpha / len(tokens) > 0.75:
            return True
    return False


def strip_html_and_noise(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"<!--\s*page:\s*(\d+)\s*-->", r"__PAGE_MARKER_\1__", text)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", text)

    output: list[str] = []
    in_code = False

    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("```"):
            in_code = not in_code
            output.append(line)
            continue

        if in_code:
            output.append(line)
            continue

        line = re.sub(r"</?[a-zA-Z][^>\n]{0,100}>", " ", line)
        line = re.sub(r"==>[^|\n]*?<==", "", line)
        low = line.strip().lower()

        if any(m in low for m in (
            "all rights reserved",
            "pearson education",
            "besterfield: quality control",
        )) or low == "pearson":
            continue

        if is_gibberish_line(line):
            continue

        output.append(line)

    result = "\n".join(output)
    return re.sub(r"__PAGE_MARKER_(\d+)__", r"<!-- page: \1 -->", result)


def clean(text: str, preserve_indent: bool = False) -> str:
    text = strip_html_and_noise(text)
    output: list[str] = []
    in_code = False

    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("```"):
            in_code = not in_code
            output.append(line.rstrip())
        elif in_code or preserve_indent or stripped.startswith("|"):
            output.append(line.rstrip())
        else:
            output.append(re.sub(r" {2,}", " ", stripped))

    result = "\n".join(output)
    result = re.sub(r"\n{3,}", "\n\n", result)
    return result.strip() + "\n" if result.strip() else ""


def real_len(text: str) -> int:
    cleaned = strip_html_and_noise(text)
    cleaned = re.sub(r"<!--\s*page:\s*\d+\s*-->", "", cleaned)
    cleaned = re.sub(r"[#*_\-•=|]", "", cleaned)
    return len(cleaned.strip())


def front_matter(course: str, section: str, source: str) -> str:
    return (
        "---\n"
        f"course: {json.dumps(course, ensure_ascii=False)}\n"
        f"section: {json.dumps(section, ensure_ascii=False)}\n"
        f"source: {json.dumps(source, ensure_ascii=False)}\n"
        "---\n\n"
    )


def preprocess_image(img: Any) -> Any:
    from PIL import Image, ImageOps, ImageStat, ImageFilter

    if img.mode != "RGB":
        img = img.convert("RGB")

    w, h = img.size
    if max(w, h) < 1600:
        img = img.resize((w * 2, h * 2), Image.Resampling.LANCZOS)

    gray = ImageOps.grayscale(img)
    stats = ImageStat.Stat(gray)
    extrema = gray.getextrema()
    if stats.mean[0] < 105 and (extrema[1] - extrema[0]) > 80:
        img = ImageOps.invert(img)

    return img.filter(ImageFilter.SHARPEN)


class OCR:
    def __init__(self, enabled: bool = True):
        self.ok = False
        self.problem = ""
        self._winocr = None
        self._langs: list[str] = []

        if not enabled:
            self.problem = "OCR disabled by --no-ocr"
            return

        if sys.platform != "win32":
            self.problem = "Windows Native OCR requires Windows"
            return

        try:
            import winocr
            self._winocr = winocr
            available = winocr.get_available_languages() if hasattr(winocr, "get_available_languages") else []
            ar = next((l for l in available if l.lower().startswith("ar")), "ar")
            en = next((l for l in available if l.lower().startswith("en")), "en-US")
            self._langs = [ar, en] if ar != en else [en]
            self.ok = True
        except ImportError:
            self.problem = "Missing dependency: pip install winocr pillow"
        except Exception as exc:
            self.problem = f"Windows OCR init failed: {exc}"

    def _recognize(self, img: Any, lang: str) -> str:
        res = asyncio.run(self._winocr.recognize_pil(img, lang=lang))
        lines: list[str] = []
        prev_bottom: float | None = None
        prev_height: float | None = None

        for line in getattr(res, "lines", []):
            words = getattr(line, "words", [])
            word_items: list[tuple[float, float, float, str]] = []

            for w in words:
                rect = getattr(w, "bounding_rect", None)
                w_text = getattr(w, "text", "").strip()
                if rect and w_text:
                    word_items.append((
                        float(rect.x),
                        float(rect.y),
                        float(rect.y) + float(rect.height),
                        w_text,
                    ))

            if word_items:
                top = min(item[1] for item in word_items)
                bottom = max(item[2] for item in word_items)
                height = max(1.0, bottom - top)

                if prev_bottom is not None and prev_height is not None:
                    if (top - prev_bottom) > max(14.0, prev_height * 1.4):
                        lines.append("")
                prev_bottom, prev_height = bottom, height

                joined_raw = "".join(item[3] for item in word_items)
                ar_chars = sum(1 for ch in joined_raw if "\u0600" <= ch <= "\u06FF")
                en_chars = sum(1 for ch in joined_raw if "a" <= ch.lower() <= "z")
                is_rtl = ar_chars > en_chars

                word_items.sort(key=lambda item: item[0], reverse=is_rtl)
                lines.append(" ".join(item[3] for item in word_items))
            else:
                text = getattr(line, "text", "").strip()
                if text:
                    lines.append(text)

        return "\n".join(lines)

    def image(self, img: Any) -> str:
        if not self.ok or self._winocr is None:
            return ""

        processed = preprocess_image(img)
        best_text = ""

        for lang in self._langs:
            try:
                candidate = self._recognize(processed, lang)
                if real_len(candidate) > real_len(best_text):
                    best_text = candidate
            except Exception as exc:
                LOG.debug("winocr (%s) failed: %s", lang, exc)

        return strip_html_and_noise(best_text)

    def pdf_page(self, page) -> str:
        from PIL import Image

        pixmap = page.get_pixmap(dpi=OCR_DPI, alpha=False)
        with Image.open(io.BytesIO(pixmap.tobytes("png"))) as image:
            return self.image(image)


def format_plain_paragraphs(raw: str) -> str:
    lines = [line.rstrip() for line in raw.replace("\r\n", "\n").replace("\r", "\n").splitlines()]
    output: list[str] = []
    buffer: list[str] = []

    def flush() -> None:
        if buffer:
            output.append(" ".join(p.strip() for p in buffer if p.strip()))
            buffer.clear()

    for line in lines:
        stripped = line.strip()
        if not stripped:
            flush()
            if output and output[-1] != "":
                output.append("")
            continue

        if re.match(r"^(?:[-*•]\s+|\d+[.)]\s+|[A-Z]\.\s+|\|)", stripped):
            flush()
            output.append(stripped)
            continue

        buffer.append(stripped)
        if stripped.endswith((".", "؟", "!", ":", ";")):
            flush()

    flush()
    return "\n".join(output).strip()


def convert_pdf(path: Path, ocr: OCR | None) -> tuple[str, int, int]:
    try:
        import pymupdf
    except ImportError:
        import fitz as pymupdf

    try:
        import pymupdf4llm
        markdown_pages = pymupdf4llm.to_markdown(str(path), page_chunks=True)
    except Exception as exc:
        LOG.warning("pymupdf4llm failed for %s; using PyMuPDF text: %s", path.name, exc)
        markdown_pages = None

    parts: list[str] = []
    ocr_pages = 0
    unreadable_pages = 0

    with pymupdf.open(str(path)) as document:
        for index, page in enumerate(document):
            raw_body = ""
            if markdown_pages and index < len(markdown_pages):
                chunk = markdown_pages[index]
                raw_body = (chunk.get("text") or "").strip() if isinstance(chunk, dict) else ""

            if real_len(raw_body) < MIN_USABLE_CHARS:
                try:
                    native_text = format_plain_paragraphs(page.get_text("text") or "")
                    if real_len(native_text) > real_len(raw_body):
                        raw_body = native_text
                except Exception:
                    LOG.exception("Native text extraction failed: %s page %d", path.name, index + 1)

            initial_length = real_len(raw_body)
            body = raw_body

            if initial_length < MIN_CHARS_PER_PAGE and ocr and ocr.ok:
                try:
                    ocr_text = ocr.pdf_page(page)
                    if real_len(ocr_text) > initial_length:
                        body = ocr_text
                        ocr_pages += 1
                except Exception as exc:
                    LOG.warning("OCR failed for %s page %d: %s", path.name, index + 1, exc)

            if real_len(body) < MIN_USABLE_CHARS:
                unreadable_pages += 1

            if body.strip():
                parts.append(f"<!-- page: {index + 1} -->\n\n{body.strip()}")

    return "\n\n".join(parts), ocr_pages, unreadable_pages


def convert_image(path: Path, ocr: OCR | None) -> str:
    if not (ocr and ocr.ok):
        reason = ocr.problem if ocr else "OCR not initialized"
        raise RuntimeError(f"Image OCR unavailable: {reason}")

    from PIL import Image

    with Image.open(path) as image:
        return ocr.image(image)


def convert_legacy_doc(path: Path) -> str:
    if sys.platform != "win32":
        raise RuntimeError("Legacy .doc requires Microsoft Word on Windows.")

    try:
        import win32com.client
    except ImportError as exc:
        raise RuntimeError("Legacy .doc requires pywin32 and Microsoft Word.") from exc

    word = None
    document = None
    try:
        word = win32com.client.DispatchEx("Word.Application")
        word.Visible = False
        word.DisplayAlerts = 0
        document = word.Documents.Open(str(path.resolve()), ReadOnly=True, AddToRecentFiles=False)
        return document.Content.Text.replace("\r\n", "\n").replace("\r", "\n\n")
    finally:
        if document is not None:
            try:
                document.Close(False)
            except Exception:
                LOG.exception("Could not close Word document: %s", path.name)
        if word is not None:
            try:
                word.Quit()
            except Exception:
                LOG.exception("Could not quit Word: %s", path.name)


def convert_other(path: Path) -> str:
    if path.suffix.lower() == ".doc":
        return convert_legacy_doc(path)

    try:
        from markitdown import MarkItDown
    except ImportError as exc:
        raise RuntimeError("Missing dependency: pip install markitdown[all]") from exc

    return MarkItDown().convert(str(path)).text_content or ""


def slugify(stem: str) -> str:
    return re.sub(r"[^\w\-]+", "-", stem, flags=re.UNICODE).strip("-").lower() or "document"


def unique_section_name(base: str, used: set[str]) -> str:
    candidate = base
    counter = 2
    while candidate in used:
        candidate = f"{base}-{counter}"
        counter += 1
    used.add(candidate)
    return candidate


def atomic_write(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_name = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            dir=path.parent,
            prefix=f".{path.stem}.",
            suffix=".tmp",
            delete=False,
        ) as tmp:
            tmp.write(content)
            tmp_name = tmp.name
        Path(tmp_name).replace(path)
    except Exception:
        if tmp_name:
            Path(tmp_name).unlink(missing_ok=True)
        raise


def convert_file(
    path: Path,
    out_dir: Path,
    course: str,
    ocr: OCR | None,
    used_sections: set[str],
    original_name: str | None = None,
) -> tuple[str, str]:
    ext = path.suffix.lower()
    if ext in SKIP_EXT:
        return "skipped", "video/audio format is not supported"

    note = ""
    status = "ok"

    try:
        if ext in PDF_EXT:
            body, ocr_pages, unreadable = convert_pdf(path, ocr)
            if ocr_pages:
                note = f"OCR used on {ocr_pages} page(s)"
            if unreadable:
                status = "warning"
                suffix = "" if (ocr and ocr.ok) else " (OCR unavailable or disabled)"
                note = (note + "; " if note else "") + f"{unreadable} page(s) with little/no text{suffix}"
        elif ext in IMAGE_EXT:
            body = convert_image(path, ocr)
            note = "OCR"
        elif ext in TEXT_EXT:
            body = path.read_text(encoding="utf-8-sig", errors="replace")
        else:
            body = convert_other(path)
    except Exception as exc:
        LOG.exception("Conversion failed: %s", path)
        return "failed", str(exc)

    if not body or not body.strip():
        return "failed", "no text extracted"

    # Use the original upload filename (not the temp file name) for the
    # section stem so the section id/title reflects the real file name.
    stem_source = original_name or path.name
    base = slugify(Path(stem_source).stem)
    section = unique_section_name(base, used_sections)
    if section != base:
        note = (note + "; " if note else "") + f"saved as {section}.md to avoid overwrite"

    output_file = out_dir / f"{section}.md"
    content = front_matter(course, section, stem_source) + clean(body, preserve_indent=(ext in TEXT_EXT))

    try:
        atomic_write(output_file, content)
    except Exception as exc:
        LOG.exception("Could not write output: %s", output_file)
        return "failed", f"output write failed: {exc}"

    return status, note


def is_relative_to(path: Path, parent: Path) -> bool:
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert course material to Markdown")
    parser.add_argument("input", type=Path, help="input folder (one subfolder per course)")
    parser.add_argument("output", type=Path, help="output folder for Markdown files")
    parser.add_argument("--course", help="only convert this course folder")
    parser.add_argument("--no-ocr", action="store_true", help="disable OCR")
    parser.add_argument("--log-level", choices=("DEBUG", "INFO", "WARNING", "ERROR"), default="WARNING")
    args = parser.parse_args()

    logging.basicConfig(level=getattr(logging, args.log_level), format="%(levelname)s: %(message)s")

    input_dir = args.input.expanduser().resolve()
    output_dir = args.output.expanduser().resolve()

    if not input_dir.is_dir():
        print(f"Input folder not found: {input_dir}")
        return 2

    if output_dir == input_dir or is_relative_to(output_dir, input_dir):
        print("Error: output folder must be outside the input folder.")
        return 2

    ocr = OCR(enabled=not args.no_ocr)
    if args.no_ocr:
        print("OCR disabled by request.\n")
    elif ocr.ok:
        print("OCR ready (Windows Native OCR).\n")
    else:
        print(f"WARNING: OCR unavailable. {ocr.problem}\n")

    courses = [d for d in sorted(input_dir.iterdir()) if d.is_dir()]
    if args.course:
        courses = [d for d in courses if d.name == args.course]

    if not courses:
        print("No matching course folders found. Expected input/<COURSE>/")
        return 2

    counts: Counter[str] = Counter()
    failed_files: list[str] = []

    for course_dir in courses:
        course = course_dir.name
        used_sections: set[str] = set()

        files = sorted(
            f for f in course_dir.rglob("*")
            if f.is_file() and not f.name.startswith((".", "~$"))
        )

        for file_path in files:
            status, note = convert_file(file_path, output_dir / course, course, ocr, used_sections)
            counts[status] += 1
            print(f"[{course}] {file_path.name}: {status}" + (f" - {note}" if note else ""))
            if status == "failed":
                failed_files.append(str(file_path))

    print("\nSummary:")
    for status in ("ok", "warning", "skipped", "failed"):
        print(f"  {status}: {counts[status]}")
    print(f"  total: {sum(counts.values())}")

    if failed_files:
        print("\nFailed files:")
        for failed in failed_files:
            print(f"  - {failed}")

    return 1 if counts["failed"] else 0


if __name__ == "__main__":
    raise SystemExit(main())