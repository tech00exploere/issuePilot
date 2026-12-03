from __future__ import annotations

import time
from dataclasses import dataclass

from google import genai
from google.genai import types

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
