# Supplied-Report 8 x 8 Verification Matrix

## Status and purpose

This is a deterministic, retrospective engineering experiment over reports supplied by Cadet et al. with the public `fake_auth` artifact. It is not fresh model inference and is not a new reproduction of the providers' historical model calls.

The experiment asks whether the current AegisIR B3--B6 implementation behaves consistently across all supplied RAG reports, rather than only the previously exercised Anthropic report. Its results are a pre-inference implementation check. They cannot establish that verification improves factual accuracy, semantic grounding, incident-analysis quality, or safety.

## Exact 8 x 8 matrix

The eight rows are the complete set of supplied RAG reports under `evaluation/fake_auth/llm_reports` at the pinned upstream commit:

1. `fake_auth_anthropic.md`
2. `fake_auth_cisco.md`
3. `fake_auth_deepseek.md`
4. `fake_auth_ollama.md`
5. `fake_auth_openai_gpt4.md`
6. `fake_auth_openai_gpt4o.md`
7. `fake_auth_openai_gpt52.md`
8. `fake_auth_openai_gpt5mini.md`

The eight columns are upstream `fake_auth` questions 1 through 8. The resulting 64 report-question cells are the fixed denominator. Reports are not sampled, ranked, or removed after outcomes are seen.

For each cell, the runner:

1. identifies the question block in the supplied Markdown report;
2. uses the unchanged upstream parser to extract final-answer items and cited chunk/source IDs;
3. resolves cited IDs only against the pinned `fake_auth/es_results` evidence pool;
4. creates one B3 candidate claim per extracted answer item, with the cell's citations;
5. applies the B4 deterministic citation/lexical-support validator;
6. applies the current deterministic B5 skeptic rules;
7. applies the deterministic B6 judge to produce `accept`, `accept-with-limitations`, or `abstain`; and
8. records the raw parse status and all intermediate outputs in the cell artifact.

Historical reports do not all use identical formatting. The frozen upstream scorer uses a lenient bold/backtick indicator fallback for Cisco when no structured final answer is present; the sanitized bundle records those extracted items rather than presenting them as equivalent to structured claims. A missing answer becomes an explicit no-answer cell and remains in the 64-cell denominator. It must not be silently repaired, regenerated, or retried with a model. Any parser change requires a new parser hash and run ID.

All cells use the same extension code, thresholds, evidence-ID resolution, and output schema. No model is invoked, so seeds, token counts, inference latency, and provider cost are not applicable to this supplied-report run. File I/O or deterministic processing time may be reported only as engineering runtime.

## Sanitized no-ground-truth boundary

The extension runner operates from a sanitized B2 bundle plus the pinned evidence pool. The bundle contains only:

- the eight supplied RAG report files;
- upstream repository, commit, licence, and file-hash metadata; and
- the frozen upstream parser identity and its parsed answer/citation fields.

The matrix runner separately reads only the eight pinned `fake_auth/es_results/*.json` evidence documents. It does not read `answers.txt`, scoring CSVs, parity outputs, or paper result tables.

`fake_auth/config/answers.txt` is excluded from the extension input bundle. Reference answers, paper scorer outputs, per-answer scores, parity results, published aggregate results, and any answer-derived labels must not be read by the B3--B6 runner or used to tune parsers, lexical thresholds, skeptic rules, judge rules, or exception handling. The runner must fail closed if a cited ID escapes the allowed evidence directory or if an input file is not in the manifest.

Ground truth may be used only after all 64 extension outputs and their hashes are frozen. A separate scoring process may then read the upstream reference answers to reproduce the paper's answer-recall metric. That scorer output must remain separate from AegisIR verification metrics. If a human semantic-support evaluation is later added, annotations must be performed under a frozen rubric and preferably blinded to provider and condition.

The supplied reports themselves may have been produced with knowledge or behavior that cannot now be reconstructed. Sanitizing the extension input prevents direct answer-key leakage into AegisIR; it does not prove that the historical reports or their underlying models were free of contamination.

## Metrics for this run

All rates report their numerator, denominator, and parse-failure handling. At minimum, the matrix artifact reports:

| Metric | Definition | Interpretation limit |
|---|---|---|
| Cell completeness | Parsed cells / 64 | Measures parser coverage, not analytical quality. |
| Citation presence | Parsed claims with at least one citation / parsed claims | Presence does not imply that a citation supports the claim. |
| Citation-ID resolution | Cited IDs resolving to an allowed `es_results` document / all cited IDs | Establishes identifier/provenance integrity only, not citation correctness. |
| Lexical support gate pass | Candidate answer items accepted by the B4 implementation / extracted nonempty answer items | The current validator uses token overlap and identifier checks; it is not a semantic entailment metric. |
| Skeptic challenge rate | Parsed claims challenged by the deterministic B5 rules / parsed claims | Measures fixed rule activation, not adversarial reasoning quality. |
| Judge outcome distribution | Counts and rates of `accept`, `accept-with-limitations`, and `abstain` | These are outputs of the deterministic gate, not calibrated correctness or safety decisions. |
| Report-level coverage | Reports with a recorded outcome for all eight cells / 8 | Measures pipeline robustness across supplied formats. |
| Determinism | Equality of complete output hashes across repeated runs with identical inputs/code | Demonstrates repeatability only. |

Results are shown per report and per question as well as in aggregate. Parse failures remain visible and are never converted into validator rejection, skeptic challenge, or judge abstention unless a separately frozen policy explicitly defines that mapping.

The following are not valid metrics for this run without additional annotation or fresh inference: unsupported-claim rate, citation precision, citation recall, semantic entailment, factual accuracy improvement, hallucination reduction, selective risk, calibration, token/cost trade-offs, or latency overhead of agents.

### Critical metric limitations

Lexical citation support is not semantic entailment. Token overlap can accept a source that repeats entities or numbers while contradicting the claim, and it can reject a valid paraphrase. Therefore the B4 acceptance rate must be labelled `deterministic lexical-validator acceptance`, never `citation correctness`, `evidence groundedness`, or `supported-claim rate`.

The current skeptic is deterministic application code. It detects a small frozen set of patterns, such as an explicit `C2 server` assertion when that phrase is absent from cited text. It is an engineering ablation, not an LLM skeptic/agent result and not evidence that multi-agent debate improves incident analysis. The current judge is likewise a deterministic decision function, not an LLM adjudicator.

## Permissible claims

If supported by the resulting artifacts, this experiment may be described as follows:

- “We executed the deterministic AegisIR B3--B6 engineering pipeline across all 64 cells formed by eight supplied `fake_auth` RAG reports and eight upstream questions.”
- “Under the pinned parser and evidence manifest, X of 64 cells were parseable, Y of Z cited IDs resolved, the lexical validator accepted A claims, and the deterministic skeptic challenged B claims.”
- “Repeated execution over identical supplied artifacts produced identical output hashes.”
- “This retrospective matrix exposed report-format and rule-coverage limitations that informed the preregistered fresh-inference experiment.”

This experiment alone does not permit claims that:

- AegisIR improves on the paper's models, answer recall, factual accuracy, grounding, or safety;
- the eight supplied reports are independent experimental repetitions;
- any report filename identifies the exact current provider/model version or allows a fair modern provider comparison;
- lexical validation proves that claims are supported;
- the deterministic skeptic or judge demonstrates a multi-agent LLM benefit;
- supplied-report processing measures fresh inference latency, tokens, or cost;
- results generalize beyond the single public `fake_auth` scenario; or
- AegisIR reproduced the private Active Directory evaluation or the full paper.

Any comparison to the paper's answer-recall scores must be explicitly labelled a separate re-score of supplied outputs, not fresh generation.

## Next fresh-inference experiment

After the matrix runner, parser, schemas, prompts, thresholds, evidence manifest, and evaluation rubric are frozen, the next experiment is paired fresh inference on the same pinned `fake_auth` questions and retrieval bundles.

For each question and supported seed, the upstream-style B2 investigator is called once with the recorded provider/model version, temperature `0.1`, output limit `4000`, prompt limit `60000` characters, `all-mpnet-base-v2` revision, FAISS implementation, and `k = 7`. Its raw response and exact retrieved evidence are hashed and cached. That identical frozen B2 response/evidence pair is then supplied to B3--B6; the investigator is not regenerated separately for each condition.

The fresh run records prompts, outputs, retries, failures, tokens, latency, cost, provider date, model identifiers, and deviations. The upstream reference answers remain scorer-only. Semantic citation support and unsupported claims require blinded human annotation under the frozen rubric; an LLM judge is not ground truth. Stochastic comparisons use the repetitions, paired analysis, uncertainty reporting, and second-model replication required by the research protocol.

Until that fresh-inference run is completed, the 8 x 8 matrix remains a deterministic compatibility and instrumentation test over historical supplied artifacts.
