# AI Tutor (Margin)

A course-agnostic RAG tutor. The front end (`frontend/`) is a React + Vite app ("Margin") that displays a shelf of course binders; the Python backend (`backend/`) converts course material, chunks it, builds per-course vector indexes, and serves the RAG chat contract the front end targets.

## Layout

```
.
├── backend/           # Python ingestion + RAG service
│   ├── app/           # FastAPI application
│   │   ├── routers/   # courses, turns, citations, study, health
│   │   ├── services/  # ingestion, rag, study
│   │   ├── config.py  # settings from backend/.env
│   │   ├── db.py      # SQLite schema & repository
│   │   ├── schemas.py # Pydantic models (API contract)
│   │   └── main.py    # FastAPI app + CORS + router mounting
│   ├── ingestion/     # convert.py, chunker.py, vector_store.py, build_index.py
│   ├── scripts/       # chat.py (CLI RAG), start/stop/clear-library (.sh + .ps1)
│   ├── raw_materials/ # source PDFs / markdown per course (gitignored)
│   ├── processed_md/  # converted markdown per course (gitignored)
│   ├── chroma_db/     # per-course vector indexes (gitignored)
│   ├── state.db       # SQLite metadata (gitignored)
│   ├── requirements.txt
│   ├── requirements-windows.txt   # Windows-only OCR deps (winocr, pywin32)
│   ├── .env.example            # copy to .env and add your GOOGLE_API_KEY
│   └── .env                    # local secrets (gitignored)
├── frontend/          # React + Vite app (Margin). Commands run from here.
│   ├── src/
│   │   ├── features/  # shelf, contents, worksheet, sources, study, progress
│   │   ├── lib/       # api, types, i18n, progress, theme, mocks
│   │   ├── ui/        # Button, Field, SiteControls, Status
│   │   └── styles/    # tokens.css, base.css
│   ├── e2e/           # Playwright tests
│   ├── public/        # favicon, MSW service worker
│   ├── package.json
│   ├── vite.config.ts # proxies /api → http://localhost:8000
│   └── README.md
├── deploy/            # nginx compose for serving the static demo build
│   ├── compose.yaml   # serves ../frontend/dist on :4301
│   └── nginx.conf
├── docs/
│   └── report.md      # architecture, setup, and known issues
├── .gitignore
├── LICENSE
└── README.md
```

## Quick Start (Development)

### Prerequisites
- **Node 22.12+** (for frontend)
- **Python 3.11+** (for backend)
- **Ollama** running locally with `nomic-embed-text` model for embeddings:
  ```bash
  ollama pull nomic-embed-text
  ollama serve
  ```
- **Google Gemini API key** for the LLM (get one at https://aistudio.google.com/apikey)

### Option A: One-command start (recommended)
```bash
# From repo root
./backend/scripts/start-servers.sh
# Backend:  http://localhost:8000  (API docs at /docs)
# Frontend: http://localhost:4300
```

### Option B: Manual start

**Backend**
```bash
cd backend
cp .env.example .env          # then add your GOOGLE_API_KEY
pip install -r requirements.txt
# Windows only: pip install -r requirements-windows.txt
uvicorn app.main:app --reload --port 8000
# API: http://localhost:8000
# Swagger UI: http://localhost:8000/docs
```

**Frontend** (in a separate terminal)
```bash
cd frontend
npm install
VITE_ENABLE_MOCKS=false npm run dev
# http://localhost:4300  (proxies /api to backend on :8000)
```

> **Frontend modes**:  
> - `VITE_ENABLE_MOCKS=true` (default) — runs against MSW fixtures, no backend needed.  
> - `VITE_ENABLE_MOCKS=false` — proxies `/api` to the real FastAPI backend.

### Server Control Scripts

**Linux / macOS (bash):**
```bash
./backend/scripts/start-servers.sh   # starts both (idempotent)
./backend/scripts/stop-servers.sh    # stops both
./backend/scripts/clear-library.sh --confirm  # wipes state.db, chroma_db/, processed_md/
```

**Windows (PowerShell):**
```powershell
.\backend\scripts\start-servers.ps1            # starts both (idempotent)
.\backend\scripts\stop-servers.ps1             # stops both
.\backend\scripts\clear-library.ps1 -Confirm   # wipes state.db, chroma_db\, processed_md\
```
If PowerShell blocks the scripts, allow local scripts once:
```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```
The PowerShell scripts use `backend\.venv\Scripts\python.exe` automatically when it exists, and write logs/PIDs to `%TEMP%\margin-*`.

> **Windows Python gotcha:** the Microsoft Store `python.exe` alias can shadow your real interpreter ("Python was not found…"). The scripts now verify the interpreter actually runs and prefer the `py` launcher, so make sure `py -3 --version` works. If you need to point at a specific interpreter, set `$env:MARGIN_PYTHON = 'C:\Path\to\python.exe'` before running. The recommended setup is a project venv:
> ```powershell
> cd backend
> py -3 -m venv .venv
> .\.venv\Scripts\python.exe -m pip install -r requirements.txt
> ```

## Ingestion Pipeline (Adding Courses)

1. **Place source files** in `backend/raw_materials/<COURSE_NAME>/` (PDFs, .md, .txt, images).
2. **Convert to Markdown** (Part 1):
   ```bash
   cd backend
   python -m ingestion.convert raw_materials processed_md  # reads raw_materials/ → writes processed_md/
   ```
   - Extracts text from PDFs (PyMuPDF), falls back to OCR on Windows.
   - On Linux, text-less PDFs fail with a clear error (OCR unavailable).
3. **Build vector indexes** (Part 2):
   ```bash
   python -m ingestion.build_index   # reads processed_md/ → writes chroma_db/
   ```
   - Idempotent: only new/changed files are re-chunked and re-embedded.
4. **Seed metadata** (creates courses, sections, sources in SQLite):
   ```bash
   python -c "from app.services.ingestion import seed_from_processed_md; seed_from_processed_md()"
   ```
   Or use the CLI chat:
   ```bash
   python -m scripts.chat
   ```

## Frontend Commands (run from `frontend/`)

| Command | Description |
|---------|-------------|
| `npm run dev` | Dev server on :4300 (strictPort) |
| `npm run build` | Production build (mocks off) |
| `npm run build:demo` | Demo build with MSW fixtures |
| `npm run lint` | oxlint |
| `npm run typecheck` | tsc -b |
| `npm test` | Vitest unit/component tests |
| `npm run test:e2e` | Playwright (desktop, mobile, reduced-motion) |
| `npm run preview` | Preview production build |

## Hosted Demo (Static Build)

```bash
cd frontend
npm run build:demo
cd ..
docker compose -f deploy/compose.yaml up -d
# Serves frontend/dist on http://localhost:4301
```
- The nginx container bind-mounts `frontend/dist/` — rebuild to update without restart.
- MSW uses a service worker; access via HTTPS in production (or `http://localhost:4301` locally).

## Backend API Contract

- **Courses**: `GET /api/courses`, `POST /api/courses`, `GET /api/courses/:id`
- **Sections**: `GET /api/courses/:courseId/sections/:sectionId`
- **Sources**: list/upload via `GET|POST /api/courses/:id/sources`, update via `PATCH /api/courses/:id/sources/:sourceId`
- **Turns (chat)**: `POST /api/sections/:sectionId/turns` → stream via `GET /api/sections/:sectionId/turns/:turnId/stream` (SSE)
- **Citations**: `GET /api/citations/:id`
- **Study**: `POST /api/courses/:id/study/summary`, `POST /api/courses/:id/study/quiz` (the duel game is a client-side UI over quiz data)
- **Health**: `GET /api/health`

There are no DELETE endpoints yet.

See `backend/app/schemas.py` for the full Pydantic models (shared with `frontend/src/lib/types.ts`).

## Tests

```bash
# Frontend
cd frontend
npm run lint
npm run typecheck
npm test
npm run test:e2e    # requires: npx playwright install chromium

# Backend (smoke)
cd backend
python -c "from app.main import app; print('import ok')"
uvicorn app.main:app --port 8001 &  # test startup
curl -s http://localhost:8001/api/health
```

## Notes & Caveats

- **No Tailwind, no UI kit** — bespoke CSS modules + `src/styles/tokens.css` (paper, ink, cobalt, red pencil, highlighter).
- **RTL/Arabic support** via `Noto Naskh Arabic` / `Noto Sans Arabic` web fonts and i18n context.
- **PDF text extraction**: Text-based PDFs work. Scanned/image-only PDFs fail with a clear error unless OCR is available; OCR dependencies are Windows-only (`requirements-windows.txt`), and the API upload path does not currently initialize OCR. Use the bulk CLI conversion path for scanned material.
- **Large files** (`raw_materials/`, `processed_md/`, `chroma_db/`, `state.db`, `uploads/`) are gitignored.
- **Secrets**: Copy `backend/.env.example` → `backend/.env` and add your `GOOGLE_API_KEY`. Never commit `.env`.
- **Technical report**: See [docs/report.md](docs/report.md) for architecture, setup, and known issues.

## License

MIT — see [LICENSE](LICENSE).