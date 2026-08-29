# AegisIR

AegisIR is an evidence-grounded cloud incident triage system and research platform. The first milestone is deliberately deterministic: it generates an AWS-style credential-compromise case, validates and normalizes the events, reconstructs an evidence-linked timeline, and scores the result against ground truth.

This repository separates two claims:

1. **Phase A — reproduction:** independently reproduce the published single-agent RAG baseline from Cadet et al. (2026).
2. **Phase B — extension:** test whether claim-level citations, a skeptic, a judge, abstention, and a policy gate improve grounding and response safety.

No component executes real cloud remediation. Future response actions remain simulated and require an explicit approval boundary.

## Run

```bash
npm install
npm test
npm run typecheck
npm run demo
npm run demo:baseline
npm run verify:artifact
npm run demo:fake-auth-b6
npm run verify:parity
npm run verify:retrieval
npm run export:b2-bundle
npm run experiment:matrix
npm run prepare:annotations
npm run annotation:serve
```

## Phase A adapter (current scope)

`npm run demo:baseline` runs a no-network, configuration-driven adapter over a tiny fixture. It verifies our interfaces, evidence citations, and immutable manifests before we download and execute the paper's public corpus. It is **not** a claim that the published FAISS/mpnet/LLM results have been reproduced; the adapter labels its retrieval engine accordingly.

`npm run verify:artifact` hashes the selected public `fake_auth` source files and writes a provenance-only manifest. It does not execute upstream Python or invoke an LLM.

`npm run demo:fake-auth-b6` processes all eight final answers and their cited chunks from the frozen upstream `fake_auth` B2 report, validates the citation evidence, lets the Skeptic check it, then returns Judge decisions. It uses neither the paper's reference answers nor a model/API call.

`npm run verify:parity` performs a row-level comparison of the unchanged scorer output against the paper's expected 64 `fake_auth` RAG results. It fails on any missing, duplicate, unexpected, or changed provider/question value.

`npm run verify:retrieval` rebuilds the paper's 16 `fake_auth` chunks with `all-mpnet-base-v2`, runs FAISS top-k 7 retrieval for all eight questions, and records hashes/results without invoking a model or reading reference answers. It intentionally avoids deserializing the released third-party pickle cache.

`npm run export:b2-bundle` strips the supplied eight-provider B2 reports into a reference-free evidence bundle. `npm run experiment:matrix` applies the deterministic B3-B6 engineering ablation to all 64 outputs and reports explicitly limited lexical-support and challenge metrics.

`npm run prepare:annotations` creates the frozen `source-01` v2 packet from verbatim `FINAL ANSWER` spans, without reading reference answers. It keeps the annotator packet separate from operator provenance and verifies the pinned report, evidence allowlist, guide, UI assets, and hashes. `npm run annotation:serve` opens the read-only local workflow at `http://127.0.0.1:4178`; completed labels are strictly validated and downloaded as JSON rather than written by the server. Two annotators must use different assigned pseudonymous session codes and should use separate clean browser profiles or devices.

The complete operator and annotator procedure is in `docs/human-annotation-runbook.md`.

## Current vertical slice

```text
seeded AWS event simulator
  -> schema validation and normalization
  -> deterministic evidence correlation
  -> incident timeline with event IDs
  -> precision / recall / F1 evaluation
```
