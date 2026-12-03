# IssuePilot — AI Assistant for Open-Source Developers

IssuePilot helps developers onboard into unfamiliar open-source repositories by combining GitHub integration, architecture/file exploration, RAG-powered codebase Q&A, issue task breakdowns, and contribution tracking.

## Architecture (Hybrid Stack)

- **`apps/web`** — Next.js (App Router), TypeScript, Tailwind CSS
- **`apps/api`** — NestJS, TypeScript, Drizzle ORM, BullMQ + Redis, PostgreSQL (`pgvector`)
- **`services/ai`** — Python FastAPI RAG service powered by Gemini LLM & Gemini Embeddings (`gemini-embedding-001`) + `pgvector`
- **`packages/shared`** — Shared TypeScript types and API contracts
- **`docker-compose.yml`** — PostgreSQL 16 (`pgvector/pgvector:pg16`), Redis 7, and Python FastAPI AI service container

## Implemented Features (Phases 1 & 2)

### Phase 1 — Foundation & Codebase Explorer
- **GitHub OAuth + PAT Fallback**:
  - Full GitHub OAuth flow with CSRF `state` verification and explicit public-only vs `repo` private-scope consent.
  - Personal Access Token (PAT) quickstart flow for instant local testing.
  - GitHub tokens encrypted at rest using AES-256-GCM and stored alongside HttpOnly JWT sessions.
- **Repository Selection & Metadata**:
  - Browse accessible GitHub repositories or connect any public `owner/repo` / GitHub URL (e.g. `immich-app/immich`, `TwiN/gatus`).
  - Persists connected repositories, stars/forks/open issues, topics, and language statistics in PostgreSQL.
- **File-Tree Explorer & Code Viewer**:
  - Branch switcher, cached Git tree storage in PostgreSQL with manual re-sync, and lazy directory fallback when GitHub truncates large monorepos.
  - File search filter, auto-detected key starting files (`README.md`, `CONTRIBUTING.md`, manifests), language breakdown bar, top contributors strip, rendered Markdown, and line-numbered source viewer.

### Phase 2 — RAG Pipeline & Codebase Q&A
- **Background Repository Indexing (`Redis + BullMQ + FastAPI`)**:
  - Downloads a repository tarball snapshot in a single authenticated GitHub request (public and authorized private repos).
  - Filters out build artifacts, lockfiles, and binaries while prioritizing docs, manifests, and core source directories.
  - Line-aware code chunking with symbol/heading boundary splitting and exact `start_line`/`end_line` tracking.
  - Batch Gemini Embeddings (`gemini-embedding-001`, 768 dimensions) stored in PostgreSQL `pgvector` with an HNSW cosine similarity index.
- **Grounded Codebase Q&A & Jump-to-Line Citations**:
  - Semantic retrieval over `pgvector` combined with filename/symbol relevance boosting and per-file result diversity.
  - Gemini (`gemini-2.5-flash`) answers grounded strictly in retrieved source chunks with persistent chat history in PostgreSQL.
  - Clickable source citations (`path/to/file.ts:12-48`) that open directly in the Code Explorer and highlight the cited line range.

## Quickstart

### 1. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

- **Gemini API Key (Required for Phase 2 AI Indexing & Q&A)**: Set `GEMINI_API_KEY` in `.env`.
- **GitHub OAuth (Optional for quickstart)**: Create a GitHub OAuth App with callback URL `http://localhost:4000/api/auth/github/callback` and set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env`.
- **PAT Quickstart**: Even without OAuth keys set, you can sign in on `http://localhost:3000` using a GitHub Personal Access Token (`public_repo` or `repo`).

### 2. Start PostgreSQL (`pgvector`), Redis & Python AI Service

```bash
docker compose up -d
```

*(Or start only Postgres & Redis with `docker compose up -d postgres redis` and run `uvicorn app.main:app --port 8000` inside `services/ai`.)*

### 3. Install Dependencies & Push Database Schema

```bash
npm install
npm run db:push
```

### 4. Run the Development Servers

```bash
npm run dev
```

- Web UI: `http://localhost:3000`
- NestJS API: `http://localhost:4000/api` (`GET /api/health`)
- FastAPI AI Service: `http://localhost:8000` (`GET /health`)

## Scripts

- `npm run dev` — Build shared package and start NestJS API + Next.js web app
- `npm run build` — Build shared package, API, and Next.js production bundle
- `npm run typecheck` — Typecheck all TypeScript workspaces
- `npm run test` — Run API and Web Vitest unit tests
- `npm run db:push` — Push Drizzle schema (including `pgvector` `code_chunks` table) to PostgreSQL
