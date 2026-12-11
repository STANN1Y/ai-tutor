"""
Contract (block layer kept + Part 1 integration):
    list_courses(root)        -> list[Path]      one folder per course (processed_md/<COURSE>)
    list_files(course_dir)    -> list[Path]      all .md files of one course
    file_hash(path)           -> str
    parse_blocks(text)        -> list[Block]     Markdown blocks of one type
    chunk_file(path)          -> list[Document]  metadata: course, section, source, file, page, hash, chunk_index
"""
import hashlib
import json
import re
from dataclasses import dataclass
from pathlib import Path

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

CHUNK_SIZE = 1500
CHUNK_OVERLAP = 150

splitter = RecursiveCharacterTextSplitter(
    chunk_size=CHUNK_SIZE,
    chunk_overlap=CHUNK_OVERLAP,
)

# ── أنماط التصنيف ──────────────────────────────────────────────
FENCE_RE   = re.compile(r"^\s*```")                      # بداية/نهاية كود
HEADING_RE = re.compile(r"^#{1,6}\s+")                   # # عنوان
LIST_RE    = re.compile(r"^\s*(?:[-*+]|\d{1,9}[.)])\s+") # عنصر قائمة
HR_RE      = re.compile(r"^\s*(?:-{3,}|\*{3,}|_{3,})\s*$")
QUOTE_RE   = re.compile(r"^\s*>")
SETEXT_RE  = re.compile(r"^\s*(?:=+|-+)\s*$")            # عنوان من نوع setext
TABLE_SEP_RE = re.compile(r"^\s*\|?[\s:\-|]+\|?\s*$")    # صف الفاصل |---|---|


@dataclass
class Block:
    type: str          # code | table | list | heading | quote | hr | paragraph | frontmatter
    text: str


# ── الخطوة 1: تقسيم الملف إلى بلوكات ─────────────────────────────
def parse_blocks(text: str) -> list[Block]:
    lines = text.splitlines()
    blocks: list[Block] = []
    i, n = 0, len(lines)

    # frontmatter: يجب أن يبدأ الملف بـ ---
    if n >= 2 and lines[0].strip() == "---":
        j = 1
        while j < n and lines[j].strip() != "---":
            j += 1
        if j < n:
            blocks.append(Block("frontmatter", "\n".join(lines[: j + 1])))
            i = j + 1

    while i < n:
        line = lines[i]

        # تخطي الأسطر الفارغة
        if not line.strip():
            i += 1
            continue

        # أ) بلوك كود: من ``` إلى ```
        if FENCE_RE.match(line):
            buf = [line]
            i += 1
            while i < n and not FENCE_RE.match(lines[i]):
                buf.append(lines[i])
                i += 1
            if i < n:                      # سطر إغلاق ```
                buf.append(lines[i])
                i += 1
            blocks.append(Block("code", "\n".join(buf)))
            continue

        # ب) عنوان Markdown العادي
        if HEADING_RE.match(line):
            blocks.append(Block("heading", line.rstrip()))
            i += 1
            continue

        # ج) عنوان setext: سطر نصي ثم === أو ---
        if (
                i + 1 < n
                and SETEXT_RE.match(lines[i + 1])
                and lines[i].strip()
        ):
            blocks.append(Block("heading", lines[i].rstrip() + "\n" + lines[i + 1].rstrip()))
            i += 2
            continue
        # د) خط أفقي
        if HR_RE.match(line):
            blocks.append(Block("hr", line.rstrip()))
            i += 1
            continue

        # هـ) اقتباس
        if QUOTE_RE.match(line):
            buf = []
            while i < n and QUOTE_RE.match(lines[i]):
                buf.append(lines[i].rstrip())
                i += 1
            blocks.append(Block("quote", "\n".join(buf)))
            continue

        # و) قائمة: العناصر + الأسطر المسافة بادئة التابعة لها
        if LIST_RE.match(line):
            buf = []
            while i < n:
                cur = lines[i]
                if not cur.strip():
                    break
                if LIST_RE.match(cur) or (cur.startswith((" ", "\t"))):
                    buf.append(cur.rstrip())
                    i += 1
                else:
                    break
            blocks.append(Block("list", "\n".join(buf)))
            continue

        # ز) جدول: أسطر متتالية تحتوي على |
        if "|" in line:
            buf = []
            while i < n and "|" in lines[i] and lines[i].strip():
                buf.append(lines[i].rstrip())
                i += 1
            blocks.append(Block("table", "\n".join(buf)))
            continue

        # ح) فقرة: كل شيء آخر حتى سطر فارغ أو بداية بلوك جديد
        buf = []
        while i < n and lines[i].strip():
            cur = lines[i]
            if (
                FENCE_RE.match(cur)
                or HEADING_RE.match(cur)
                or LIST_RE.match(cur)
                or QUOTE_RE.match(cur)
                or HR_RE.match(cur)
                or "|" in cur
                or (buf and i + 1 < n and SETEXT_RE.match(lines[i + 1]))
            ):
                break
            buf.append(cur.rstrip())
            i += 1
        blocks.append(Block("paragraph", "\n".join(buf)))

    return blocks


# ── خطوات مساعدة لتقسيم البلوكات الكبيرة بطريقة فعّالة ─────────────
def _split_code(block: Block, size: int) -> list[Block]:
    """تقسيم الكود بالأسطر مع تكرار السطر الأخير overlap."""
    lines = block.text.splitlines()
    parts, cur = [], []
    for ln in lines:
        cand = cur + [ln]
        if len("\n".join(cand)) <= size or not cur:
            cur = cand
        else:
            parts.append("\n".join(cur))
            cur = [ln]
    if cur:
        parts.append("\n".join(cur))
    return [Block("code", p) for p in parts]


def _split_table(block: Block, size: int) -> list[Block]:
    """تقسيم الجدول بالصفوف مع تكرار الـ header في كل جزء."""
    rows = block.text.splitlines()
    sep_idx = next(
        (k for k, r in enumerate(rows) if TABLE_SEP_RE.match(r) and "|" in r),
        None,
    )
    header = rows[: sep_idx + 1] if sep_idx is not None else []
    body   = rows[sep_idx + 1:] if sep_idx is not None else rows

    if sep_idx is None or len("\n".join(header)) > size:
        # لا نستطيع تكرار header؛ نستسلم للمقسّم العادي
        return [Block("table", p) for p in splitter.split_text(block.text)]

    parts, cur = [], []
    for row in body:
        cand_rows = cur + [row]
        if len("\n".join(header + cand_rows)) <= size or not cur:
            cur = cand_rows
        else:
            parts.append("\n".join(header + cur))
            cur = [row]
    if cur:
        parts.append("\n".join(header + cur))
    return [Block("table", p) for p in parts]


def _split_block(block: Block) -> list[Block]:
    """تقسيم أي بلوك أكبر من CHUNK_SIZE حسب نوعه."""
    if len(block.text) <= CHUNK_SIZE:
        return [block]
    if block.type == "table":
        return _split_table(block, CHUNK_SIZE)
    if block.type == "code":
        return _split_code(block, CHUNK_SIZE)
    # فقرات وقوائم وعناوين طويلة: المقسّم المتكرر مع overlap
    return [Block(block.type, p) for p in splitter.split_text(block.text)]


# ── الخطوة 2: تجميع البلوكات في chunks بطريقة greedy ─────────────
def pack_blocks(blocks: list[Block],
                chunk_size: int = CHUNK_SIZE,
                overlap: int = CHUNK_OVERLAP) -> list[str]:
    chunks, current, = [], ""
    for block in blocks:
        for unit in _split_block(block):          # وحدة لا تتجاوز chunk_size تقريبًا
            candidate = unit.text if not current else current + "\n\n" + unit.text
            if len(candidate) <= chunk_size:
                current = candidate
            else:
                if current:
                    chunks.append(current)
                # تداخل: آخر overlap حرف من الـ chunk السابق كسياق
                tail = current[-overlap:] if current else ""
                current = (tail + "\n\n" + unit.text) if tail else unit.text
    if current:
        chunks.append(current)
    return chunks


# ── نفس الواجهة السابقة: الهاش وقراءة الملفات ──────────────────────
def file_hash(path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


# ── Part 1 integration: YAML header + page/slide markers ──────────
FRONT_MATTER = re.compile(r"\A---\n(.*?)\n---\n", re.DOTALL)
PAGE_MARKER = re.compile(r"<!--\s*(?:page|Slide number):\s*(\d+)\s*-->")


def parse_front_matter(text: str):
    """Split the YAML header from the body. Returns (metadata_dict, body)."""
    match = FRONT_MATTER.match(text)
    if not match:
        return {}, text
    meta = {}
    for line in match.group(1).splitlines():
        key, _, value = line.partition(":")
        try:
            meta[key.strip()] = json.loads(value.strip())   # Part 1 writes JSON strings
        except ValueError:
            meta[key.strip()] = value.strip().strip('"')
    return meta, text[match.end():]


def split_pages(body: str):
    """Cut the body at page/slide markers. Returns [(page_number, text), ...]; page 0 = unknown."""
    parts = PAGE_MARKER.split(body)          # [before, n1, text1, n2, text2, ...]
    pages = []
    if parts[0].strip():
        pages.append((0, parts[0]))
    for i in range(1, len(parts), 2):
        pages.append((int(parts[i]), parts[i + 1]))
    return pages


def chunk_file(path) -> list[Document]:
    path = Path(path)
    text = path.read_text(encoding="utf-8-sig")
    h = file_hash(path)
    meta, body = parse_front_matter(text)          # header becomes metadata, NOT embedded text

    base = {
        "course": meta.get("course", path.parent.name),
        "section": meta.get("section", path.stem),
        "source": meta.get("source", path.name),   # original file (lecture1.pdf) -> citations
        "file": path.name,                         # the .md name -> used by sync
        "hash": h,
    }

    docs, idx = [], 0
    for page, page_text in split_pages(body):      # chunks never cross a page -> exact page numbers
        for chunk_text in pack_blocks(parse_blocks(page_text)):
            docs.append(Document(
                page_content=chunk_text,
                metadata={**base, "page": page, "chunk_index": idx},
            ))
            idx += 1
    return docs


def list_courses(root="processed_md") -> list[Path]:
    root = Path(root)
    return sorted(d for d in root.iterdir() if d.is_dir()) if root.exists() else []


def list_files(course_dir) -> list[Path]:
    return sorted(Path(course_dir).glob("*.md"))
