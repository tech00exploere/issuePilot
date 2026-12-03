from __future__ import annotations

import re
from contextlib import contextmanager
from typing import Iterator

import psycopg
from pgvector.psycopg import register_vector

from .chunker import CodeChunkData
from .gemini_client import RetrievedChunk


class VectorStore:
    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    @contextmanager
    def _connection(self) -> Iterator[psycopg.Connection]:
        with psycopg.connect(self._database_url, autocommit=False) as conn:
            register_vector(conn)
            yield conn

    def check_health(self) -> bool:
        try:
            with psycopg.connect(self._database_url, connect_timeout=3) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT 1")
            return True
        except Exception:  # noqa: BLE001
            return False

    def update_job_progress(
        self,
        job_id: str,
        *,
        status: str | None = None,
        total_files: int | None = None,
        processed_files: int | None = None,
        total_chunks: int | None = None,
        mark_started: bool = False,
    ) -> None:
        assignments = ["updated_at = NOW()"]
        params: list[object] = []

        if status is not None:
            assignments.append("status = %s")
            params.append(status)
        if total_files is not None:
            assignments.append("total_files = %s")
            params.append(total_files)
        if processed_files is not None:
            assignments.append("processed_files = %s")
            params.append(processed_files)
        if total_chunks is not None:
            assignments.append("total_chunks = %s")
            params.append(total_chunks)
        if mark_started:
            assignments.append("started_at = COALESCE(started_at, NOW())")

        params.append(job_id)
        sql = f"UPDATE indexing_jobs SET {', '.join(assignments)} WHERE id = %s::uuid"

        with self._connection() as conn:
            with conn.cursor() as cur:
                cur.execute(sql, params)
            conn.commit()

    def save_indexed_chunks(
        self,
        *,
        repository_id: str,
        branch: str,
        commit_sha: str | None,
        job_id: str,
        chunks: list[CodeChunkData],
        embeddings: list[list[float]],
    ) -> None:
        if len(chunks) != len(embeddings):
            raise ValueError("Chunks and embeddings count mismatch.")

        with self._connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM code_chunks WHERE repository_id = %s::uuid",
                    (repository_id,),
                )

                if chunks:
                    rows = [
                        (
                            repository_id,
                            branch,
                            chunk.file_path,
                            chunk.language,
                            chunk.chunk_index,
                            chunk.start_line,
                            chunk.end_line,
                            chunk.symbol_name,
                            chunk.content,
                            chunk.content_hash,
                            embedding,
                        )
                        for chunk, embedding in zip(chunks, embeddings, strict=True)
                    ]
                    cur.executemany(
                        """
                        INSERT INTO code_chunks (
                            repository_id,
                            branch,
                            file_path,
                            language,
                            chunk_index,
                            start_line,
                            end_line,
                            symbol_name,
                            content,
                            content_hash,
                            embedding
                        ) VALUES (%s::uuid, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::vector)
                        """,
                        rows,
                    )

                cur.execute(
                    """
                    UPDATE indexing_jobs
                    SET status = 'completed',
                        total_chunks = %s,
                        completed_at = NOW(),
                        updated_at = NOW(),
                        error_message = NULL
                    WHERE id = %s::uuid
                    """,
                    (len(chunks), job_id),
                )

                cur.execute(
                    """
                    UPDATE connected_repositories
                    SET index_status = 'ready',
                        indexed_branch = %s,
                        indexed_commit_sha = %s,
                        indexed_chunks_count = %s,
                        last_indexed_at = NOW(),
                        index_error = NULL,
                        updated_at = NOW()
                    WHERE id = %s::uuid
                    """,
                    (branch, commit_sha, len(chunks), repository_id),
                )

            conn.commit()

    def mark_job_failed(self, *, repository_id: str, job_id: str, error_message: str) -> None:
        truncated_error = error_message[:1000]
        with self._connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE indexing_jobs
                    SET status = 'failed',
                        error_message = %s,
                        completed_at = NOW(),
                        updated_at = NOW()
                    WHERE id = %s::uuid
                    """,
                    (truncated_error, job_id),
                )
                cur.execute(
                    """
                    UPDATE connected_repositories
                    SET index_status = 'failed',
                        index_error = %s,
                        updated_at = NOW()
                    WHERE id = %s::uuid
                    """,
                    (truncated_error, repository_id),
                )
            conn.commit()

    def search_similar_chunks(
        self,
        *,
        repository_id: str,
        query_embedding: list[float],
        question_text: str,
        limit: int = 10,
    ) -> list[RetrievedChunk]:
        candidate_limit = max(limit * 3, 24)
        query_terms = {
            token
            for token in re.findall(r"[a-zA-Z0-9_]{3,}", question_text.lower())
            if token not in {"how", "does", "work", "where", "what", "which", "this", "that", "the", "with"}
        }

        with self._connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        file_path,
                        start_line,
                        end_line,
                        language,
                        symbol_name,
                        content,
                        1 - (embedding <=> %s::vector) AS similarity
                    FROM code_chunks
                    WHERE repository_id = %s::uuid
                    ORDER BY embedding <=> %s::vector
                    LIMIT %s
                    """,
                    (query_embedding, repository_id, query_embedding, candidate_limit),
                )
                rows = cur.fetchall()

        reranked: list[RetrievedChunk] = []
        for file_path, start_line, end_line, language, symbol_name, content, similarity in rows:
            base_score = max(0.0, min(1.0, float(similarity or 0.0)))
            haystack = f"{file_path} {symbol_name or ''}".lower()
            keyword_hits = sum(1 for term in query_terms if term in haystack)
            boosted_score = min(1.0, base_score + min(0.12, keyword_hits * 0.04))

            reranked.append(
                RetrievedChunk(
                    file_path=file_path,
                    start_line=int(start_line),
                    end_line=int(end_line),
                    language=language,
                    symbol_name=symbol_name,
                    content=content,
                    score=round(boosted_score, 4),
                )
            )

        reranked.sort(key=lambda item: item.score, reverse=True)

        # Cap chunks per file so multi-file flows remain well represented in top results.
        selected: list[RetrievedChunk] = []
        per_file_counts: dict[str, int] = {}
        for item in reranked:
            count = per_file_counts.get(item.file_path, 0)
            if count >= 3:
                continue
            per_file_counts[item.file_path] = count + 1
            selected.append(item)
            if len(selected) >= limit:
                break

        return selected
