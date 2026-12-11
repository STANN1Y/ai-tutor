# AI Tutor (Margin)

Course-agnostic RAG tutor. Front end (`frontend/`) is a React + Vite app ("Margin") that displays a
shelf of course binders; the Python backend (`backend/`) converts course material, chunks it, builds
per-course vector indexes, and serves the RAG chat contract the front end targets.

## Layout

```
.
├── backend/           # Python ingestion + RAG service
│   ├── ingestion/     # convert.py, chunker.py, vector_store.py, build_index.py
│   ├── scripts/       # chat.py (CLI RAG loop; was AI_Test.py)
│   ├── raw_materials/ # source PDFs / markdown per course
│   ├── processed_md/  # converted markdown per course
│   ├── requirements.txt       # cross-platform deps
│   ├── requirements-windows.txt   # Windows-only OCR deps (winocr, pywin32)
│   ├── .env.example            # copy to .env and add your GOOGLE_API_KEY
│   └── .env                    # local secrets (gitignored)
├── frontend/          # React + Vite app (Margin). Commands run from here.
│   ├── src/
│   ├── deploy/        # moved to repo root (see below)
│   └── ...
├── deploy/            # nginx compose for serving the static demo build
│   ├── compose.yaml   # serves ../frontend/dist on :4301
│   └── nginx.conf
├── .gitignore
└── README.md
```

## Quick start

### Front end
```bash
cd frontend
npm install          # Node 22.12+
npm run dev          # http://localhost:4300
npm run build:demo   # production build with MSW fixtures
```

From the repo root, serve the demo:
```bash
docker compose -f deploy/compose.yaml up -d   # serves frontend/dist on :4301
```

### Backend
```bash
cd backend
cp .env.example .env          # then add your GOOGLE_API_KEY
pip install -r requirements.txt
# Windows only: pip install -r requirements-windows.txt
python -m ingestion.build_index   # build per-course Chroma indexes from processed_md/
python -m scripts.chat            # CLI RAG loop
```

## Notes

- `frontend/` and `backend/` are intentionally not wired to each other yet; the front end
  currently runs against MSW fixtures. Connecting the FastAPI/HTTP layer is a follow-up task.
- No Tailwind, no UI kit — front end uses bespoke CSS modules + `src/styles/tokens.css`.
- Secrets and local build outputs are gitignored (`.env`, `__pycache__/`, `chroma_db/`,
  `node_modules/`, `dist/`).
