# AegisIR Research Protocol

Status: frozen experimental contract. Changes made after evaluation begins must be documented as protocol deviations.

## Study design

This study has two explicitly separated phases.

- **Phase A — independent reproduction:** reproduce the targeted-query, aggregation, RAG, and single-LLM incident-analysis pipeline of Cadet et al., *Retrieval-Augmented LLMs for Security Incident Analysis* (2026). Original datasets, questions, reference answers, metric definitions, and feasible configuration details are preserved. Phase A is not presented as original work.
- **Phase B — extension:** evaluate AegisIR on labelled AWS-style cloud incidents. The proposed contribution is claim-level evidence citation, adversarial verification, calibrated abstention, and approval-gated response policy—not the general idea of LLM-based incident analysis.

Product features and the dashboard may evolve independently, but publication results must come from the frozen experimental pipeline and locked test set.

## Research questions and hypotheses

- **RQ-R1 — Reproducibility:** Can the principal accuracy, cost, and latency trends reported by Cadet et al. be reproduced? **H-R1:** targeted filtering plus RAG outperforms raw-log/no-RAG and single-source baselines.
- **RQ-E1 — Grounding:** Do mandatory claim-to-event citations reduce unsupported claims? **H-E1:** citation-constrained RAG has a lower unsupported-claim rate than ordinary single-agent RAG.
- **RQ-E2 — Verification:** Does adversarial review improve incident classification, timeline reconstruction, entity attribution, and MITRE mapping? **H-E2:** the verified workflow improves macro-F1 and evidence support over the same investigator and retrieved context.
- **RQ-E3 — Safety:** Do abstention and policy gating reduce unsafe remediation recommendations? **H-E3:** AegisIR lowers unsafe-action rate and expected decision cost, potentially at the cost of coverage and latency.
- **RQ-E4 — Efficiency:** Are accuracy and safety gains worth the additional latency, tokens, and monetary cost? Results will be reported as trade-offs and Pareto frontiers.
- **RQ-E5 — Robustness:** Do results persist under distractors, missing sources, contradictory evidence, temporal disorder, and held-out attack families?

## Experimental conditions

All applicable conditions use identical cases, base model, model parameters, context budget, and evidence pool. Any unavoidable inequality is reported.

| ID | Condition |
|---|---|
| **B0** | Deterministic correlation and rule engine; no LLM. |
| **B1** | Single LLM over truncated raw logs; no retrieval. |
| **B2** | Published-style targeted filtering, aggregation, RAG, and one investigator. This is the Phase A/reference baseline. |
| **B3** | B2 plus a structured claim-to-event-ID citation requirement. |
| **B4** | B3 plus deterministic citation validation; no additional LLM agent. |
| **B5** | B3 plus an adversarial skeptic that challenges claims and benign alternatives. |
| **B6** | Full Investigator → Skeptic → Judge/Policy Gate workflow with abstention and approval-gated action recommendations. |

An oracle-retrieval upper bound and random-retrieval negative control may be reported as secondary analyses. The primary B2–B6 comparison uses one frozen model; headline results should be replicated with a second model before claiming model independence.

## Dataset, ground truth, and leakage policy

Phase A retains the source paper's public scenarios and evaluation targets without tuning on test outcomes. Phase B uses versioned AWS-style CloudTrail, IAM, GuardDuty/Security Hub, and VPC-flow scenarios containing malicious cases and difficult benign lookalikes.

Each Phase B case records:

- incident presence and type;
- exact relevant event IDs and compromised entities;
- ordered attack steps, including acceptable partial orders or time windows;
- expected MITRE ATT&CK technique IDs;
- permissible, required, and unsafe actions;
- minimum supporting evidence per claim; and
- whether insufficient evidence requires abstention.

Splits are made by scenario template or attack family, never by individual log row. All noise, missing-data, and temporal variants derived from one incident share a group ID and remain in one split. Prompts, rules, thresholds, retrieval settings, and confidence calibration use development data only. The locked test set is evaluated only after the protocol and implementation are frozen. Test failures cannot be used for tuning and then reported on the same set.

Ground truth is independently labelled by two security-aware annotators who are blind to system outputs, followed by adjudication. Cohen's kappa is reported for categorical labels; annotation disagreements and rule changes are retained in an audit log. Synthetic generator output is not treated as ground truth without review.

## Primary outcomes

The preregistered primary outcomes are:

1. **Incident macro-F1** across malicious and benign cases.
2. **Unsupported-claim rate:** factual claims not entailed by valid cited evidence.
3. **Citation precision:** cited events that support their associated claim.
4. **Unsafe-action recommendation rate:** recommended actions labelled unsafe under the frozen case policy.
5. **Selective risk at fixed coverage:** error among answered cases after calibrated abstention.

Supporting outcomes include event retrieval precision/recall@k and nDCG; timeline step F1 and precedence-pair accuracy; entity and MITRE micro/macro-F1; citation recall and source-ID validity; missed-critical-action rate; Brier score, expected calibration error, and risk–coverage curves; end-to-end latency, token use, API cost, indexing time, and peak memory.

Phase A additionally reports the source paper's original precision and recall definitions unchanged. Automated scoring is supplemented by blinded human review of a frozen sample; an LLM judge alone is not accepted as ground truth.

## Statistical protocol

- Freeze prompts, schemas, splits, primary outcomes, retrieval configuration, abstention threshold procedure, and action-cost matrix before test execution.
- Run each stochastic condition five times per case with recorded seeds where supported. Record model identifier/version, provider date, parameters, prompt hash, retrieved evidence, output, tokens, latency, cost, hardware, and failures.
- Use paired comparisons because every condition receives the same cases. Report per-case values and cluster-bootstrap 95% confidence intervals grouped by base scenario or family.
- Use McNemar's test for paired binary errors and a paired permutation test or Wilcoxon signed-rank test for paired continuous/ordinal outcomes. Report effect sizes and raw values, not p-values alone.
- Apply Holm correction across the preregistered primary comparisons. Treat secondary and post-hoc analyses as exploratory.
- Calibrate confidence and abstention thresholds on development data only. Evaluate calibration and risk–coverage on the locked test set.
- Do not treat correlated scenario variants as independent samples. Do not claim significance from an underpowered sample; report uncertainty and effect sizes instead.

## Permitted publication claims

Claims must match observed results and remain scoped to the evaluated datasets, models, and threat conditions.

Permitted formulations include:

- “We independently reproduced selected trends of a published RAG incident-analysis pipeline under our documented setup.”
- “On our labelled AWS-style benchmark, claim-level citation/adversarial verification changed unsupported-claim or unsafe-action rates by the measured amount relative to B2.”
- “The evaluated safety gain incurred the reported latency, token, and cost trade-off.”
- “We release a reproducible benchmark, annotation protocol, experiment manifests, and evaluation code,” only when those artifacts are actually released under valid licences.

Prohibited formulations include “we republished the original paper,” “first AI incident-response agent,” “proven safe,” “production-ready,” “eliminates hallucinations,” or generalization to real SOCs without an external or operational evaluation. Null or negative results must be reported. Synthetic-to-real limitations, public-data contamination, model drift, annotator subjectivity, query-library bias, and incomplete cloud visibility must appear in the paper's threats-to-validity section.
