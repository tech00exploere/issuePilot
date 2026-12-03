from __future__ import annotations

import hmac
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, Field

from .config import Settings, get_settings
from .rag.chunker import CodeChunkData, chunk_file_content
from .rag.gemini_client import GeminiConfigurationError, GeminiRagClient
from .rag.github_archive import fetch_repository_files
from .rag.store import VectorStore

app = FastAPI(
    title="IssuePilot AI Service",
    version="0.2.0",
    description="RAG codebase indexing and grounded Q&A service powered by Gemini and pgvector.",
)


class IndexRepoRequest(BaseModel):
    job_id: str
    repository_id: str
    owner: str
    repo: str
    branch: str
    github_token: str


class IndexRepoResponse(BaseModel):
    job_id: str
    repository_id: str
    branch: str
    commit_sha: str | None
    files_indexed: int
    chunks_indexed: int


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class AskCodebaseRequest(BaseModel):
    repository_id: str
    repo_full_name: str
    branch: str
    question: str = Field(min_length=2, max_length=4000)
    history: list[HistoryMessage] = Field(default_factory=list)
    top_k: int = Field(default=10, ge=1, le=20)


class CitationPayload(BaseModel):
    filePath: str
    startLine: int
    endLine: int
    language: str | None
    symbolName: str | None
    snippet: str
    score: float


class AskCodebaseResponse(BaseModel):
    answer: str
    citations: list[CitationPayload]
    model: str


class AnalyzeIssueRequest(BaseModel):
    repository_id: str
    repo_full_name: str
    branch: str
    issue_number: int
    title: str = Field(min_length=1, max_length=500)
    body: str = ""
    labels: list[str] = Field(default_factory=list)
    is_indexed: bool = False
    tree_paths: list[str] = Field(default_factory=list)
    top_k: int = Field(default=8, ge=1, le=15)


class AnalyzeIssueResponse(BaseModel):
    difficulty: Literal["beginner", "intermediate", "advanced"]
    difficultyReason: str
    problemSummary: str
    likelyArea: str
    whatToInvestigate: list[str]
    implementationPlan: list[str]
    validationSteps: list[str]
    citations: list[CitationPayload]
    model: str


def verify_internal_secret(
    x_ai_service_secret: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> None:
    expected = settings.ai_service_secret.strip()
    if not expected:
        return
    if not x_ai_service_secret or not hmac.compare_digest(x_ai_service_secret, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal AI service secret.",
        )


def get_store(settings: Settings = Depends(get_settings)) -> VectorStore:
    return VectorStore(settings.database_url)


def get_gemini_client(settings: Settings = Depends(get_settings)) -> GeminiRagClient:
    return GeminiRagClient(settings)


@app.get("/health")
def health(
    settings: Settings = Depends(get_settings),
    store: VectorStore = Depends(get_store),
) -> dict[str, object]:
    db_ok = store.check_health()
    return {
        "status": "ok" if db_ok else "degraded",
        "service": "issuepilot-ai",
        "database": "connected" if db_ok else "unreachable",
        "gemini_configured": bool(settings.gemini_api_key.strip()),
        "chat_model": settings.gemini_chat_model,
        "embedding_model": settings.gemini_embedding_model,
        "embedding_dimensions": settings.embedding_dimensions,
    }


@app.post("/api/v1/index", response_model=IndexRepoResponse)
def index_repository(
    payload: IndexRepoRequest,
    _: None = Depends(verify_internal_secret),
    settings: Settings = Depends(get_settings),
    store: VectorStore = Depends(get_store),
    gemini: GeminiRagClient = Depends(get_gemini_client),
) -> IndexRepoResponse:
    try:
        store.update_job_progress(payload.job_id, status="processing", mark_started=True)

        commit_sha, files = fetch_repository_files(
            owner=payload.owner,
            repo=payload.repo,
            branch=payload.branch,
            github_token=payload.github_token,
            max_files=settings.max_index_files,
            max_file_bytes=settings.max_file_bytes,
        )

        store.update_job_progress(
            payload.job_id,
            total_files=len(files),
            processed_files=0,
        )

        all_chunks: list[CodeChunkData] = []
        for idx, source_file in enumerate(files, start=1):
            file_chunks = chunk_file_content(source_file.path, source_file.content)
            all_chunks.extend(file_chunks)
            if idx % 25 == 0 or idx == len(files):
                store.update_job_progress(
                    payload.job_id,
                    processed_files=idx,
                    total_chunks=len(all_chunks),
                )

        embedding_inputs = [
            f"File: {chunk.file_path}\nSymbol: {chunk.symbol_name or 'N/A'}\n\n{chunk.content}"
            for chunk in all_chunks
        ]
        embeddings = gemini.embed_texts(embedding_inputs, task_type="RETRIEVAL_DOCUMENT")

        store.save_indexed_chunks(
            repository_id=payload.repository_id,
            branch=payload.branch,
            commit_sha=commit_sha,
            job_id=payload.job_id,
            chunks=all_chunks,
            embeddings=embeddings,
        )

        return IndexRepoResponse(
            job_id=payload.job_id,
            repository_id=payload.repository_id,
            branch=payload.branch,
            commit_sha=commit_sha,
            files_indexed=len(files),
            chunks_indexed=len(all_chunks),
        )
    except GeminiConfigurationError as exc:
        store.mark_job_failed(
            repository_id=payload.repository_id,
            job_id=payload.job_id,
            error_message=str(exc),
        )
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        store.mark_job_failed(
            repository_id=payload.repository_id,
            job_id=payload.job_id,
            error_message=str(exc),
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Repository indexing failed: {exc}",
        ) from exc


@app.post("/api/v1/ask", response_model=AskCodebaseResponse)
def ask_codebase(
    payload: AskCodebaseRequest,
    _: None = Depends(verify_internal_secret),
    settings: Settings = Depends(get_settings),
    store: VectorStore = Depends(get_store),
    gemini: GeminiRagClient = Depends(get_gemini_client),
) -> AskCodebaseResponse:
    try:
        query_vectors = gemini.embed_texts([payload.question], task_type="RETRIEVAL_QUERY")
        query_embedding = query_vectors[0]

        chunks = store.search_similar_chunks(
            repository_id=payload.repository_id,
            query_embedding=query_embedding,
            question_text=payload.question,
            limit=payload.top_k,
        )

        history = [item.model_dump() for item in payload.history]
        answer = gemini.answer_question(
            repo_full_name=payload.repo_full_name,
            branch=payload.branch,
            question=payload.question,
            chunks=chunks,
            history=history,
        )

        citations = [
            CitationPayload(
                filePath=chunk.file_path,
                startLine=chunk.start_line,
                endLine=chunk.end_line,
                language=chunk.language,
                symbolName=chunk.symbol_name,
                snippet=chunk.content[:320],
                score=chunk.score,
            )
            for chunk in chunks
        ]

        return AskCodebaseResponse(
            answer=answer,
            citations=citations,
            model=settings.gemini_chat_model,
        )
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Codebase Q&A failed: {exc}",
        ) from exc


@app.post("/api/v1/issues/analyze", response_model=AnalyzeIssueResponse)
def analyze_issue(
    payload: AnalyzeIssueRequest,
    _: None = Depends(verify_internal_secret),
    settings: Settings = Depends(get_settings),
    store: VectorStore = Depends(get_store),
    gemini: GeminiRagClient = Depends(get_gemini_client),
) -> AnalyzeIssueResponse:
    try:
        chunks = []
        if payload.is_indexed:
            query_text = f"{payload.title}\n{payload.body[:1200]}".strip()
            query_vectors = gemini.embed_texts([query_text], task_type="RETRIEVAL_QUERY")
            chunks = store.search_similar_chunks(
                repository_id=payload.repository_id,
                query_embedding=query_vectors[0],
                question_text=query_text,
                limit=payload.top_k,
            )

        breakdown = gemini.analyze_issue(
            repo_full_name=payload.repo_full_name,
            branch=payload.branch,
            issue_number=payload.issue_number,
            title=payload.title,
            body=payload.body,
            labels=payload.labels,
            chunks=chunks,
            tree_paths=payload.tree_paths,
        )

        citations = [
            CitationPayload(
                filePath=chunk.file_path,
                startLine=chunk.start_line,
                endLine=chunk.end_line,
                language=chunk.language,
                symbolName=chunk.symbol_name,
                snippet=chunk.content[:320],
                score=chunk.score,
            )
            for chunk in chunks
        ]

        return AnalyzeIssueResponse(
            difficulty=breakdown.difficulty,
            difficultyReason=breakdown.difficulty_reason,
            problemSummary=breakdown.problem_summary,
            likelyArea=breakdown.likely_area,
            whatToInvestigate=breakdown.what_to_investigate,
            implementationPlan=breakdown.implementation_plan,
            validationSteps=breakdown.validation_steps,
            citations=citations,
            model=settings.gemini_chat_model,
        )
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Issue analysis failed: {exc}",
        ) from exc
