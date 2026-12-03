from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass

SKIP_DIRS = {
    ".git",
    ".github/ISSUE_TEMPLATE",
    "node_modules",
    "dist",
    "build",
    ".next",
    "out",
    "coverage",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".venv",
    "venv",
    "vendor",
    "target",
    ".idea",
    ".vscode",
    ".turbo",
    ".cache",
}

SKIP_FILENAMES = {
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "poetry.lock",
    "cargo.lock",
    "go.sum",
    "composer.lock",
    "gemfile.lock",
    "bun.lockb",
}

SKIP_EXTENSIONS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
    ".ico",
    ".bmp",
    ".tiff",
    ".pdf",
    ".zip",
    ".tar",
    ".gz",
    ".7z",
    ".rar",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
    ".otf",
    ".mp3",
    ".mp4",
    ".wav",
    ".mov",
    ".avi",
    ".exe",
    ".dll",
    ".so",
    ".dylib",
    ".wasm",
    ".bin",
    ".pyc",
    ".class",
    ".jar",
    ".map",
    ".sqlite",
    ".db",
}

EXTENSION_LANGUAGE_MAP = {
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".mts": "TypeScript",
    ".cts": "TypeScript",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".py": "Python",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".kt": "Kotlin",
    ".kts": "Kotlin",
    ".rb": "Ruby",
    ".php": "PHP",
    ".cs": "C#",
    ".cpp": "C++",
    ".cc": "C++",
    ".cxx": "C++",
    ".c": "C",
    ".h": "C/C++",
    ".hpp": "C++",
    ".swift": "Swift",
    ".dart": "Dart",
    ".svelte": "Svelte",
    ".vue": "Vue",
    ".html": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".sql": "SQL",
    ".md": "Markdown",
    ".mdx": "Markdown",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".json": "JSON",
    ".toml": "TOML",
    ".sh": "Shell",
    ".bash": "Shell",
    ".zsh": "Shell",
    ".ps1": "PowerShell",
}

BOUNDARY_PATTERNS = [
    re.compile(r"^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)"),
    re.compile(r"^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z0-9_$]+)"),
    re.compile(r"^\s*(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z0-9_$]+)"),
    re.compile(r"^\s*(?:async\s+)?def\s+([A-Za-z0-9_]+)"),
    re.compile(r"^\s*func\s+(?:\([^)]+\)\s*)?([A-Za-z0-9_]+)"),
    re.compile(r"^\s*(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z0-9_]+)"),
    re.compile(r"^(#{1,3}\s+.+)$"),
]


@dataclass(frozen=True)
class CodeChunkData:
    file_path: str
    language: str | None
    chunk_index: int
    start_line: int
    end_line: int
    symbol_name: str | None
    content: str
    content_hash: str


def should_skip_path(path: str) -> bool:
    normalized = path.strip("/").replace("\\", "/")
    if not normalized:
        return True

    parts = normalized.split("/")
    for part in parts[:-1]:
        if part in SKIP_DIRS:
            return True

    filename = parts[-1].lower()
    if filename in SKIP_FILENAMES:
        return True

    if filename.endswith(".min.js") or filename.endswith(".min.css") or filename.endswith(".d.ts"):
        return True

    dot_idx = filename.rfind(".")
    if dot_idx != -1 and filename[dot_idx:] in SKIP_EXTENSIONS:
        return True

    return False


def detect_language(path: str) -> str | None:
    filename = path.rsplit("/", 1)[-1].lower()
    if filename == "dockerfile" or filename.startswith("dockerfile."):
        return "Dockerfile"
    if filename == "makefile":
        return "Makefile"

    dot_idx = filename.rfind(".")
    if dot_idx == -1:
        return None
    return EXTENSION_LANGUAGE_MAP.get(filename[dot_idx:])


def file_priority_score(path: str) -> tuple[int, int, str]:
    """Lower tuple sorts first: prioritize docs, manifests, and main source dirs before tests."""
    lower = path.lower()
    filename = lower.rsplit("/", 1)[-1]

    if filename in {"readme.md", "contributing.md", "architecture.md"}:
        return (0, len(lower), lower)
    if filename in {"package.json", "pyproject.toml", "go.mod", "cargo.toml", "docker-compose.yml"}:
        return (1, len(lower), lower)
    if any(seg in lower for seg in ("/test/", "/tests/", "__tests__", ".spec.", ".test.")):
        return (4, len(lower), lower)
    if lower.startswith(("src/", "app/", "apps/", "packages/", "services/", "lib/", "cmd/", "internal/")):
        return (2, len(lower), lower)
    if lower.endswith((".md", ".mdx")):
        return (3, len(lower), lower)
    return (3, len(lower), lower)


def extract_symbol_name(lines: list[str]) -> str | None:
    for line in lines:
        for pattern in BOUNDARY_PATTERNS:
            match = pattern.match(line)
            if match:
                return match.group(1).strip()[:120]
    return None


def _is_boundary_line(line: str) -> bool:
    return any(pattern.match(line) for pattern in BOUNDARY_PATTERNS)


def chunk_file_content(
    file_path: str,
    content: str,
    max_chars: int = 2400,
    overlap_lines: int = 12,
) -> list[CodeChunkData]:
    """Splits a source file into line-bounded chunks while preserving exact line ranges."""
    normalized = content.replace("\r\n", "\n").replace("\r", "\n")
    if not normalized.strip():
        return []

    language = detect_language(file_path)
    lines = normalized.split("\n")
    total_lines = len(lines)
    chunks: list[CodeChunkData] = []

    start_idx = 0
    chunk_index = 0
    soft_split_threshold = int(max_chars * 0.55)

    while start_idx < total_lines:
        char_count = 0
        end_idx = start_idx

        while end_idx < total_lines:
            line = lines[end_idx]
            line_len = len(line) + 1

            # Split cleanly on natural symbol boundaries once chunk is reasonably populated.
            if (
                end_idx > start_idx
                and char_count >= soft_split_threshold
                and _is_boundary_line(line)
            ):
                break

            if end_idx > start_idx and char_count + line_len > max_chars:
                break

            # Guard against a single ultra-long line exceeding max_chars by slicing inside one line.
            char_count += line_len
            end_idx += 1

        if end_idx == start_idx:
            end_idx += 1

        slice_lines = lines[start_idx:end_idx]
        chunk_text = "\n".join(slice_lines)
        if len(chunk_text) > max_chars * 2:
            chunk_text = chunk_text[: max_chars * 2]

        if chunk_text.strip():
            content_hash = hashlib.sha256(chunk_text.encode("utf-8")).hexdigest()
            chunks.append(
                CodeChunkData(
                    file_path=file_path,
                    language=language,
                    chunk_index=chunk_index,
                    start_line=start_idx + 1,
                    end_line=end_idx,
                    symbol_name=extract_symbol_name(slice_lines),
                    content=chunk_text,
                    content_hash=content_hash,
                )
            )
            chunk_index += 1

        if end_idx >= total_lines:
            break

        next_start = max(start_idx + 1, end_idx - overlap_lines)
        start_idx = next_start

    return chunks
