# IssuePilot — Mobile AI Assistant for Open-Source Developers

IssuePilot is a mobile-first developer assistant built with **Flutter**, **Express (TypeScript)**, **Python FastAPI**, **PostgreSQL (`pgvector`)**, and **Redis (`BullMQ`)** to help developers explore unfamiliar open-source repositories, understand architecture via RAG, and track contributions.

## Architecture

- **`apps/mobile`** — Flutter mobile app (Android & iOS)
  - GitHub OAuth (`issuepilot://auth/callback` deep link) + PAT quickstart + configurable Express server URL (`--dart-define=API_BASE_URL`, `10.0.2.2:4000` for Android Emulator, `localhost:4000` for iOS Simulator)
  - Connected workspaces dashboard & accessible GitHub repo selector
  - Responsive Codebase Explorer (branch switcher, language breakdown, recommended starting files, searchable file tree, rendered Markdown & line-numbered source viewer)
  - AI Codebase Q&A with background indexing progress polling and tappable line-range citations that open and highlight lines in the Explorer
  - AI Issue Discovery & Task Breakdown (heuristic beginner/intermediate/advanced scoring, cached Gemini root-cause analysis, files to inspect, implementation checklist)
  - Contribution & PR Tracking Dashboard (assigned & tracked issues, submitted PR review statuses, merged contributions, and cross-repository activity + per-repo PR viewer)
- **`apps/api`** — Express + TypeScript backend API (`:4000/api`)
  - Bearer JWT auth + AES-256-GCM encrypted GitHub tokens
  - Drizzle ORM + PostgreSQL (`pgvector`) + Redis (`BullMQ` background indexing queue)
  - GitHub REST integration, tree caching, RAG Q&A orchestration, issue analysis, and cross-repo contribution/PR tracking (`/api/contributions`, `/api/repositories/:id/pulls`)
- **`services/ai`** — Python FastAPI RAG service (`:8000`)
  - Single-request GitHub tarball ingestion, symbol-aware code chunking, Gemini embeddings (`gemini-embedding-001`), `pgvector` HNSW search, and grounded Gemini (`gemini-2.5-flash`) Q&A
- **`docker-compose.yml`** — PostgreSQL 16 (`pgvector/pgvector:pg16`), Redis 7, and FastAPI AI container

## Quickstart

### 1. Configure Environment Variables

Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` (and optionally `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`):

```powershell
Copy-Item .env.example .env
```

- **GitHub OAuth App callback URL**: `http://localhost:4000/api/auth/github/callback`
- **PAT Quickstart**: Leave OAuth keys blank locally and sign in directly in the Flutter app using a GitHub Personal Access Token (`public_repo` or `repo`).

### 2. Start PostgreSQL (`pgvector`), Redis & Python AI Service

```powershell
docker compose up -d
```

### 3. Install Express Dependencies, Push Schema & Start API

```powershell
npm install
npm run db:push
npm run dev
```

Express API runs at `http://localhost:4000/api` (health check: `GET /api/health`).

### 4. Run the Flutter Mobile App

```powershell
cd apps/mobile
flutter pub get
flutter run
```

- **Android Emulator**: connects automatically to `http://10.0.2.2:4000/api`
- **iOS Simulator**: connects automatically to `http://localhost:4000/api`
- **Physical Phone**: tap the **Server** badge on the login screen and enter `http://<YOUR-PC-LAN-IP>:4000/api`

## Production Deployment (Render + Neon)

1. Push to GitHub and create a **Render Blueprint** using [`render.yaml`](render.yaml) (provisions `issuepilot-redis`, `issuepilot-ai`, and `issuepilot-api`).
2. Supply your prompted `DATABASE_URL` (Neon PostgreSQL with `vector` + `pgcrypto` enabled), `GEMINI_API_KEY`, and optionally `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`.
3. Once `issuepilot-ai` finishes deploying, set `AI_SERVICE_URL` on `issuepilot-api` to `https://<your-issuepilot-ai>.onrender.com`.
4. If enabling GitHub OAuth, register `https://<your-issuepilot-api>.onrender.com/api/auth/github/callback` in your GitHub OAuth App (`apps/api` automatically derives `API_URL` and `GITHUB_CALLBACK_URL` from Render's `RENDER_EXTERNAL_URL` when unset).
5. Build release mobile apps against the deployed API:

```powershell
cd apps/mobile
flutter build apk --release --dart-define=API_BASE_URL=https://<your-issuepilot-api>.onrender.com/api
```
