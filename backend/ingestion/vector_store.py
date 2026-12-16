"""Part 2 - Person B: embeddings (Ollama) + one Chroma database PER COURSE.

Layout on disk:   chroma_db/<COURSE>/...

Contract for Part 3:
    Library().search(question, course="CS101", k=5) -> (context_text, list_of_source_labels)
    Library().search(question, k=5)                 -> searches ALL courses
    Library().courses()                             -> ["CS101", "MATH201"]
Setup (run by us, never by Part 3):
    Library().sync_course(course, files, chunk_file, file_hash)
"""
import os
import shutil
from functools import lru_cache
from pathlib import Path

from langchain_chroma import Chroma
from langchain_ollama import OllamaEmbeddings

try:
    from app.config import settings as _settings

    DB_ROOT = _settings.CHROMA_ROOT
    EMBED_MODEL = _settings.EMBED_MODEL
    OLLAMA_URL = _settings.OLLAMA_URL
except Exception:  # pragma: no cover - standalone ingestion CLI fallback
    DB_ROOT = os.getenv("CHROMA_ROOT", "chroma_db")
    EMBED_MODEL = os.getenv("EMBED_MODEL", "nomic-embed-text")
    OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")


@lru_cache(maxsize=1)
def get_embeddings():
    """One embedding object shared by every course database."""
    return OllamaEmbeddings(model=EMBED_MODEL, base_url=OLLAMA_URL)


def make_label(meta):
    """Citation text for one chunk, e.g. 'CS101/lecture1.pdf, p.3'."""
    label = f"{meta['course']}/{meta['source']}"
    if meta.get("page"):
        label += f", p.{meta['page']}"
    return label


def format_results(results):
    """(Document, distance) pairs -> (context_text, sources)."""
    context = "\n\n".join(
        f"[{make_label(doc.metadata)}]\n{doc.page_content}" for doc, _ in results
    )
    sources = list(dict.fromkeys(make_label(doc.metadata) for doc, _ in results))  # no duplicates, same order
    return context, sources


class VectorStore:
    """The database of ONE course."""

    def __init__(self, course, root=DB_ROOT):
        self.course = course
        self.folder = str(Path(root) / course)
        self._db = None                                   # opened only when needed

    def _open(self):
        if self._db is None:
            self._db = Chroma(
                persist_directory=self.folder,
                embedding_function=get_embeddings(),
            )
        return self._db

    def exists(self):
        return Path(self.folder).exists() and self._open()._collection.count() > 0

    def _stored_files(self):
        """Returns {md_file_name: hash} for everything already stored."""
        data = self._open().get(include=["metadatas"])
        return {m["file"]: m.get("hash") for m in data["metadatas"] if "file" in m}

    def _delete_file(self, file_name):
        self._open().delete(where={"file": file_name})    # removes all chunks of one file

    def sync(self, files, chunk_file, file_hash):
        """Make this course's DB match its folder. Only new or edited files are embedded."""
        db = self._open()
        stored = self._stored_files()
        current = {f.name: f for f in files}

        for name in set(stored) - set(current):           # deleted files
            self._delete_file(name)
            print(f"  Removed: {name}")

        for name, path in current.items():
            if stored.get(name) == file_hash(path):       # unchanged -> no embedding cost
                print(f"  Unchanged: {name}")
                continue
            if name in stored:                            # edited -> remove old chunks
                self._delete_file(name)
            db.add_documents(chunk_file(path))            # new or edited -> embed
            print(f"  Embedded: {name}")

        print(f"  Total chunks in {self.course}: {db._collection.count()}")

    def query(self, question, k=5, fetch_k=20, lambda_mult=0.5, mmr=True, where=None):
        """Returns a list of (Document, rank). With MMR the second value is the pick order
        (0 = first pick), not a distance. With mmr=False it is the real distance.

        ``where`` is a Chroma metadata filter, e.g. ``{"section": "lecture-1"}``, used to
        scope retrieval to a single section/source within the course.
        """
        db = self._open()
        if not mmr:
            return db.similarity_search_with_score(question, k=k, filter=where)

        docs = db.max_marginal_relevance_search(
            question,
            k=k,
            fetch_k=max(fetch_k, k),     # fetch_k must be at least k
            lambda_mult=lambda_mult,     # 1.0 = pure relevance, 0 = max diversity
            filter=where,
        )
        return [(doc, rank) for rank, doc in enumerate(docs)]


class Library:
    """All course databases. This is what Part 3 uses."""

    def __init__(self, root=DB_ROOT):
        self.root = root
        self._stores = {}

    def store(self, course):
        if course not in self._stores:
            self._stores[course] = VectorStore(course, self.root)
        return self._stores[course]

    def courses(self):
        root = Path(self.root)
        return sorted(d.name for d in root.iterdir() if d.is_dir()) if root.exists() else []

    def sync_course(self, course, files, chunk_file, file_hash):
        self.store(course).sync(files, chunk_file, file_hash)

    def delete_course(self, course):
        self._stores.pop(course, None)
        shutil.rmtree(Path(self.root) / course, ignore_errors=True)
        print(f"Removed course database: {course}")

    def search(self, question, course=None, k=5, where=None):
        """Returns (context_text, sources). course=None searches every course.

        ``where`` is a Chroma metadata filter applied within each course database,
        e.g. ``{"section": "lecture-1"}`` to scope retrieval to one section.
        """
        names = [course] if course else self.courses()
        if not names:
            raise RuntimeError(
                "No database found. Run 'python -m ingestion.build_index' once before starting the tutor."
            )
        results = []
        for name in names:
            store = self.store(name)
            if not store.exists():
                raise RuntimeError(
                    f"No database for course '{name}'. Available: {self.courses()}"
                )
            results.extend(store.query(question, k=k, where=where))
        results.sort(key=lambda pair: pair[1])            # closest first (same model -> comparable)
        return format_results(results[:k])
