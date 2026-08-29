# `fake_auth` Extension Boundary for B3–B6

## Purpose

This document fixes the boundary between the Phase A reproduction condition **B2** and the AegisIR extension conditions **B3–B6**.

B3–B6 use only the public `fake_auth` artifact released with Cadet et al., *Retrieval-Augmented LLMs for Security Incident Analysis* (CAIS 2026, arXiv:2603.18196v3). They do not reproduce or extend the paper's private Active Directory experiment, and they do not use AegisIR's synthetic AWS scenarios in this experiment family.

The upstream artifact is available at:

`https://github.com/neu-nds2/llm-sec-incident-analysis`

Every run must record the exact upstream commit SHA and hashes of all consumed files.

## Conditions

| Condition | Definition on `fake_auth` |
|---|---|
| **B2** | Unchanged published-style targeted filtering, aggregation, `all-mpnet-base-v2` embeddings, FAISS retrieval with `k = 7`, and one investigator using the upstream questions, network context, prompt, report contract, and scorer. |
| **B3** | B2 evidence and investigator, followed by an AegisIR structured claim-to-event/source citation requirement. |
| **B4** | B3 plus deterministic validation that cited source IDs exist and that required citation fields are well formed; no additional LLM agent. |
| **B5** | B3 plus an adversarial skeptic that challenges unsupported claims, entity attribution, sequencing, and plausible benign alternatives. |
| **B6** | B5 plus a judge/policy gate that accepts, rejects, or abstains on claims and any simulated response recommendation. No external action is executed. |

B3–B6 are **extensions evaluated against B2**, not faithful Phase A reproductions. Their outputs, metrics, prompts, and manifests must be stored under distinct condition IDs and must never overwrite B2 or upstream files.

## Authoritative inputs

The following files from the pinned upstream `fake_auth` scenario are the only scenario-specific inputs permitted for B2–B6:

```text
evaluation/fake_auth/config/questions.txt
evaluation/fake_auth/config/answers.txt
evaluation/fake_auth/config/network.txt
evaluation/fake_auth/es_results/*.json
evaluation/fake_auth/cache_embeddings/*.pkl
```

The following upstream method files are also inputs because they define the baseline behavior and scoring contract:

```text
llm_analyzer/analyze.py
llm_analyzer/requirements.txt
llm_analyzer/<all prompt, chunking, retrieval, provider, and helper modules imported by analyze.py>
log_extraction/<query library and query-to-MITRE metadata used for fake_auth>
scoring/analyze_cross_source.py
```

For artifact verification or comparison to published outputs, the corresponding files are also inputs:

```text
evaluation/fake_auth/llm_reports/*.md
evaluation/fake_auth/no_rag_reports/*.md
paper_results.md
REPRODUCIBILITY.md
LICENSE
```

No files from another malware scenario may be added to the evidence pool, prompt, reference answers, calibration set, or scoring set. No private Active Directory data may be requested, inferred, or represented as available. Raw third-party PCAPs may be retained locally only when their source terms permit; they are not required when using the released `es_results` and must not be redistributed without permission.

## Frozen evidence and investigator boundary

For a controlled B2–B6 comparison, all applicable conditions must receive the same:

- pinned `fake_auth` inputs and hashes;
- upstream questions and network context;
- upstream chunk construction and ordering;
- `all-mpnet-base-v2` embedding model and recorded revision;
- FAISS retrieval implementation;
- `k = 7` retrieved chunks per question;
- base investigator model and exact model/provider version;
- investigator temperature `0.1`, output limit `4000`, and prompt limit `60000` characters;
- upstream investigator prompt and its evidence-or-`Not found` instruction; and
- retrieved chunk IDs, content hashes, and scores for paired comparisons.

The upstream reference answers are available only to the scorer. They must not be placed in retrieval, prompts, verifier context, skeptic context, judge context, calibration examples, or response-planning instructions.

To isolate the effect of verification, B3–B6 operate **after** the frozen B2 investigator response and retrieved evidence. An extension component may consume the investigator output, the same retrieved chunks, question identity, and network context. It may not query additional scenario logs, expand retrieval, or regenerate a more favorable B2 answer unless that behavior is declared and evaluated as a separate non-primary ablation.

The preferred paired design caches one B2 investigator response per stochastic run and supplies that identical response and evidence bundle to B3–B6. If a condition regenerates the investigator response, it is not a paired verification comparison and must be labelled accordingly.

## Permitted extension operations

B3–B6 may add new, separately hashed AegisIR artifacts after the B2 boundary:

- a structured claim schema containing claim IDs, claim text, entity/timeline fields, cited upstream source or chunk IDs, and verifier status;
- deterministic checks for citation existence, schema validity, and identifier integrity;
- a skeptic prompt and output that identify unsupported claims, contradictions, missing evidence, and benign alternatives;
- a judge prompt and output that accept, reject, revise, or abstain on individual claims;
- a simulated recommendation schema and policy decision with an explicit human-approval requirement;
- extension-only metrics, blinded annotations, adjudication records, latency, token, and cost measurements; and
- ablations that remove one extension component while leaving the frozen investigator and evidence bundle unchanged.

All new prompts, schemas, thresholds, parsers, adjudication rules, and metric implementations must be frozen and hashed before the locked evaluation. Calibration and development examples must not contain the evaluated `fake_auth` reference answers unless the analysis is explicitly labelled exploratory and non-generalizing.

## Changes that invalidate Phase A fidelity

Any of the following prevents a run from being described as a faithful Phase A/B2 reproduction:

- editing, paraphrasing, reordering, adding, or removing upstream questions, reference answers, or network context;
- editing the query library, extracted Elasticsearch JSON, chunk construction, chunk order, embedding model, FAISS behavior, or retrieval value;
- adding evidence from other scenarios, external threat intelligence, internet search, analyst notes, or generated facts;
- exposing reference answers to any model or retrieval component;
- changing the upstream base prompt, answer schema, parser, scorer, metric definition, temperature, prompt limit, or output limit;
- substituting a provider/model without a `model-substitution` label and recorded deviation;
- selecting only favorable questions, outputs, seeds, models, or retries after examining results;
- repairing citations or answers manually before scoring;
- treating AegisIR claim-level metrics as if they were metrics reported by the paper;
- merging B3–B6 output into an upstream report and scoring the merged report as B2;
- overwriting upstream caches, reports, answers, or result tables; or
- describing a re-score of supplied reports as independently rerun model inference.

Such changes may be useful experiments, but they require a distinct condition, a complete deviation record, and claims limited to that modified setup.

## Evaluation and claim discipline

The original upstream scorer remains authoritative for the paper's `fake_auth` answer-recall outcome. AegisIR extension outcomes must be reported separately, including their annotation procedure and denominator.

Permissible B3–B6 metrics include:

- unsupported-claim rate;
- citation source-ID validity, precision, recall, and coverage;
- claim acceptance, rejection, revision, and abstention rates;
- entity and timeline correctness under a frozen annotation rubric;
- benign-alternative identification rate;
- unsafe simulated recommendation rate and missed-critical-recommendation rate;
- selective risk and coverage;
- added latency, token usage, and monetary cost; and
- paired changes relative to the identical B2 investigator output.

Any claim must name the evaluated condition, `fake_auth` artifact, model/version, number of questions and stochastic runs, scoring or annotation method, effect size, uncertainty, and cost/latency trade-off.

Permissible formulations, only when supported by observed results, include:

- “On the pinned public `fake_auth` artifact and model `<id>`, B4's deterministic citation validation changed source-ID validity from X to Y relative to the frozen B2 investigator output.”
- “On `fake_auth`, the B5 skeptic reduced the measured unsupported-claim rate by X percentage points under our preregistered annotation rubric, while adding Y seconds and Z tokens per question.”
- “For the evaluated `fake_auth` questions, B6 abstained on X% of cases and achieved Y selective risk at Z coverage relative to B2.”
- “These results are an AegisIR extension experiment over the paper's released artifact; they are not results reported by Cadet et al.”

The following claims are not permissible from this experiment alone:

- that AegisIR reproduced the full paper or its private Active Directory evaluation;
- that B3–B6 improve cloud, AWS, or real-world SOC incident response;
- that multi-agent verification is generally superior across datasets or models;
- that the workflow prevents hallucinations, proves evidence entailment, or is safe;
- that simulated recommendations justify autonomous remediation;
- that statistically significant or model-independent improvement exists without the preregistered repetitions, paired analysis, uncertainty, and second-model replication; or
- that upstream data, method, prompts, code, or results are original AegisIR contributions.

Because `fake_auth` is a single public malware-traffic scenario, its extension results are a mechanism demonstration and internal-validity study. External-validity claims require the separate labelled AWS-style benchmark, held-out attack families, benign lookalikes, and additional models defined for Phase B.

## Required run record

Each B3–B6 run manifest must reference its parent B2 run and include:

- upstream repository URL, commit SHA, licence, and citation;
- hashes of every authoritative input and the parent B2 report/evidence bundle;
- scenario ID `fake_auth`, condition ID, run ID, seed, and parent run ID;
- exact model/provider identifiers and access date for every invoked agent;
- hashes of all extension prompts, schemas, parsers, policies, thresholds, and evaluator code;
- per-question retrieved chunk IDs/hashes proving evidence parity with B2;
- raw and parsed outputs for investigator and extension components;
- token, latency, cost, retry, timeout, and failure data per component;
- annotation version, annotator independence, adjudication status, and metric definitions;
- all deviations from the frozen boundary; and
- a final status of `valid`, `deviated`, `failed`, or `exploratory`.

No valid manifest may contain API keys, credentials, private logs, or hidden model reasoning.
