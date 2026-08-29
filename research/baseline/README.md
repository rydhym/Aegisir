# Milestone 1: Published-Baseline Adapter

This directory is the isolation boundary for reproducing one public scenario from Cadet et al., *Retrieval-Augmented LLMs for Security Incident Analysis* (CAIS 2026, arXiv:2603.18196). The adapter may translate upstream inputs and outputs into AegisIR experiment records, but it must not alter the published method.

## Fidelity contract

For a run to be labelled a **faithful Phase A reproduction**, the adapter must:

- consume an unmodified public scenario from the authors' released artifact;
- preserve the scenario questions, reference answers, network context, extracted Elasticsearch results, and query-to-MITRE mappings;
- preserve the upstream chunk construction and ordering;
- use the `all-mpnet-base-v2` embedding model and FAISS retrieval implementation;
- retrieve exactly `k = 7` chunks per question;
- preserve the upstream analyst prompt, including its instruction to provide concrete evidence or state that the answer was not found;
- use temperature `0.1`, maximum output tokens `4000`, and maximum prompt length `60000` characters;
- preserve the `FINAL ANSWER = [...]` report contract and use the unchanged upstream parser and scorer;
- record the exact upstream commit, model/provider identifier, dependency versions, inputs, configuration, retrieved chunks, output, and score;
- write new outputs to a separate run directory and never overwrite downloaded artifacts; and
- keep Phase A data and results separate from AegisIR's AWS-style Phase B scenarios and evaluators.

The adapter may perform lossless path normalization, invoke upstream commands, copy immutable inputs into a content-addressed cache, and convert an upstream result into an AegisIR manifest. Any semantic transformation of logs, chunks, questions, prompts, answers, retrieval results, or scoring moves the run out of the faithful condition. Such a run must use a distinct condition name such as `adapted-baseline` or `model-substitution`, with the deviation declared before its results.

## Claims that are not yet supported

Milestone 1 does not establish that:

- the complete paper has been independently reproduced;
- the private Active Directory experiment has been reproduced—the underlying red-team data is not public;
- the published headline values will recur under a newly sampled LLM response;
- AegisIR improves accuracy, grounding, safety, cost, or latency over the published baseline;
- claim citations, a skeptic, judge, abstention, or response policy are effective;
- results generalize to AWS, production SOCs, unseen attacks, other models, or current provider versions;
- any system is autonomous, production-ready, or safe to execute remediation; or
- downloaded third-party data may be redistributed by AegisIR.

At this milestone, a valid claim is limited to: **the released artifact for the named public scenario was ingested or executed under the recorded frozen configuration, and the resulting supplied-report or fresh-inference score was obtained by the unchanged upstream scorer.** Artifact re-scoring and fresh inference must be reported separately.

## Expected public source artifacts

Download or clone the authors' public repository from:

`https://github.com/neu-nds2/llm-sec-incident-analysis`

For the selected scenario, the adapter expects the upstream equivalents of:

```text
evaluation/<scenario>/
  config/
    questions.txt
    answers.txt
    network.txt
  es_results/
    *.json
  cache_embeddings/
    *.pkl
  llm_reports/
    *.md
```

It also expects the repository-level method and evaluation artifacts needed to interpret or reproduce the run:

```text
llm_analyzer/
  analyze.py
  requirements.txt
  [prompt, retrieval, provider, and helper modules used by analyze.py]
log_extraction/
  [query library and query/MITRE metadata]
scoring/
  analyze_cross_source.py
  cost_effectiveness.py
paper_results.md
REPRODUCIBILITY.md
LICENSE
```

The released repository contains 17 public malware-analysis scenarios drawn from Malware-Traffic-Analysis.net, Palo Alto Unit 42, and SANS Internet Storm Center. The first Milestone 1 execution should use one declared scenario—preferably `fake_auth` because the paper includes its RAG/no-RAG comparison. Raw PCAPs are not assumed to be licensed for redistribution. If a raw source artifact is downloaded, retain its original filename and checksum locally, record its source and terms, and do not commit it unless redistribution permission has been verified.

API keys, credentials, proprietary logs, and the paper's private Active Directory data must never appear in this directory or its manifests.

## Provenance and manifest contract

Every verification or inference run must have one immutable UTF-8 JSON manifest. Paths are relative to the run root where possible; timestamps use UTC RFC 3339; hashes use lowercase SHA-256 hex. Unknown values are explicit `null`, never silently omitted. The manifest must contain these fields:

```text
schema_version
run_id
run_kind                         # artifact_rescore | fresh_inference
condition_id                     # faithful_b2 | no_rag | model_substitution | adapted_baseline
phase                            # A
created_at_utc

study.paper_title
study.paper_arxiv_id             # 2603.18196
study.paper_version              # v3, when reproducing the frozen protocol
study.paper_url
study.artifact_repository_url
study.artifact_commit_sha
study.artifact_license
study.citation_bibtex_sha256

dataset.scenario_id
dataset.scenario_source_name
dataset.scenario_source_url
dataset.source_accessed_at_utc
dataset.source_license_or_terms_url
dataset.redistribution_status    # permitted | prohibited | unknown
dataset.raw_source_filename
dataset.raw_source_sha256
dataset.upstream_scenario_path
dataset.input_manifest_sha256
dataset.is_public
dataset.notes

inputs.questions.path
inputs.questions.sha256
inputs.answers.path
inputs.answers.sha256
inputs.network_context.path
inputs.network_context.sha256
inputs.es_results[] .path
inputs.es_results[] .sha256
inputs.embedding_cache.path
inputs.embedding_cache.sha256
inputs.query_library[] .path
inputs.query_library[] .sha256

baseline.embedding_model
baseline.embedding_model_revision
baseline.vector_store
baseline.distance_or_similarity
baseline.chunking_implementation_sha256
baseline.retrieval_k
baseline.prompt_path
baseline.prompt_sha256
baseline.temperature
baseline.max_output_tokens
baseline.max_prompt_characters
baseline.questions_count
baseline.scorer_path
baseline.scorer_sha256
baseline.answer_output_schema

model.provider
model.model_id
model.model_revision
model.endpoint_or_runtime
model.accessed_at_utc
model.seed
model.seed_supported

environment.os
environment.architecture
environment.python_version
environment.requirements_file_sha256
environment.dependencies[] .name
environment.dependencies[] .version
environment.hardware.cpu
environment.hardware.ram_bytes
environment.hardware.gpu
environment.hardware.vram_bytes

execution.command
execution.working_directory
execution.started_at_utc
execution.finished_at_utc
execution.wall_time_ms
execution.exit_code
execution.stdout_sha256
execution.stderr_sha256
execution.failure_class
execution.deviations[] .field
execution.deviations[] .expected
execution.deviations[] .actual
execution.deviations[] .reason

retrieval.per_question[] .question_id
retrieval.per_question[] .retrieved_chunk_ids
retrieval.per_question[] .retrieved_chunk_hashes
retrieval.per_question[] .retrieval_scores

output.report_path
output.report_sha256
output.metadata_path
output.metadata_sha256
output.raw_response_paths[]
output.raw_response_sha256[]

scoring.per_answer_path
scoring.per_answer_sha256
scoring.summary_path
scoring.summary_sha256
scoring.metric_names[]
scoring.metric_values
scoring.upstream_expected_values
scoring.discrepancies[]

usage.input_tokens
usage.output_tokens
usage.total_tokens
usage.provider_reported_cost
usage.cost_currency
usage.pricing_source_url
usage.pricing_accessed_at_utc

integrity.manifest_created_by
integrity.manifest_generator_version
integrity.manifest_sha256
integrity.git_worktree_dirty
integrity.reproduction_status       # verified | differs | failed | not_run
```

`input_manifest_sha256` must be computed from a canonical, sorted list of all scenario input paths and their hashes. `manifest_sha256` must be computed from the canonical manifest with `integrity.manifest_sha256` temporarily set to `null`. Secrets must be redacted before command, stdout, stderr, or provider metadata are stored.

## Acceptance gate

Milestone 1 passes only when:

1. every consumed artifact has a recorded SHA-256 hash and traceable public origin;
2. the upstream commit and frozen settings are explicit;
3. an included upstream report for the selected scenario is scored with the unchanged scorer;
4. generated files are separated from upstream inputs;
5. discrepancies and all deviations are recorded rather than corrected after observing results; and
6. the result is described as a selected-scenario artifact verification or fresh inference run, not as reproduction of the entire paper.

The broader Phase A procedure is documented in `../../docs/baseline-reproduction.md`.
