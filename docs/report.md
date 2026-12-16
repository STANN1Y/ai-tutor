# Margin / AI Tutor — Technical Report

**Date:** 2026-12-16  
**Branch:** `main`  
**Scope:** FastAPI + RAG backend, React/Vite frontend, ingestion pipeline, static demo deployment  
**Basis:** Source inspection of the current working tree plus the commands listed in [§13 Verification log](#13-verification-log). Version numbers are taken from `package.json`, `requirements.txt`, and the local toolchain.

**Reader assumption.** This report is for a developer who knows Python and TypeScript but not this codebase, and who needs to (a) understand how the system fits together, (b) run it locally, and (c) avoid the sharp edges before changing code. It is an architecture/operations report, not an API reference; the API surface is summarized in [§7](#7-api-surface).

---

## 1. Executive summary

Margin is a **course-agnostic RAG tutor** with two halves:

- **Frontend** (`frontend/`): a React 19 + Vite single-page app that presents courses as binders, a table of contents, a worksheet with a Socratic tutor, a source library, a study studio (summaries/quizzes/duel game), and a progress page.
- **Backend** (`backend/`): a FastAPI service that stores metadata in SQLite, keeps a per-course Chroma vector index, converts uploaded material to Markdown, and serves RAG chat over SSE using Google Gemini for generation/grading and Ollama for embeddings.

The app can run in **two modes**:

1. **Mock/demo mode** (default in development): the frontend intercepts `/api` with MSW fixtures; no backend required.
2. **Real mode**: `VITE_ENABLE_MOCKS=false` makes the frontend call the FastAPI backend through the Vite proxy.

Current maturity: a usable **single-user, local-first** application. The main flow (upload → convert → index → chat → study) is implemented. A round of correctness fixes (turn history, rich sources, source patching, study scoping/caching, stream error handling) landed after the initial review; see [§10 Known issues](#10-known-issues-and-limitations) for what remains. There is **no authentication**, no delete/reorder API, and no backend test suite (a throwaway integration script was used instead).

| Area | Status |
|---|---|
| Real frontend ↔ backend wiring | Working (Vite proxy + SSE pass-through) |
| File upload → convert → index | Working for text-based PDFs, `.txt`, `.md`; OCR not wired to uploads |
| RAG chat (note/grading/explanation) | Working; emits SSE; persists turns; failed streams are cleaned up |
| Turn history reload | Working (full citation objects persisted; legacy id strings hydrated) |
| Link / pasted-text sources | Working (JSON body and multipart both accepted) |
| Source metadata editing | Working (camelCase → snake_case mapping; `chapters` JSON-encoded) |
| Study summaries/quizzes | Working; scope is honored strictly; summary cache is read and deterministic |
| Static MSW demo | Working (nginx on `:4301`) |
| Auth / multi-user / delete | Not implemented |

---

## 2. System architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│ Browser                                                             │
│                                                                     │
│  React 19 + Vite (:4300)                                            │
│   ├─ MSW fixtures (VITE_ENABLE_MOCKS=true)                          │
│   └─ fetch /api  ──► Vite dev proxy ──► FastAPI (:8000)             │
│                                            │                        │
│                                            ├─ SQLite  state.db       │
│                                            ├─ Chroma  chroma_db/     │
│                                            │           <course_id>/  │
│                                            ├─ Markdown processed_md/ │
│                                            │           <course_id>/  │
│                                            ├─ Gemini  (chat, grade,  │
│                                            │           summaries,    │
│                                            │           quizzes)      │
│                                            └─ Ollama  (embeddings,  │
│                                                        nomic-embed-   │
│                                                        text)          │
│                                                                     │
│  Static demo: nginx (:4301) ── serves frontend/dist (MSW)           │
└─────────────────────────────────────────────────────────────────────┘
```

### Components

| Component | Responsibility | Key files |
|---|---|---|
| Frontend shell | Providers, routing, query client | `frontend/src/App.tsx`, `main.tsx` |
| Frontend features | Shelf, contents, worksheet, sources, study, progress | `frontend/src/features/**` |
| API client | Fetch wrapper + SSE parser | `frontend/src/lib/api.ts` |
| Shared types | Mirrors backend Pydantic schemas | `frontend/src/lib/types.ts` |
| MSW mocks | Demo fixtures and handlers | `frontend/src/mocks/**` |
| FastAPI app | HTTP layer, CORS, router mounting | `backend/app/main.py` |
| Routers | Courses/sources, turns/SSE, citations, study, health | `backend/app/routers/**` |
| SQLite repository | Schema + CRUD | `backend/app/db.py` |
| Ingestion service | Upload/paste/link → Markdown → index → DB rows | `backend/app/services/ingestion.py` |
| RAG service | Retrieval, note streaming, grading, explanation, completion | `backend/app/services/rag.py` |
| Study service | Structured summaries and quizzes | `backend/app/services/study.py` |
| LLM wrapper | Gemini streaming + structured output | `backend/app/llm.py` |
| Conversion | PDF/image/text/other → Markdown | `backend/ingestion/convert.py` |
| Chunking | Block-aware, page-aware splitting | `backend/ingestion/chunker.py` |
| Vector store | One Chroma DB per course, MMR retrieval, hash-based sync | `backend/ingestion/vector_store.py` |
| Deploy | nginx static site + Compose | `deploy/compose.yaml`, `deploy/nginx.conf` |

---

## 3. Tech stack

| Layer | Technology | Version / note |
|---|---|---|
| UI framework | React + React DOM | `^19.3.1` |
| Build tool | Vite | `^8.3.6`; Node `>=22.12` |
| Language | TypeScript | `~7.0.2` |
| Routing | React Router | `^7.18.7` |
| Server state | TanStack Query | `^5.108.4` |
| Mocking | MSW | `^3.0.7` (service worker) |
| Styling | CSS Modules + design tokens | No Tailwind/UI kit |
| Fonts | Fontsource: Spectral, Familjen Grotesk, Noto Naskh/Sans Arabic | Self-hosted |
| Unit tests | Vitest + Testing Library + jsdom | `^5.1.1` |
| E2E | Playwright + axe-core | `^1.65.1` |
| Lint | oxlint | `^1.90.0` |
| Backend framework | FastAPI + Uvicorn | Unpinned |
| Validation/settings | Pydantic + pydantic-settings | Unpinned |
| Metadata DB | SQLite (stdlib `sqlite3`) | `backend/state.db` |
| Vector DB | Chroma via `langchain-chroma` | `backend/chroma_db/<course_id>/` |
| Embeddings | Ollama `nomic-embed-text` | Local Ollama at `:11434` |
| Chat/grading | Google Gemini via `langchain-google-genai` | Default `gemini-3.5-flash-lite` |
| Conversion | PyMuPDF, pymupdf4llm, MarkItDown, Pillow | OCR via `winocr` on Windows only |
| Deploy | nginx:stable-alpine + Docker Compose | Static demo on `:4301` |
| CI | GitHub Actions | Node 22, Python 3.11 |

Backend dependencies are **pinned** in `backend/requirements.txt` (see [§10.11](#1011-backend-dependencies-are-unpinned--fixed)). The local toolchain used for this report was Node `v22.22.2`, npm `10.9.7`, and Python `3.14.4`.

---

## 4. Repository layout

```
.
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app, CORS, routers
│   │   ├── config.py          # pydantic-settings, .env loading
│   │   ├── db.py              # SQLite schema + repository
│   │   ├── llm.py             # Gemini streaming/structured calls
│   │   ├── schemas.py         # Pydantic API models
│   │   ├── routers/           # courses, turns, citations, study, health
│   │   └── services/          # ingestion, rag, study
│   ├── ingestion/
│   │   ├── convert.py         # source → Markdown
│   │   ├── chunker.py         # page/block-aware chunking
│   │   ├── vector_store.py    # per-course Chroma + Ollama embeddings
│   │   └── build_index.py     # bulk index from processed_md/
│   ├── scripts/               # chat.py + start/stop/clear scripts (.sh + .ps1)
│   ├── requirements.txt
│   ├── requirements-windows.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── features/          # shelf, contents, worksheet, sources, study, progress
│   │   ├── lib/               # api, types, i18n, theme, progress, storage
│   │   ├── mocks/             # MSW handlers + fixtures
│   │   ├── ui/                # Button, Field, SiteControls, Status
│   │   └── styles/            # tokens.css, base.css, index.css
│   ├── e2e/app.spec.ts
│   ├── package.json
│   └── vite.config.ts
├── deploy/                    # compose.yaml, nginx.conf
├── docs/report.md             # this report
├── .github/workflows/ci.yml
├── .gitignore
├── LICENSE
└── README.md
```

Scale at the time of writing: roughly **3.2k Python lines** and **7.7k TypeScript/TSX lines**.

---

## 5. How it works

### 5.1 Frontend runtime

`frontend/src/main.tsx`:

1. Imports self-hosted fonts.
2. Decides whether to start MSW:
   ```ts
   const mocksEnabled =
     import.meta.env.VITE_ENABLE_MOCKS !== 'false' &&
     (import.meta.env.DEV || import.meta.env.VITE_ENABLE_MOCKS === 'true');
   ```
   So dev defaults to mocks; a production build defaults to mocks **off** unless `VITE_ENABLE_MOCKS=true` (the demo build uses `.env.demo`).
3. Starts the MSW worker, then mounts React.

`frontend/src/App.tsx` nests providers in this order: `ThemeProvider → I18nProvider → ProgressProvider → QueryClientProvider → BrowserRouter`. Routes:

| Path | Page |
|---|---|
| `/` | Shelf |
| `/progress` | Progress |
| `/c/:id` | Contents (table of contents) |
| `/c/:id/s/:sectionId` | Worksheet (chat) |
| `/c/:id/sources` | Source library |
| `/c/:id/study` | Study studio |
| `*` | Redirect to `/` |

Client state that does **not** go to the backend:

- Theme: `localStorage["margin.theme"]`
- Language (EN/AR): `localStorage["margin.language"]`
- XP, streaks, mastered questions, game history: `localStorage["margin.progress.v1"]`

TanStack Query defaults: `staleTime: 30s`, `retry: 1`, `refetchOnWindowFocus: false`.

### 5.2 API client and SSE

`frontend/src/lib/api.ts`:

- `API_BASE = '/api'`; all calls go through `fetchJson`.
- `api.turns.stream()` uses `fetch` + `ReadableStream` (not `EventSource`):
  - splits the buffer on `\n\n`,
  - collects lines starting with `data:`,
  - parses the joined payload as a `StreamEvent`.
- The Vite dev server proxies `/api` to `http://localhost:8000` and explicitly passes through SSE headers (`text/event-stream`, `no-cache`, `X-Accel-Buffering: no`) in `frontend/vite.config.ts`.

The shared event union in `frontend/src/lib/types.ts`:

```ts
type StreamEvent =
  | { type: 'status'; phase: 'reading' | 'marking' }
  | { type: 'note'; text: string }
  | { type: 'explanation'; text: string }
  | { type: 'citations'; items: Citation[] }
  | { type: 'section'; sectionId: string; state: Section['state'] }
  | { type: 'error'; code: string; message: string; retryable: boolean }
  | { type: 'done'; turnId: string; outcome?: 'correct' | 'partial' | 'incorrect' };
```

`fetchJson` reads the FastAPI error body and surfaces `detail` (string or validation array), falling back to `message`/`error` or raw text. The stream generator also cancels its reader when the consumer stops early (e.g. the user navigates away mid-stream).

### 5.3 Backend request lifecycle

`backend/app/main.py`:

- Imports `Database()`, which creates the SQLite schema if missing (idempotent).
- Reads CORS origins from `settings.CORS_ORIGINS` (default `http://localhost:4300`).
- Mounts five routers: courses, turns, citations, study, health.
- Exposes `GET /api` as a service banner and `GET /api/health` as `{"status":"ok"}`.

Routers are thin: validate with Pydantic schemas, call `Database` or a service, return response models. The `Database` class is a small repository over one SQLite file with JSON-encoded columns for lists/dicts.

### 5.4 Data model

SQLite tables (`backend/app/db.py`):

| Table | Purpose | Notable columns |
|---|---|---|
| `courses` | Course metadata | `id`, `code`, `title`, `title_ar`, `term`, `cover`, `created_at` |
| `sections` | One section per ingested file/paste | `id`, `course_id`, `order_index`, `state`, `source_ids` (JSON), `prompt` |
| `sources` | Source metadata | `kind`, `"group"`, `auto_group`, `processing_state`, `chapters` (JSON), `url`, `pasted_text`, `source_file`, `original_file_name` |
| `turns` | Chat turns | `section_id`, `prompt`, `answer`, `note`, `explanation`, `citations` (JSON citation objects), `outcome` |
| `citations` | Citation records | `source_id`, `page`, `quote`, `page_image_url`, `bbox` |
| `study_cache` | Generated summaries/quizzes | `course_id`, `scope` (JSON), `mode`, `result` (JSON), `generated_at` |

Key architectural convention: **one ingested file = one section**. The section id is the Markdown stem, and the same value is stored in Chroma metadata as `section`, so retrieval can be scoped with `where={"section": <section_id>}`.

### 5.5 Ingestion pipeline

There are three entry points:

**A. File upload (API/UI)** — `backend/app/services/ingestion.py::process_file`

1. `POST /api/courses/{course_id}/sources` with one or more `files` (multipart).
2. Each file is written to a temporary path, then `convert_file()` writes Markdown to `processed_md/<course_id>/<section>.md`.
3. The Markdown is chunked and synced into `chroma_db/<course_id>/`.
4. A `sections` row and a `sources` row are created; the section is linked to the source.
5. A best-effort Gemini call generates a section `prompt` (failure is non-fatal).

**B. Pasted text** — `process_paste`

- Writes Markdown with front matter (`course`, `section`, `source`), indexes it, and creates section/source rows.
- Stores the raw text in `sources.pasted_text`.

**C. Link** — `process_link`

- Creates a `sources` row with `kind="link"` and the URL.
- Does **not** fetch or index the page (metadata only).

**Conversion details** (`backend/ingestion/convert.py`):

- PDFs: `pymupdf4llm.to_markdown(..., page_chunks=True)` with a fallback to PyMuPDF native text.
- Images: OCR via Windows `winocr` (requires `requirements-windows.txt`).
- `.md` / `.txt`: read directly.
- Other formats: MarkItDown (`.docx` etc.); legacy `.doc` requires Word on Windows.
- Output includes page markers (`<!-- page: N -->`) and YAML front matter.

**Chunking** (`backend/ingestion/chunker.py`):

- Parses Markdown blocks (headings, lists, code, tables, quotes).
- Splits by page first, then packs blocks into chunks of **1500 chars** with **150 overlap**.
- Metadata per chunk: `course`, `section`, `source`, `file`, `hash`, `page`, `chunk_index`.

**Vector store** (`backend/ingestion/vector_store.py`):

- One Chroma collection per course.
- `sync_course` is hash-based and idempotent: unchanged files are skipped, edited files are re-embedded, deleted files are removed.
- Retrieval uses MMR (`k`, `fetch_k=20`, `lambda_mult=0.5`) with an optional metadata filter.

**Bulk CLI path:**

```bash
cd backend
python -m ingestion.convert raw_materials processed_md
python -m ingestion.build_index
python -c "from app.services.ingestion import seed_from_processed_md; seed_from_processed_md()"
```

`seed_from_processed_md()` imports each `processed_md/<course>/` folder as a course, creates section/source rows, and indexes the files. It is idempotent-ish: existing course ids are skipped.

### 5.6 RAG turn lifecycle

1. **Create turn**: `POST /api/sections/{section_id}/turns` with `{ "answer": "..." }`. The backend stores the prompt/answer and returns the turn.
2. **Open stream**: `GET /api/sections/{section_id}/turns/{turn_id}/stream` returns `text/event-stream`.
3. **Event order** (`backend/app/services/rag.py::rag_stream`):
   ```
   status: reading
   → retrieve (section-scoped, k=8, MMR)
   status: marking
   → note chunks (Gemini, streamed as cumulative text)
   → grade answer (structured call: correct | partial | incorrect)
   → citations event (source/page/quote from retrieved chunks)
   → explanation chunks (Gemini, streamed as cumulative text)
   → section event only if the section becomes complete
   → done (includes the graded `outcome`)
   ```
4. **Completion rule**: `outcome == "correct"` **or** `turn_count >= 3`, where `turn_count` counts completed turns. So a section completes on one correct answer or on the third submitted turn.
5. **Persistence**: note, explanation, full citation **objects**, and outcome are written to the `turns` row. If generation fails or the client disconnects, the incomplete turn is deleted so no orphan rows remain; the stream emits an `error` frame with a retryable flag.
6. **History reads**: `GET /api/sections/{id}/turns` only returns completed turns and tolerates legacy rows whose `citations` column holds bare id strings (`cit-{source_id}-p{page}`), hydrating them from the `sources` table.

Citations are built from chunk metadata: `source_file` is matched back to a `sources` row, and the citation id is `cit-{source_id}-p{page}`.

> The frontend streams both `note` and `explanation` into state, but hides the explanation until the user reveals it (and until there are at least two turns). The backend streams the explanation eagerly regardless.

### 5.7 Study studio

`frontend/src/features/study/StudyPage.tsx` has three tabs: **Summaries**, **Quiz**, **Game**.

- A `StudyScope` is `{ sectionIds, sourceIds, chapterIds }`. The UI can toggle items; by default it selects all sections, sources, and chapters.
- `POST /api/courses/{id}/study/summary` → `generate_summary`.
- `POST /api/courses/{id}/study/quiz` → `generate_quiz`.
- `DuelGamePanel` fetches a quiz pool and runs a stage-based game; results/XP are stored client-side in `localStorage`.

Backend behavior (`backend/app/services/study.py`):

- Resolves the scope strictly: selected sections pull in their linked sources; selected sources and chapters are honored; chapter page ranges (`pageRange`, e.g. `pp. 74–82`) trim the source text when page markers are present. An empty selection raises `ScopeError`, which the router maps to **400** (unknown course → **404**).
- Reads source text from `sources.pasted_text` or `processed_md/<course>/<source_file>`, truncated to **2500 chars** (summary) or **2000 chars** (quiz) per source.
- Calls Gemini with a structured output schema and normalizes the result: summary blocks and citations are validated/coerced (citations must resolve to a real selected source), and quiz questions are normalized (type aliases, `true-false` options, `correctAnswer` must match an option, citations never empty).
- Summary results are written to `study_cache` under a **deterministic** id (`sha256(canonical_scope | context)`), and the cache is **read** before regenerating; quiz results are not cached.

### 5.8 Static demo and hosting

```bash
cd frontend
npm run build:demo          # tsc -b && vite build --mode demo
cd ..
docker compose -f deploy/compose.yaml up -d
```

- nginx serves `frontend/dist` on port **4301**.
- `deploy/nginx.conf` provides SPA fallback (`try_files ... /index.html`), no-cache for HTML and the MSW worker, long cache for `/assets/`, and basic security headers.
- Rebuilding `frontend/dist` updates the bind-mounted site without restarting the container.
- MSW uses a service worker, so the demo must be accessed via HTTPS in production (or `http://localhost:4301` locally).

---

## 6. Setup

### 6.1 Prerequisites

| Requirement | Why | Verify |
|---|---|---|
| Node 22.12+ | Vite 8 | `node --version` |
| Python 3.11+ | Backend, CI target | `python --version` |
| Ollama | Embeddings (`nomic-embed-text`) | `ollama --version` |
| Google Gemini API key | Chat, grading, summaries, quizzes | https://aistudio.google.com/apikey |
| Docker (optional) | Static demo only | `docker --version` |

### 6.2 Backend

Run from `backend/` — the app imports the top-level `ingestion` package, and the default data paths are relative to the process working directory.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
# Windows only, for OCR:
# pip install -r requirements-windows.txt

cp .env.example .env
# edit .env and set GOOGLE_API_KEY
```

Start Ollama and pull the embedding model:

```bash
ollama serve
ollama pull nomic-embed-text
```

Start the API:

```bash
uvicorn app.main:app --reload --port 8000
# alternative: python -m app.main
```

Expected checks:

```bash
curl -s http://localhost:8000/api/health        # {"status":"ok"}
curl -s http://localhost:8000/api              # {"service":"margin-backend","status":"ok"}
```

Interactive docs are at `http://localhost:8000/docs`.

### 6.3 Frontend

```bash
cd frontend
npm install

# Real backend:
VITE_ENABLE_MOCKS=false npm run dev

# Mock mode (no backend needed):
npm run dev
```

Vite serves on `http://localhost:4300` with `strictPort: true`, and proxies `/api` to `:8000`.

### 6.4 Start/stop scripts

**Linux / macOS (bash):**
```bash
./backend/scripts/start-servers.sh   # idempotent start of backend + frontend
./backend/scripts/stop-servers.sh    # graceful stop, then force-kill fallback
./backend/scripts/clear-library.sh --confirm  # wipes state.db, chroma_db/, processed_md/
```

**Windows (PowerShell):**
```powershell
.\backend\scripts\start-servers.ps1            # idempotent start of backend + frontend
.\backend\scripts\stop-servers.ps1             # stop tracked processes + port sweep
.\backend\scripts\clear-library.ps1 -Confirm   # wipes state.db, chroma_db\, processed_md\
```

Notes:

- The scripts use the ambient `python3` (bash) / `python` (PowerShell) and `npm`. If you created a virtualenv, **activate it before running them**; the PowerShell scripts also auto-detect `backend\.venv\Scripts\python.exe`.
- `start-servers` (both variants) is idempotent: it starts a server only when it is neither tracked by a live PID file nor already listening on its port. If a port is busy without a matching PID file, it reports that and does not start a second (doomed) instance or truncate the running server's log.
- `stop-servers` (both variants) checks that a tracked PID still looks like the expected process before killing it, kills the process tree (npm → sh/node/vite), and then sweeps any remaining listeners on ports 8000/4300 (bash via `ss`/`lsof`/`fuser`; PowerShell via `Get-NetTCPConnection`). The sweep is port-scoped, so it never matches unrelated processes.
- `clear-library` (both variants) resolves `DB_PATH`/`DATA_ROOT`/`CHROMA_ROOT` from the backend config (`.env` + environment) and falls back to the defaults under `backend/`; it also removes SQLite `-wal`/`-shm` sidecars. It deletes `state.db`, `chroma_db/`, and `processed_md/`; it does **not** delete `raw_materials/` (the CLI input directory).
- Logs/PIDs go to `/tmp/margin-*.log` and `/tmp/margin-*.pid` on Linux/macOS, and `%TEMP%\margin-*.log` / `*.pid` on Windows. The PID file names are fixed, so two checkouts on the same machine share them (see [§10 minor observations](#minor-observations)).
- On Windows, the bash scripts are not usable (they rely on `ss`/`lsof`/`pgrep`/`pkill` and `python3`); use the `.ps1` scripts or WSL.

### 6.5 Adding a first course

**Option A — through the UI (recommended):** create a course in the shelf, open **Sources**, and upload one or more files. The API converts, indexes, and creates sections automatically.

**Option B — bulk CLI:**

```bash
cd backend
# Put files in raw_materials/<COURSE>/ first.
python -m ingestion.convert raw_materials processed_md
python -m ingestion.build_index
python -c "from app.services.ingestion import seed_from_processed_md; seed_from_processed_md()"
```

`processed_md/`, `raw_materials/`, `chroma_db/`, `state.db`, and `uploads/` are gitignored, so a fresh clone starts with **zero courses**. That is expected.

### 6.6 Environment variables

`backend/.env` (loaded by `pydantic-settings`):

| Variable | Default | Purpose |
|---|---|---|
| `GOOGLE_API_KEY` | `""` | Gemini API key; required for all LLM features |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Chat/grading/summary model |
| `OLLAMA_URL` | `http://localhost:11434` | Embedding server (currently not honored; see §10) |
| `EMBED_MODEL` | `nomic-embed-text` | Embedding model (currently not honored; see §10) |
| `DB_PATH` | `state.db` | SQLite file, relative to CWD |
| `DATA_ROOT` | `processed_md` | Converted Markdown root, relative to CWD |
| `UPLOAD_DIR` | `uploads` | Declared but unused |
| `CHROMA_ROOT` | `chroma_db` | Chroma root, relative to CWD |
| `CORS_ORIGINS` | `http://localhost:4300` | Comma-separated allowed origins |
| `LOG_LEVEL` | `INFO` | Logging level |

`frontend/.env`:

| Variable | Default | Purpose |
|---|---|---|
| `VITE_ENABLE_MOCKS` | `true` | `false` disables MSW and uses the real backend |

### 6.7 Verification

```bash
# Frontend
cd frontend
npm run lint
npm run typecheck
npm test
npm run build

# Backend (from backend/)
python -c "from app.main import app; print('import ok')"
uvicorn app.main:app --port 8001 &
curl -s http://localhost:8001/api/health
```

Expected: Vitest reports **5 test files, 17 tests passed**; the production build completes; the backend import prints `import ok`; health returns `{"status":"ok"}`.

---

## 7. API surface

| Method | Path | Purpose |
|---|---|---|
| GET | `/api` | Service banner |
| GET | `/api/health` | Health check |
| GET | `/api/courses` | List courses (with sections) |
| GET | `/api/courses/{course_id}` | Get one course |
| POST | `/api/courses` | Create a course |
| GET | `/api/courses/{course_id}/sources` | List sources |
| POST | `/api/courses/{course_id}/sources` | Upload files or add a rich source |
| PATCH | `/api/courses/{course_id}/sources/{source_id}` | Update source metadata |
| GET | `/api/courses/{course_id}/sections/{section_id}` | Get a section |
| GET | `/api/sections/{section_id}/turns` | List turns |
| POST | `/api/sections/{section_id}/turns` | Create a turn (`{ "answer": "..." }`) |
| GET | `/api/sections/{section_id}/turns/{turn_id}/stream` | SSE stream for a turn |
| GET | `/api/citations/{citation_id}` | Get a citation |
| POST | `/api/courses/{course_id}/study/summary` | Generate a structured summary |
| POST | `/api/courses/{course_id}/study/quiz` | Generate quiz questions |

There are **no DELETE endpoints** and no reorder endpoint.

### SSE contract

Frames are `data: {json}\n\n`. The event sequence is in [§5.6](#56-rag-turn-lifecycle). The frontend parser tolerates malformed frames by ignoring them.

---

## 8. Operations and data

| Data | Location | Gitignored |
|---|---|---|
| Courses, sections, sources, turns, citations, cache | `backend/state.db` | Yes (`*.db`) |
| Per-course vector indexes | `backend/chroma_db/<course_id>/` | Yes |
| Converted Markdown | `backend/processed_md/<course_id>/` | Yes |
| Source PDFs/materials | `backend/raw_materials/<course_id>/` | Yes |
| Upload temp files | OS temp dir (deleted after conversion) | n/a |
| Client progress/settings | Browser `localStorage` | n/a |

Operational notes:

- **Single-user by design.** There is no auth, user table, or tenancy.
- **CORS** defaults to `http://localhost:4300`; change `CORS_ORIGINS` if the frontend runs elsewhere.
- **No database migrations.** The schema is `CREATE TABLE IF NOT EXISTS`; changing columns requires deleting `state.db` or writing a migration.
- **Backups** are the three paths above plus `state.db`.
- **Reset:** `./backend/scripts/clear-library.sh --confirm`, then restart the backend (schema is recreated on import).

---

## 9. Testing and CI

- **Frontend unit/component tests:** 5 files, 17 tests (`TabStrip`, `BinderCover`, `quizUtils`, `progress`, `api`), Vitest + jsdom.
- **Frontend E2E:** `frontend/e2e/app.spec.ts`, Playwright projects for desktop Chrome, Pixel 5, and reduced motion. First run needs `npx playwright install chromium`.
- **CI:** `.github/workflows/ci.yml` runs frontend `npm ci`, lint, typecheck, test, build; and a backend import smoke check on Python 3.11.
- **Backend tests:** none committed. During the fix pass an ad-hoc integration script (`fastapi.testclient` against a temp `DB_PATH`) exercised turn hydration, rich-source add, source PATCH, study scope errors, summary caching, quiz normalization, and stream-failure cleanup (29 checks). CI only verifies that `app.main` imports.

---

## 10. Known issues and limitations

Prioritized by impact. “Verified” means reproduced in this session; otherwise the issue is established by code-path analysis.

### Fixed in this pass

The following were corrected and re-verified (see [§13](#13-verification-log)):

- **10.1** turn history 500 — full citation objects are now persisted, and legacy id strings are hydrated on read; incomplete turns are hidden.
- **10.2** link/pasted-text sources — the endpoint accepts a JSON body **and** multipart form data.
- **10.3** source PATCH 500 — camelCase fields map to snake_case columns and `chapters` is JSON-encoded.
- **10.5** summary cache — read before regenerating, with a deterministic `sha256` id.
- **10.6** UI turn outcome — `done` now carries `outcome`, and the client uses it.
- **10.8** embedding config — `EMBED_MODEL`/`OLLAMA_URL` are read from settings.
- **10.11** backend dependencies — `requirements.txt` now pins every direct dependency and lists `pydantic`/`starlette`.
- **10.14** exam metadata on upload — `examYear`/`examType` (camelCase or snake_case) are persisted.
- **10.16** chapter scope — chapter page ranges now trim the source text sent to the LLM.
- Stream failures/cancellations delete the incomplete turn and emit an `error` frame; the client no longer caches failed streams and surfaces the error.

### P1 — correctness defects

#### 10.1 Turn history returns HTTP 500 after a streamed turn — **fixed**

- **Where:** `backend/app/services/rag.py` persisted `citations` as a JSON list of **IDs**; `backend/app/routers/turns.py::_row_to_turn` passed those strings to `Turn`, whose schema expects `list[Citation]`.
- **Symptom:** `GET /api/sections/{id}/turns` raised a Pydantic `ValidationError` → 500; reloading a section lost history.
- **Fix:** `rag.py` now persists full citation objects; `_row_to_turn` normalizes both dicts and legacy `cit-{source_id}-p{page}` strings (hydrating from `sources`) and filters out turns with no `outcome`.

#### 10.2 Link and pasted-text sources fail from the UI — **fixed**

- **Where:** the frontend sends `addRichSource` as JSON, but the endpoint only declared `Form`/`File` parameters.
- **Fix:** `backend/app/routers/courses.py::add_source` now inspects the content type and accepts a JSON body (validated by `AddRichSourceInput`), a `json_payload` form field, or multipart file uploads.

#### 10.3 Patching source metadata returns HTTP 500 for camelCase fields — **fixed**

- **Where:** `update_source` passed camelCase keys straight to SQLite columns.
- **Fix:** the router maps camelCase → snake_case (`needsReview`→`needs_review`, `examYear`→`exam_year`, `examType`→`exam_type`), coerces `needsReview` to an int, JSON-encodes `chapters`, and verifies the source belongs to the course (else 404).

### P2 — functional gaps

#### 10.4 OCR is not wired into API uploads

- **Where:** `backend/app/services/ingestion.py:117` calls `convert_file(..., None, ...)` for the OCR argument. Only the CLI (`python -m ingestion.convert`) constructs `OCR(enabled=...)` (`backend/ingestion/convert.py:498`).
- **Symptom:** Scanned/image-based PDFs and images uploaded through the UI fail with “Could not extract any text…”, even on Windows with `winocr` installed.
- **Fix direction:** construct an `OCR` instance in the ingestion service (or a shared factory) and pass it to `convert_file`.

#### 10.5 Summary cache is write-only — **fixed**

- **Where:** `backend/app/services/study.py` called `DB.set_study_cache(...)` but never read it.
- **Fix:** `_generate_summary_async` computes a deterministic id (`sha256(canonical_scope | context)`), reads `study_cache` first, and returns the cached `SummaryResult` on a hit. The canonical scope sorts ids and serializes with `sort_keys`, so the id is stable across restarts.

#### 10.6 The UI always records turns as `partial` — **fixed**

- **Where:** `frontend/src/features/worksheet/WorksheetPage.tsx` hardcoded `outcome: 'partial'` on the final turn.
- **Fix:** the backend includes `outcome` in the `done` frame (`StreamEvent` updated in `frontend/src/lib/types.ts`), and the worksheet uses it. The client also detects a missing `done`/`error` frame, does not cache failed streams, restores the answer, clears the live turn, and invalidates the turn query.

#### 10.7 The backend must run from `backend/`, and paths are CWD-relative

- **Where:** `backend/app/services/rag.py` imports the top-level `ingestion` package; `backend/app/config.py` declares paths such as `state.db`, but resolves them relative to the process working directory despite the comment “resolved relative to the backend directory”.
- **Symptom:** Running `uvicorn app.main:app` from the repo root fails with `ModuleNotFoundError: No module named 'app'`; running Python from the root creates `state.db`/`chroma_db`/`processed_md` at the root.
- **Verified:** `python -c "from app.main import app"` from the repo root fails; the same command from `backend/` succeeds.
- **Mitigation:** always `cd backend` (the start script does) or activate a launcher that sets the working directory.

#### 10.8 Embedding configuration ignores `EMBED_MODEL` and `OLLAMA_URL` — **fixed**

- **Where:** `backend/ingestion/vector_store.py` hardcoded `nomic-embed-text` and `http://localhost:11434`.
- **Fix:** the module now reads `settings.CHROMA_ROOT`, `settings.EMBED_MODEL`, and `settings.OLLAMA_URL`, falling back to environment variables when imported standalone (the ingestion CLI). Changing `.env` now affects embeddings (rebuild indexes after switching models).

### P3 — operational and quality issues

#### 10.9 No delete or reorder endpoints

- Courses, sections, and sources can be created/updated but not deleted or reordered through the API. An earlier delete-course feature was rolled back. Removing a course currently requires `clear-library.sh` (which wipes everything) or manual SQLite/Chroma cleanup.

#### 10.10 No authentication or multi-user support

- There is no login, session, user table, or authorization. The app is intended for local/single-user use. Do not expose it publicly as-is; uploaded content and prompts are sent to Gemini/Ollama, and CORS is the only browser boundary.

#### 10.11 Backend dependencies are unpinned — **fixed**

- `backend/requirements.txt` now pins every direct dependency (`==`) to the set verified with the current code, and adds `pydantic`/`starlette`, which the code imports directly. All pinned versions declare Python 3.11 support, so the CI baseline still holds. `requirements-windows.txt` (`winocr`, `pywin32`) remains unpinned because those versions could not be verified on this host.

#### 10.12 Production builds emit sourcemaps

- `frontend/vite.config.ts` sets `build.sourcemap: true`. This increases bundle size and exposes original source in production. Disable it for public hosting unless debugging is required.

#### 10.13 Uploads are read fully into memory

- `backend/app/routers/courses.py:155` does `await file.read()` before writing a temp file. Large PDFs can spike memory; consider streaming to disk with a size limit.

#### 10.14 `UPLOAD_DIR` is unused; exam metadata is ignored on upload — **partially fixed**

- `settings.UPLOAD_DIR` is still declared but never referenced. Uploaded files are converted directly into `processed_md/<course>/`.
- **Fixed:** `add_source` now reads `examYear`/`exam_type` (camelCase or snake_case) from the form and persists them via `DB.update_source` after conversion; rich (JSON) sources persist `examYear`/`examType`/`chapters` too.

#### 10.15 `scripts/chat.py` is a legacy CLI with divergent configuration

- `backend/scripts/chat.py` hardcodes `ChatGoogleGenerativeAI(model="gemini-3.5-flash-lite")`, builds its own prompt (including an “Elden Ring” easter egg), and does not use `app.config`/`llm.py`. It is useful for quick local experiments but is not the production path.

#### 10.16 Chapter-level scope is cosmetic in study generation — **fixed**

- **Where:** `chapterIds` only built scope labels; source selection ignored chapters.
- **Fix:** `_build_material` resolves chapter ids to their source, selects that source, and trims the source text to the chapter's `pageRange` when `<!-- page: N -->` markers are present (falling back to the full text when no markers match). Selected sections also pull in their linked sources.

#### 10.17 Citation rendering fields are unimplemented

- `citations.page_image_url` and `citations.bbox` exist in the schema/database, but there is no PDF page rendering or crop endpoint; the UI displays the quote text. Treat these fields as reserved.

#### 10.18 No backend test suite

- The only backend CI check is an import. There are no committed tests for the DB repository, ingestion, SSE generator, or study service. During the fix pass an ad-hoc `fastapi.testclient` script (temp `DB_PATH`) covered the fixed paths, but it is not checked in.

### Minor observations

- `_row_to_course` performs one section query per course (N+1); negligible at current scale.
- `Database()` is instantiated in `main.py` and again in each router/service module; schema initialization is idempotent, but the pattern is redundant.
- The explanation is streamed even if the user never reveals it; this costs tokens and can leak a worked answer if the UI state is bypassed.
- `study_cache` rows are read but never pruned; there is no TTL or invalidation when a source changes.
- `start-servers`/`stop-servers` use fixed `/tmp/margin-*.pid` (Linux/macOS) and `%TEMP%\margin-*.pid` (Windows) paths, so two checkouts on the same machine would share PID files; the stop script's PID-ownership check limits the damage but does not fully isolate them.

---

## 11. Security notes

- **Secrets:** `backend/.env` is gitignored; history contains only the placeholder `your-google-api-key-here`. Do not commit a real key. Rotate any key that has been shared.
- **Browser boundary:** There is no auth. CORS defaults to `http://localhost:4300`; widening it without auth exposes the API to any origin that can reach it.
- **Prompt injection:** Uploaded course text is inserted into LLM prompts without sanitization. Treat uploaded material as untrusted if the app is ever multi-user or public.
- **Output rendering:** The frontend does not use `dangerouslySetInnerHTML`/`innerHTML`, so model output is rendered as text by React.
- **Static demo:** The nginx demo serves a mock-only build; it does not expose the backend. Use HTTPS for MSW service-worker support.

---

## 12. Maintenance triggers

Update this report (and the README) when any of the following changes:

- Environment variables, defaults, or config loading (`backend/app/config.py`, `.env.example`).
- API routes, request/response schemas, or the SSE event union (`backend/app/routers/**`, `schemas.py`, `frontend/src/lib/types.ts`).
- Database schema or migration strategy (`backend/app/db.py`).
- Ingestion/conversion formats or OCR support (`backend/ingestion/convert.py`).
- Embedding model/provider or vector-store layout (`backend/ingestion/vector_store.py`).
- Ports, proxy behavior, or build modes (`frontend/vite.config.ts`, `deploy/*`).
- Test/CI commands or supported Node/Python versions.

---

## 13. Verification log

Commands run against the current tree, with results:

| Check | Command | Result |
|---|---|---|
| Frontend lint | `cd frontend && npm run lint` | Passed (no output) |
| Frontend types | `npm run typecheck` | Passed |
| Frontend tests | `npm test` | **5 files, 17 tests passed** |
| Frontend build | `npm run build` | Passed |
| Backend import | `cd backend && python -c "from app.main import app; print('ok')"` | `ok` |
| Backend from repo root | `python -c "from app.main import app"` | `ModuleNotFoundError: No module named 'app'` |
| Convert CLI | `python -m ingestion.convert --help` | Usage shown; requires `input output` |
| Index CLI | `python -m ingestion.build_index` | Synced existing `processed_md/` course |
| Backend integration (temp DB) | `python /tmp/opencode/backend_itest.py` | **29/29 checks passed** |
| Live turn history | `curl /api/sections/{id}/turns` | 200; legacy id strings hydrated to citation objects |
| Live rich source (JSON) | `POST /api/courses/{id}/sources` (JSON link) | 201; exam metadata persisted |
| Live source PATCH | `PATCH .../sources/{id}` (camelCase + chapters) | 200; fields mapped |
| Live study scope guard | `POST .../study/summary` (empty scope) | 400 |
| Live quiz (Gemini) | `POST .../study/quiz` | 502 with `detail` (upstream Gemini **503 UNAVAILABLE**) |
| Backend deps consistency | `cd backend && python -m pip check` | `No broken requirements found.` |
| Requirements ↔ imports | AST scan of `backend/**/*.py` vs `requirements*.txt` | Every third-party import covered; no unused entries |

**Fixed-path checks (temp DB):** turn hydration + orphan hiding, JSON rich-source add, source PATCH mapping, study scope 400/404, summary cache hit (no second LLM call), deterministic cache id, quiz normalization (true/false options, non-empty citations, `correctAnswer` in options), and stream-failure cleanup (error frame + turn deleted).

**Not re-run in this session:** Playwright E2E, Docker Compose. Commands and expected outputs for those are in [§6](#6-setup) and [§9](#9-testing-and-ci).

**Assumptions:** Node 22.12+ and Python 3.11+ are the supported baselines (CI uses Node 22 / Python 3.11); the local machine used Node 22.22.2 / Python 3.14.4. The Gemini model id `gemini-3.5-flash-lite` is taken from the current config; confirm availability in your account before relying on it.

**Open verification items.** These could not be settled from the code and the local run, and are marked rather than asserted:

- `[VERIFY: gemini-3.5-flash-lite serves reliably]` — the id is what `config.py`, `.env.example`, and `scripts/chat.py` specify, and a live quiz call reached the model, but Gemini returned **503 UNAVAILABLE** ("high demand") during this session, so no successful structured generation was observed end-to-end.
- `[VERIFY: the Docker Compose demo serves correctly on :4301 in this environment]` — `deploy/compose.yaml` and `deploy/nginx.conf` were read, not run.
- `[VERIFY: Playwright E2E passes on this machine]` — Chromium is installed but cannot launch: the shared libraries `libnspr4.so`, `libnss3.so`, and `libasound.so.2` are missing and cannot be installed without root (`sudo` requires a password). The Vitest suite was the only frontend test executed.
- `[VERIFY: CI passes on GitHub]` — the workflow was validated by reading it and by running the same commands locally, but it has not run in Actions.
- `[VERIFY: the Windows PowerShell scripts run correctly]` — `backend/scripts/*.ps1` were written to mirror the bash scripts but could not be executed here (no PowerShell on this Linux host); they are syntax-reviewed only.
- `[VERIFY: OCR uploads]` — unchanged (see [§10.4](#104-ocr-is-not-wired-into-api-uploads)); no scanned PDF was uploaded here.

---

## Appendix A — SSE event order

```
status { phase: "reading" }
  (retrieval)
status { phase: "marking" }
note { text }            // repeated, cumulative
citations { items: Citation[] }
explanation { text }     // repeated, cumulative
section { sectionId, state: "complete" }  // only when completing
done { turnId }
```

Errors are emitted as `{ type: "error", code, message, retryable }` followed by `done` when a turn/section is missing.

## Appendix B — SQLite schema summary

```
courses(id, code, title, title_ar, term, term_ar, cover, created_at)
sections(id, course_id, title, title_ar, order_index,
         prerequisites, state, source_ids, prompt, prompt_ar)
sources(id, course_id, title, title_ar, kind, "group", auto_group,
        needs_review, review_reason, review_reason_ar, processing_state,
        pages, chapters, exam_year, exam_type, exam_type_ar, url,
        pasted_text, original_file_name, original_size, section_ids,
        source_file, added_at)
turns(id, section_id, prompt, answer, note, explanation,
      citations, outcome, created_at)
citations(id, source_id, title, title_ar, page, quote, quote_ar,
          page_image_url, bbox)
study_cache(id, course_id, scope, mode, result, generated_at)
```

JSON-encoded columns: `sections.prerequisites`, `sections.source_ids`, `sources.chapters`, `sources.section_ids`, `turns.citations` (citation objects), `citations.bbox`, `study_cache.scope`, `study_cache.result`.

## Appendix C — Command cheat sheet

```bash
# Start everything (activate venv first if used)
./backend/scripts/start-servers.sh
./backend/scripts/stop-servers.sh

# Backend only
cd backend
uvicorn app.main:app --reload --port 8000
curl -s http://localhost:8000/api/health

# Frontend only
cd frontend
VITE_ENABLE_MOCKS=false npm run dev     # real backend
npm run dev                             # mocks

# Bulk ingestion
cd backend
python -m ingestion.convert raw_materials processed_md
python -m ingestion.build_index
python -c "from app.services.ingestion import seed_from_processed_md; seed_from_processed_md()"

# Reset all data
./backend/scripts/clear-library.sh --confirm

# Demo build + static serve
cd frontend && npm run build:demo
cd .. && docker compose -f deploy/compose.yaml up -d   # http://localhost:4301

# Tests
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
cd ../backend && python -c "from app.main import app; print('import ok')"
```
