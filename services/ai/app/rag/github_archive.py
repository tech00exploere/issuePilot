from __future__ import annotations

import io
import tarfile
from dataclasses import dataclass

import httpx

from .chunker import file_priority_score, should_skip_path


@dataclass(frozen=True)
class RepoSourceFile:
    path: str
    content: str
    size: int


def _is_binary_bytes(raw: bytes) -> bool:
    return b"\x00" in raw[:4096]


def fetch_repository_files(
    owner: str,
    repo: str,
    branch: str,
    github_token: str,
    max_files: int = 600,
    max_file_bytes: int = 180_000,
) -> tuple[str | None, list[RepoSourceFile]]:
    """Downloads a repository snapshot tarball from GitHub in one authenticated API request."""
    url = f"https://api.github.com/repos/{owner}/{repo}/tarball/{branch}"
    headers = {
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {github_token}",
        "User-Agent": "IssuePilot-AI",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    with httpx.Client(follow_redirects=True, timeout=60.0) as client:
        response = client.get(url, headers=headers)
        response.raise_for_status()
        archive_bytes = response.content

    commit_sha: str | None = None
    candidates: list[tuple[str, bytes]] = []

    with tarfile.open(fileobj=io.BytesIO(archive_bytes), mode="r:gz") as tar:
        if tar.pax_headers and "comment" in tar.pax_headers:
            maybe_sha = tar.pax_headers["comment"].strip()
            if len(maybe_sha) == 40:
                commit_sha = maybe_sha

        for member in tar.getmembers():
            if not member.isfile():
                continue
            if member.size <= 0 or member.size > max_file_bytes:
                continue

            # GitHub archives wrap all files under `<owner>-<repo>-<shortsha>/...`.
            parts = member.name.split("/", 1)
            if len(parts) < 2:
                continue
            rel_path = parts[1].strip()
            if not rel_path or should_skip_path(rel_path):
                continue

            extracted = tar.extractfile(member)
            if extracted is None:
                continue
            raw = extracted.read()
            if not raw or _is_binary_bytes(raw):
                continue

            candidates.append((rel_path, raw))

    candidates.sort(key=lambda item: file_priority_score(item[0]))

    files: list[RepoSourceFile] = []
    for rel_path, raw in candidates:
        if len(files) >= max_files:
            break
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            continue
        if not text.strip():
            continue
        files.append(RepoSourceFile(path=rel_path, content=text, size=len(raw)))

    return commit_sha, files
