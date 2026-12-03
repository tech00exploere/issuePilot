from __future__ import annotations

import json
import time
from dataclasses import dataclass
from typing import Literal

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from ..config import Settings


class GeminiConfigurationError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing or invalid."""


@dataclass(frozen=True)
class RetrievedChunk:
    file_path: str
    start_line: int
    end_line: int
    language: str | None
    symbol_name: str | None
    content: str
    score: float


class IssueBreakdownSchema(BaseModel):
    difficulty: Literal["beginner", "intermediate", "advanced"]
    difficulty_reason: str = Field(min_length=5, max_length=400)
    problem_summary: str = Field(min_length=10, max_length=1200)
    likely_area: str = Field(min_length=3, max_length=300)
    what_to_investigate: list[str] = Field(min_length=1, max_length=8)
    implementation_plan: list[str] = Field(min_length=1, max_length=8)
    validation_steps: list[str] = Field(min_length=1, max_length=6)


class GeminiRagClient:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: genai.Client | None = None

    def _get_client(self) -> genai.Client:
        api_key = self._settings.gemini_api_key.strip()
        if not api_key:
            raise GeminiConfigurationError(
                "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to .env to enable RAG indexing and Q&A."
            )
        if self._client is None:
            self._client = genai.Client(api_key=api_key)
        return self._client

    def embed_texts(
        self,
        texts: list[str],
        task_type: str = "RETRIEVAL_DOCUMENT",
        batch_size: int = 50,
    ) -> list[list[float]]:
        if not texts:
            return []

        client = self._get_client()
        vectors: list[list[float]] = []

        for offset in range(0, len(texts), batch_size):
            batch = texts[offset : offset + batch_size]
            result = self._with_retry(
                lambda b=batch: client.models.embed_content(
                    model=self._settings.gemini_embedding_model,
                    contents=b,
                    config=types.EmbedContentConfig(
                        output_dimensionality=self._settings.embedding_dimensions,
                        task_type=task_type,
                    ),
                )
            )
            if not result.embeddings or len(result.embeddings) != len(batch):
                raise RuntimeError("Gemini embedding response length did not match batch size.")
            vectors.extend([list(item.values) for item in result.embeddings])

        return vectors

    def answer_question(
        self,
        repo_full_name: str,
        branch: str,
        question: str,
        chunks: list[RetrievedChunk],
        history: list[dict[str, str]],
    ) -> str:
        client = self._get_client()

        context_blocks: list[str] = []
        for idx, chunk in enumerate(chunks, start=1):
            symbol_part = f" | symbol: {chunk.symbol_name}" if chunk.symbol_name else ""
            lang_part = chunk.language or "text"
            context_blocks.append(
                f"[{idx}] File: {chunk.file_path} (lines {chunk.start_line}-{chunk.end_line}{symbol_part})\n"
                f"```{lang_part}\n{chunk.content}\n```"
            )

        history_lines: list[str] = []
        for item in history[-6:]:
            role_label = "Developer" if item.get("role") == "user" else "IssuePilot"
            history_lines.append(f"{role_label}: {item.get('content', '').strip()}")

        history_section = (
            "\n".join(history_lines) if history_lines else "No prior messages in this thread."
        )
        context_section = (
            "\n\n".join(context_blocks)
            if context_blocks
            else "No matching code chunks were retrieved from the repository index."
        )

        prompt = f"""You are IssuePilot, an expert open-source codebase assistant helping a developer understand `{repo_full_name}` (branch `{branch}`).

Rules:
1. Answer strictly using the retrieved repository code chunks below.
2. Cite exact file paths and line ranges (for example `src/auth/login.ts:12-48`) whenever describing behavior or suggesting where to look.
3. Explain the workflow clearly and concisely so a new contributor knows where code lives and how modules connect.
4. If the retrieved snippets do not contain enough evidence to answer part of the question, explicitly state what is missing rather than guessing.

Recent conversation:
{history_section}

Retrieved codebase context:
{context_section}

Developer question:
{question}
"""

        response = self._with_retry(
            lambda: client.models.generate_content(
                model=self._settings.gemini_chat_model,
                contents=prompt,
            )
        )

        text = (response.text or "").strip()
        if not text:
            return "I could not generate an answer from the retrieved repository context."
        return text

    def analyze_issue(
        self,
        *,
        repo_full_name: str,
        branch: str,
        issue_number: int,
        title: str,
        body: str,
        labels: list[str],
        chunks: list[RetrievedChunk],
        tree_paths: list[str],
    ) -> IssueBreakdownSchema:
        client = self._get_client()

        context_blocks: list[str] = []
        for idx, chunk in enumerate(chunks, start=1):
            symbol_part = f" | symbol: {chunk.symbol_name}" if chunk.symbol_name else ""
            lang_part = chunk.language or "text"
            context_blocks.append(
                f"[{idx}] File: {chunk.file_path} (lines {chunk.start_line}-{chunk.end_line}{symbol_part})\n"
                f"```{lang_part}\n{chunk.content}\n```"
            )

        context_section = (
            "\n\n".join(context_blocks)
            if context_blocks
            else "Repository vector index is not built yet. Use only the issue text and repository file paths below."
        )
        paths_preview = "\n".join(f"- {path}" for path in tree_paths[:80]) or "Unavailable"
        labels_text = ", ".join(labels) if labels else "none"

        prompt = f"""You are IssuePilot, helping an open-source contributor understand GitHub issue #{issue_number} in `{repo_full_name}` (branch `{branch}`).

Issue title: {title}
Labels: {labels_text}
Issue description:
{body[:4000] if body else "(No description provided)"}

Sample repository file paths:
{paths_preview}

Retrieved code context from vector search:
{context_section}

Instructions:
1. Classify `difficulty` honestly as `beginner`, `intermediate`, or `advanced` with a concise `difficulty_reason`.
2. Write a clear `problem_summary` explaining what the issue is about in plain language.
3. Identify `likely_area` (subsystem/module area).
4. List concrete `what_to_investigate` targets. Cite exact file paths and line ranges from the retrieved context when present; NEVER fabricate file paths, symbols, or claim to know the exact bug fix before inspecting the code.
5. Provide an actionable `implementation_plan` (step-by-step developer workflow: reproduce, inspect, implement, test) and `validation_steps` (how to test without breaking existing functionality).
"""

        response = self._with_retry(
            lambda: client.models.generate_content(
                model=self._settings.gemini_chat_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=IssueBreakdownSchema,
                ),
            )
        )

        raw = (response.text or "{}").strip()
        return IssueBreakdownSchema.model_validate(json.loads(raw))

    def _with_retry(self, fn, max_attempts: int = 3):
        last_error: Exception | None = None
        for attempt in range(max_attempts):
            try:
                return fn()
            except GeminiConfigurationError:
                raise
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                message = str(exc).lower()
                transient = any(token in message for token in ("429", "rate", "quota", "503", "timeout"))
                if not transient or attempt == max_attempts - 1:
                    raise
                time.sleep(1.5 * (2**attempt))
        if last_error is not None:
            raise last_error
        raise RuntimeError("Unexpected retry failure")
