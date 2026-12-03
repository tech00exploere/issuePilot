from app.rag.chunker import (
    chunk_file_content,
    detect_language,
    file_priority_score,
    should_skip_path,
)


def test_should_skip_non_source_paths() -> None:
    assert should_skip_path("node_modules/react/index.js") is True
    assert should_skip_path("dist/main.js") is True
    assert should_skip_path("package-lock.json") is True
    assert should_skip_path("assets/logo.png") is True
    assert should_skip_path("src/upload/upload.service.ts") is False


def test_detect_language_and_priority() -> None:
    assert detect_language("src/main.ts") == "TypeScript"
    assert detect_language("Dockerfile") == "Dockerfile"
    assert file_priority_score("README.md") < file_priority_score("src/app.ts")
    assert file_priority_score("src/app.ts") < file_priority_score("src/app.spec.ts")


def test_chunk_file_content_preserves_lines_and_symbols() -> None:
    lines = [
        "export class UploadService {",
        "  async uploadImage(file: Buffer) {",
        "    return file.byteLength;",
        "  }",
        "}",
        "",
        "export async function validateUpload(name: string) {",
        "  return name.endsWith('.jpg');",
        "}",
    ]
    source = "\n".join(lines * 20)
    chunks = chunk_file_content("src/upload.service.ts", source, max_chars=450, overlap_lines=3)

    assert len(chunks) >= 2
    assert chunks[0].start_line == 1
    assert chunks[0].language == "TypeScript"
    assert chunks[0].symbol_name == "UploadService"
    for chunk in chunks:
        assert 1 <= chunk.start_line <= chunk.end_line
        assert chunk.content.strip() != ""
