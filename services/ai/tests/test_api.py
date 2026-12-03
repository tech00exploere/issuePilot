from fastapi.testclient import TestClient

from app.main import app, get_gemini_client, get_store
from app.rag.gemini_client import IssueBreakdownSchema, RetrievedChunk


class FakeStore:
    def check_health(self) -> bool:
        return True

    def search_similar_chunks(self, **_kwargs):
        return [
            RetrievedChunk(
                file_path="src/upload/upload.service.ts",
                start_line=10,
                end_line=32,
                language="TypeScript",
                symbol_name="uploadImage",
                content="export async function uploadImage() { return true; }",
                score=0.91,
            )
        ]


class FakeGemini:
    def embed_texts(self, texts, **_kwargs):
        return [[0.1] * 768 for _ in texts]

    def answer_question(self, repo_full_name, branch, question, chunks, history):
        return f"Grounded answer for {repo_full_name}@{branch}: see `{chunks[0].file_path}:10-32`."

    def analyze_issue(self, **kwargs):
        return IssueBreakdownSchema(
            difficulty="beginner",
            difficulty_reason="Scoped to a single parser utility with existing unit tests.",
            problem_summary="IPv6 hosts enclosed in brackets are split incorrectly on colon.",
            likely_area="SSH connection target parser",
            what_to_investigate=["Inspect parser logic in `src/net/ssh.ts:10-40`."],
            implementation_plan=["Reproduce with IPv6 test case", "Update host/port split logic"],
            validation_steps=["Run parser unit tests for IPv4, IPv6, and hostnames"],
        )


def test_health_and_ask_endpoints() -> None:
    app.dependency_overrides[get_store] = lambda: FakeStore()
    app.dependency_overrides[get_gemini_client] = lambda: FakeGemini()

    try:
        client = TestClient(app)

        health_res = client.get("/health")
        assert health_res.status_code == 200
        assert health_res.json()["status"] == "ok"

        ask_res = client.post(
            "/api/v1/ask",
            headers={"X-AI-Service-Secret": "dev_ai_internal_secret_change_me"},
            json={
                "repository_id": "11111111-1111-4111-8111-111111111111",
                "repo_full_name": "immich-app/immich",
                "branch": "main",
                "question": "How does image upload work?",
            },
        )
        assert ask_res.status_code == 200
        body = ask_res.json()
        assert "upload.service.ts" in body["answer"]
        assert len(body["citations"]) == 1
        assert body["citations"][0]["startLine"] == 10
        assert body["citations"][0]["endLine"] == 32

        issue_res = client.post(
            "/api/v1/issues/analyze",
            headers={"X-AI-Service-Secret": "dev_ai_internal_secret_change_me"},
            json={
                "repository_id": "11111111-1111-4111-8111-111111111111",
                "repo_full_name": "TwiN/gatus",
                "branch": "master",
                "issue_number": 42,
                "title": "Fix IPv6 SSH target parsing",
                "body": "Brackets around IPv6 addresses fail port extraction.",
                "labels": ["bug", "good first issue"],
                "is_indexed": True,
            },
        )
        assert issue_res.status_code == 200
        issue_body = issue_res.json()
        assert issue_body["difficulty"] == "beginner"
        assert len(issue_body["implementationPlan"]) == 2
        assert len(issue_body["citations"]) == 1
    finally:
        app.dependency_overrides.clear()
