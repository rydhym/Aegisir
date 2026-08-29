#!/usr/bin/env python3
"""Export supplied fake_auth B2 outputs without loading reference answers."""

from __future__ import annotations

import hashlib
import importlib.util
import json
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[3]
BASELINE_ROOT = PROJECT_ROOT / "research" / "baseline"
UPSTREAM_ROOT = BASELINE_ROOT / "upstream"
SCORER_PATH = UPSTREAM_ROOT / "scoring" / "analyze_cross_source.py"
REPORT_ROOT = UPSTREAM_ROOT / "evaluation" / "fake_auth" / "llm_reports"
RUN_ROOT = BASELINE_ROOT / "runs" / "fake-auth-b2-sanitized-001"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_parser():
    specification = importlib.util.spec_from_file_location("upstream_scorer", SCORER_PATH)
    if specification is None or specification.loader is None:
        raise RuntimeError("Unable to load the pinned upstream report parser")
    module = importlib.util.module_from_spec(specification)
    specification.loader.exec_module(module)
    return module


def main() -> None:
    parser = load_parser()
    reports = []
    for report_path in sorted(REPORT_ROOT.glob("*.md")):
        provider = parser.provider_of(report_path)
        if provider == "UNKNOWN":
            raise RuntimeError(f"Unknown provider report: {report_path.name}")
        text = report_path.read_text(encoding="utf-8")
        blocks = parser.split_question_blocks(text)
        outputs = []
        for question, block in sorted(blocks.items()):
            predicted, cited, retrieved = parser.extract_fields(block, lenient=provider == "Cisco 8B")
            outputs.append({
                "question": question,
                "finalAnswerTokens": sorted(predicted),
                "citedDocumentIds": sorted(cited),
                "retrievedDocumentIds": sorted(retrieved),
            })
        if len(outputs) != 8:
            raise RuntimeError(f"{report_path.name}: expected 8 outputs, found {len(outputs)}")
        reports.append({
            "provider": provider,
            "reportPath": report_path.relative_to(UPSTREAM_ROOT).as_posix(),
            "reportSha256": sha256(report_path),
            "outputs": outputs,
        })
    if len(reports) != 8:
        raise RuntimeError(f"Expected 8 provider reports, found {len(reports)}")
    artifact = {
        "schemaVersion": "1.0",
        "phase": "A-extension-input",
        "scenario": "fake_auth",
        "upstreamCommit": "f27465aedc46d16c4a4b31eb4b09a3c4e7ffbf02",
        "scorerParserSha256": sha256(SCORER_PATH),
        "referenceAnswersRead": False,
        "groundTruthFieldsIncluded": False,
        "source": "supplied-paper-b2-reports",
        "reports": reports,
    }
    RUN_ROOT.mkdir(parents=True, exist_ok=True)
    output_path = RUN_ROOT / "b2-bundle.json"
    output_path.write_text(json.dumps(artifact, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote reference-free B2 bundle: {len(reports)} providers x 8 questions")


if __name__ == "__main__":
    main()
