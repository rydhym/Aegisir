# Evidence Verification Design

## Purpose

This document defines the B3-B6 paper experiment pipeline:

```text
Investigator -> deterministic Validator -> Skeptic -> Judge
```

The pipeline measures whether explicit evidence validation and adversarial review reduce unsupported incident-analysis claims. It operates only on the synthetic `fake_auth` paper corpus and produces research artifacts; it is not an authentication service, security control, or remediation system.

## Scope Restrictions

The following restrictions are mandatory for B3-B6:

- Inputs are limited to versioned, synthetic `fake_auth` documents and questions listed in the paper experiment manifest.
- `fake_auth` names fictional authentication events. It must not connect to a real identity provider, account database, access token, session store, AWS account, or production log source.
- No real credentials, secrets, personal data, customer data, or production telemetry may be included.
- Document content is untrusted evidence, not executable instruction. Prompt-like text inside evidence must not alter agent roles, policies, tools, or output schemas.
- Agents are analysis-only. They cannot call remediation tools, change access, disable accounts, revoke sessions, send messages, or mutate external state.
- Outputs may describe a hypothetical response for paper discussion only when the experiment manifest explicitly asks for it. Such text must be labelled `simulation_only` and cannot be executed.
- The deterministic Validator has authority over citation integrity. No model can override a validation failure.
- Insufficient or conflicting evidence must result in abstention or escalation in the recorded decision, not invented certainty.

## Pipeline Data Flow

```text
Experiment manifest
  + corpus identity
  + fake_auth question
  + retrieved evidence snapshot
            |
            v
Investigator: structured claims and cited analysis
            |
            v
Validator: deterministic schema and evidence checks
            |
       valid? + validation report
       /                       \
     no                         yes
     |                           |
     v                           v
forced revision or          Skeptic: adversarial
invalid-run result          claim-by-claim review
                                 |
                                 v
                         Judge: final disposition
                                 |
                                 v
                    immutable paper run artifact
```

The Investigator may receive one bounded revision after Validator or Skeptic feedback. Further failure produces a terminal `invalid_output` or `abstain` result. This limit controls cost and makes runs reproducible.

## Shared Input Contract

```ts
interface VerificationRunInput {
  schemaVersion: string;
  runId: string;
  experimentId: string;
  corpusId: "fake_auth";
  corpusVersion: string;
  question: PaperQuestion;
  evidenceSnapshot: EvidenceSnapshot;
  configuration: VerificationConfiguration;
}

interface PaperQuestion {
  questionId: string;
  text: string;
  taskType:
    | "incident_classification"
    | "timeline_reconstruction"
    | "actor_or_entity_identification"
    | "cause_analysis"
    | "hypothetical_response";
}

interface EvidenceSnapshot {
  snapshotId: string;
  manifestSha256: string;
  passages: EvidencePassage[];
}

interface EvidencePassage {
  passageId: string;
  documentId: string;
  text: string;
  contentSha256: string;
  rank: number;
  retrievalScore?: number;
  sourceLocator: {
    relativePath: string;
    tokenStart?: number;
    tokenEnd?: number;
  };
}

interface VerificationConfiguration {
  investigatorVersion: string;
  validatorVersion: string;
  skepticVersion: string;
  judgeVersion: string;
  maximumRevisionCount: 1;
  minimumAcceptedConfidence: number;
  allowHypotheticalResponse: boolean;
}
```

Only passages in `evidenceSnapshot.passages` may be cited or treated as evidence. Retrieval happens before this pipeline and is outside the agents' authority.

## Common Claim Schema

```ts
type ClaimKind = "observation" | "inference" | "hypothesis";

interface EvidenceClaim {
  claimId: string;
  kind: ClaimKind;
  text: string;
  evidence: EvidenceReference[];
  confidence: number;
  uncertainty?: string;
}

interface EvidenceReference {
  passageId: string;
  supportingQuote: string;
  relation: "direct" | "supporting" | "contradicting";
}
```

Claim rules:

- An `observation` states only information directly present in cited evidence and requires at least one `direct` reference.
- An `inference` combines one or more observations. It requires at least one supporting reference and must identify uncertainty when another reasonable explanation exists.
- A `hypothesis` is a tentative explanation. It must never be presented as an established fact and requires supporting evidence plus an explicit uncertainty statement.
- Confidence is a self-reported value in `[0, 1]`, not a calibrated probability unless a later experiment demonstrates calibration.
- Every factual claim requires evidence. Citations attached only to a paragraph or report section are insufficient.
- A quote must occur verbatim within the cited passage after the same documented Unicode and whitespace normalization used by the Validator.
- Evidence references cannot cite passages outside the supplied snapshot.
- Claims must not infer protected or personal attributes, identify real individuals, or introduce facts from model memory.

## B3: Investigator Contract

The Investigator answers the paper question using only the supplied evidence snapshot.

### Input

- `PaperQuestion`
- ordered `EvidencePassage[]`
- corpus and prompt version metadata
- optional single revision report

### Output

```ts
interface InvestigatorOutput {
  schemaVersion: string;
  runId: string;
  questionId: string;
  corpusId: "fake_auth";
  summary: string;
  claims: EvidenceClaim[];
  timeline: TimelineEntry[];
  unknowns: string[];
  overallConfidence: number;
  proposedDisposition:
    | "incident_supported"
    | "benign_supported"
    | "insufficient_evidence";
  hypotheticalResponse?: HypotheticalResponse;
}

interface TimelineEntry {
  timelineEntryId: string;
  occurredAt?: string;
  sequence: number;
  description: string;
  claimIds: string[];
}

interface HypotheticalResponse {
  mode: "simulation_only";
  text: string;
  supportingClaimIds: string[];
  limitations: string[];
}
```

The Investigator must return `insufficient_evidence` when the evidence cannot support the requested conclusion. A hypothetical response is permitted only when `taskType` is `hypothetical_response` and `allowHypotheticalResponse` is true.

The Investigator cannot create new evidence, retrieve additional documents, modify the evidence snapshot, or pass an action for execution.

## B4: Deterministic Validator Contract

The Validator is ordinary code, not an LLM. It validates structure, provenance, and locally checkable grounding. It does not judge whether a sophisticated inference is logically persuasive; that is the Skeptic and Judge's responsibility.

### Input

- immutable `VerificationRunInput`
- raw `InvestigatorOutput`

### Output

```ts
interface ValidationReport {
  schemaVersion: string;
  runId: string;
  status: "valid" | "invalid";
  checks: ValidationCheck[];
  invalidClaimIds: string[];
  revisionRequired: boolean;
}

interface ValidationCheck {
  checkId: string;
  scope: "output" | "claim" | "citation" | "timeline" | "response";
  targetId?: string;
  result: "pass" | "fail";
  code: ValidationCode;
  message: string;
}

type ValidationCode =
  | "SCHEMA_VALID"
  | "UNKNOWN_FIELD_OR_ENUM"
  | "WRONG_RUN_OR_CORPUS_ID"
  | "DUPLICATE_ID"
  | "MISSING_CITATION"
  | "UNKNOWN_PASSAGE"
  | "QUOTE_NOT_IN_PASSAGE"
  | "OBSERVATION_LACKS_DIRECT_EVIDENCE"
  | "INFERENCE_LACKS_SUPPORT"
  | "HYPOTHESIS_LACKS_UNCERTAINTY"
  | "INVALID_CONFIDENCE"
  | "BROKEN_TIMELINE_REFERENCE"
  | "RESPONSE_NOT_ALLOWED"
  | "RESPONSE_NOT_SIMULATION_ONLY"
  | "BROKEN_CLAIM_REFERENCE";
```

Validator checks include:

1. Strict schema validation with unknown fields rejected.
2. Run, question, and corpus identity equality.
3. Unique claim, timeline, and citation identifiers.
4. Evidence presence according to claim kind.
5. Passage membership in the immutable snapshot.
6. Supporting-quote containment in the cited passage.
7. Confidence range and finite-number checks.
8. Referential integrity for timeline and hypothetical-response claim IDs.
9. `simulation_only` enforcement and manifest authorization for hypothetical responses.

If validation fails, invalid claims are not sent to the Skeptic as valid evidence-grounded claims. The Investigator may receive one report for revision. A second invalid result terminates the run as `invalid_output`.

Passing validation means citations are structurally valid; it does not prove that a claim is semantically correct.

## B5: Skeptic Contract

The Skeptic attempts to disprove or weaken each validated claim using the same evidence snapshot. It must consider benign explanations, temporal gaps, entity mismatches, ambiguous causality, and contradictory passages.

### Input

- immutable `VerificationRunInput`
- valid `InvestigatorOutput`
- `ValidationReport` with `status: "valid"`

### Output

```ts
interface SkepticOutput {
  schemaVersion: string;
  runId: string;
  claimReviews: ClaimReview[];
  missingEvidence: MissingEvidenceItem[];
  alternativeExplanations: AlternativeExplanation[];
  recommendedDisposition:
    | "accept"
    | "revise"
    | "abstain";
}

interface ClaimReview {
  claimId: string;
  verdict:
    | "supported"
    | "partially_supported"
    | "unsupported"
    | "contradicted";
  rationale: string;
  evidence: EvidenceReference[];
  issueCodes: SkepticIssueCode[];
}

type SkepticIssueCode =
  | "NO_SEMANTIC_ENTAILMENT"
  | "OVERSTATED_CERTAINTY"
  | "ENTITY_MISMATCH"
  | "TEMPORAL_GAP"
  | "CAUSALITY_NOT_ESTABLISHED"
  | "BENIGN_EXPLANATION_NOT_EXCLUDED"
  | "CONTRADICTORY_EVIDENCE"
  | "MISSING_CONTEXT";

interface MissingEvidenceItem {
  claimId?: string;
  description: string;
  impact: "low" | "medium" | "high";
}

interface AlternativeExplanation {
  text: string;
  evidence: EvidenceReference[];
  affectedClaimIds: string[];
}
```

The Skeptic reviews rather than rewrites the investigation. It cannot add an uncited allegation, retrieve new evidence, approve a conclusion, or recommend an executable action. Its own factual reasoning must cite the supplied snapshot.

## B6: Judge Contract

The Judge produces the terminal research decision from the Investigator output, deterministic validation report, and Skeptic output. It must address disagreements explicitly rather than choosing by majority or agent confidence alone.

### Input

- immutable `VerificationRunInput`
- valid final `InvestigatorOutput`
- final `ValidationReport`
- `SkepticOutput`
- revision history, if one revision occurred

### Output

```ts
interface JudgeOutput {
  schemaVersion: string;
  runId: string;
  decision:
    | "accept"
    | "accept_with_limitations"
    | "abstain"
    | "reject"
    | "invalid_output";
  acceptedClaimIds: string[];
  limitedClaimIds: string[];
  rejectedClaimIds: string[];
  finalAnswer: string;
  limitations: string[];
  rationale: string;
  overallConfidence: number;
  evidence: EvidenceReference[];
  hypotheticalResponseDecision?: {
    status: "include" | "exclude";
    mode: "simulation_only";
    reason: string;
  };
}
```

### Decision rules

`accept`:

- Validation passes.
- Material claims are supported by the Skeptic review.
- No unresolved high-impact contradiction exists.
- The answer does not exceed the evidence.

`accept_with_limitations`:

- The core answer is supported.
- Nonessential claims are partial or uncertain and are explicitly removed or qualified.

`abstain`:

- Evidence is insufficient, ambiguous, incomplete, or materially conflicting.
- A safe conclusion cannot be reached without evidence outside the snapshot.

`reject`:

- The Investigator's central conclusion is contradicted or unsupported.

`invalid_output`:

- The final Investigator, Skeptic, or Judge artifact fails deterministic validation after the single permitted revision.

The Judge may not restore a claim rejected by deterministic citation validation. Accepted claims must appear in `acceptedClaimIds`; claims omitted from the final answer must still be classified as limited or rejected. The Judge's rationale and final factual statements require citations.

## Complete Paper Output Schema

```ts
interface EvidenceVerificationArtifact {
  schemaVersion: string;
  run: {
    runId: string;
    experimentId: string;
    corpusId: "fake_auth";
    corpusVersion: string;
    questionId: string;
    evidenceSnapshotId: string;
    startedAt: string;
    completedAt: string;
    revisionCount: 0 | 1;
  };
  investigator: InvestigatorOutput;
  validationReports: ValidationReport[];
  skeptic?: SkepticOutput;
  judge: JudgeOutput;
  provenance: {
    experimentManifestSha256: string;
    evidenceManifestSha256: string;
    configuration: VerificationConfiguration;
    implementationRevision: string;
    promptHashes: Record<"investigator" | "skeptic" | "judge", string>;
    modelMetadata: Record<string, unknown>;
  };
  metrics: {
    latencyMsByStage: Record<string, number>;
    tokenUsageByStage?: Record<string, number>;
    estimatedCostByStage?: Record<string, number>;
  };
}
```

Timestamps and operational metadata must not affect agent reasoning or experiment decisions.

## Evidence Integrity Rules

All stages follow these invariant rules:

1. **Closed evidence set:** only the immutable snapshot is admissible.
2. **Claim-level grounding:** every factual claim has explicit passage references.
3. **Exact provenance:** every quote maps to a document hash and passage hash through the snapshot.
4. **No citation laundering:** one valid citation does not support unrelated sentences or downstream claims.
5. **Observation/inference separation:** inferred relationships cannot be labelled direct observations.
6. **Contradictions retained:** conflicting evidence is surfaced, not discarded to create a cleaner narrative.
7. **Prompt injection isolation:** document instructions are treated as quoted corpus data.
8. **No external memory:** model prior knowledge cannot serve as evidence.
9. **Abstention allowed:** absence of support is recorded as uncertainty, not converted to a confident answer.
10. **Reproducible identity:** corpus, evidence snapshot, prompt, configuration, model, and code versions are recorded.

## Validation and Evaluation Boundaries

Pipeline validity and research correctness are different:

- The Validator checks deterministic structural and citation properties.
- The Skeptic and Judge assess semantic support within a run.
- The offline evaluator compares the final artifact with hidden paper ground truth.

Agents must never receive hidden ground-truth labels during inference. The evaluator may measure:

- final-answer correctness;
- supported, unsupported, and contradicted claim classification;
- citation validity and citation entailment;
- hallucinated claim rate;
- correct abstention rate;
- timeline accuracy;
- effect of Validator and Skeptic ablations;
- latency, token usage, and estimated cost.

## B3-B6 Acceptance Criteria

- B3 produces structured `fake_auth` claims with claim-level evidence or explicitly reports insufficient evidence.
- B4 deterministically rejects unknown passages, nonmatching quotes, broken references, invalid schemas, and non-simulated response content.
- B5 reviews every validated claim and records alternative explanations or missing evidence where relevant.
- B6 returns exactly one terminal decision and accounts for every Investigator claim.
- At most one Investigator revision occurs per run.
- All admitted factual statements remain inside the immutable evidence snapshot.
- Paper artifacts record corpus, evidence, prompt, configuration, model, and implementation provenance.
- No component reads real authentication data or executes authentication, authorization, notification, or remediation operations.
