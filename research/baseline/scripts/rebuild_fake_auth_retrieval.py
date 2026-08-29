#!/usr/bin/env python3
"""Rebuild and query the paper's fake_auth RAG index without invoking an LLM.

The released .pkl cache is deliberately not deserialized because pickle is an
executable format. This script uses the unchanged upstream SecurityRAG class,
the released JSON inputs, and the paper's configured embedding model/top-k.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

from huggingface_hub.constants import HF_HUB_CACHE


PROJECT_ROOT = Path(__file__).resolve().parents[3]
BASELINE_ROOT = PROJECT_ROOT / "research" / "baseline"
UPSTREAM_ROOT = BASELINE_ROOT / "upstream"
ANALYZER_ROOT = UPSTREAM_ROOT / "llm_analyzer"
SCENARIO_ROOT = UPSTREAM_ROOT / "evaluation" / "fake_auth"
RUN_ROOT = BASELINE_ROOT / "runs" / "fake-auth-retrieval-rebuild-001"

sys.path.insert(0, str(ANALYZER_ROOT))
from analyzer.security_rag import SecurityRAG  # noqa: E402


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def questions(path: Path) -> list[str]:
    return [
        line.strip()
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]


def resolved_model_revision() -> str | None:
    reference = Path(HF_HUB_CACHE) / "models--sentence-transformers--all-mpnet-base-v2" / "refs" / "main"
    return reference.read_text(encoding="utf-8").strip() if reference.exists() else None


def main() -> None:
    data_dir = SCENARIO_ROOT / "es_results"
    question_path = SCENARIO_ROOT / "config" / "questions.txt"
    source_files = sorted(data_dir.glob("*_result.json"))
    rag = SecurityRAG(embedding_model="all-mpnet-base-v2")
    chunk_count = rag.load_documents(str(data_dir))
    if chunk_count != 16:
        raise RuntimeError(f"Expected the paper's 16 fake_auth chunks, found {chunk_count}")
    if not rag.build_index(force_rebuild=True):
        raise RuntimeError("FAISS index rebuild failed")

    query_results = []
    for number, question in enumerate(questions(question_path), start=1):
        matches = rag.search(question, top_k=7)
        if len(matches) != 7:
            raise RuntimeError(f"Question {number}: expected top-k 7, got {len(matches)}")
        query_results.append({
            "question": number,
            "text": question,
            "retrieved": [
                {
                    "rank": rank,
                    "filename": metadata["filename"],
                    "section": metadata["section"],
                    "score": score,
                    "textSha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
                }
                for rank, (text, score, metadata) in enumerate(matches, start=1)
            ],
        })

    artifact = {
        "schemaVersion": "1.0",
        "phase": "A",
        "scenario": "fake_auth",
        "runKind": "retrieval-rebuild-no-llm",
        "condition": "model-revision-not-frozen-deviation",
        "upstreamCommit": "f27465aedc46d16c4a4b31eb4b09a3c4e7ffbf02",
        "embeddingModel": "all-mpnet-base-v2",
        "embeddingModelResolvedRevision": resolved_model_revision(),
        "vectorStore": "faiss.IndexFlatIP",
        "retrievalK": 7,
        "chunkCount": chunk_count,
        "modelInvoked": False,
        "referenceAnswersRead": False,
        "releasedPickleLoaded": False,
        "deviations": [
            "The upstream artifact does not pin the Hugging Face model revision.",
            "The released pickle cache was not deserialized; embeddings were rebuilt from released JSON.",
        ],
        "inputs": [
            {"path": path.relative_to(UPSTREAM_ROOT).as_posix(), "sha256": sha256(path)}
            for path in [question_path, *source_files]
        ],
        "queries": query_results,
    }
    RUN_ROOT.mkdir(parents=True, exist_ok=True)
    output = RUN_ROOT / "retrieval-results.json"
    output.write_text(json.dumps(artifact, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {output}: {len(query_results)} questions x 7 retrieved chunks")


if __name__ == "__main__":
    main()
