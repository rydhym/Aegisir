# AegisIR MVP Architecture

## Purpose

AegisIR is an evidence-grounded cloud incident-triage research prototype. The MVP ingests deterministic synthetic AWS-style security events, normalizes and correlates them into incidents, and presents an auditable timeline. Later phases add an Investigator, Skeptic, Judge, and policy-gated simulated response workflow.

The product and research pipeline share the same domain models so every prediction can be compared with stored ground truth.

## Safety Boundary

AegisIR must not make real changes to AWS or any other infrastructure.

- No production AWS credentials are accepted or stored.
- No AWS remediation SDK calls are implemented in the MVP.
- All actions use `mode: "simulation"` and produce a receipt describing what would have happened.
- An LLM may propose an action, but it cannot approve or execute one.
- The deterministic policy gate and explicit analyst approval are both required before simulated execution.
- Every investigation, proposal, decision, and simulated execution is written to an append-only audit trail.
- Unsupported or ambiguous conclusions must result in abstention or escalation, not forced action.

Any future real integration requires a separate threat model, least-privilege credentials, rollback design, deployment approval, and a distinct executor package. It is outside the MVP scope.

## System Context

```text
Scenario definition + seed
          |
          v
Synthetic AWS event generator
          |
          v
Source adapters -> canonical event store
          |
          v
Deterministic correlation + rules baseline
          |
          v
Incident, entity links, and timeline
          |
          +-----------------------> Evaluation against ground truth
          |
          v
Evidence retrieval
          |
          v
Investigator -> Skeptic -> one revision -> Judge
          |
          v
Response planner -> deterministic policy gate
          |
          v
Analyst approval -> simulated action receipt
```

## Repository Boundaries

```text
apps/
  api/                 HTTP API and application orchestration
  web/                 Analyst and evaluation dashboard
  worker/              Asynchronous generation and investigation jobs

packages/
  domain/              Shared types, schemas, enums, and invariants
  simulator/           Seeded synthetic AWS-style event generation
  ingestion/           Source adapters and canonical normalization
  correlation/         Entity linking, time windows, and incident assembly
  detection/           Deterministic rules baseline
  retrieval/           Evidence selection and bounded agent context
  agents/              Investigator, Skeptic, Planner, and Judge
  policy/              Deterministic safety and approval rules
  evaluation/          Metrics, experiment runner, and ground-truth scoring
  llm/                 Provider-neutral structured-output interface

data/
  scenarios/           Versioned scenario definitions
  ground-truth/        Expected events, timelines, labels, and safe actions

docs/                  Architecture, threat model, and evaluation protocol
```

Dependencies flow inward toward `domain`. The domain package must not import application, database, UI, LLM-provider, or AWS-specific code.

## Deterministic MVP Slice

The first vertical slice contains no LLM calls.

### 1. Scenario simulator

Input is a versioned scenario definition and fixed random seed. Output is a repeatable sequence of CloudTrail-, GuardDuty-, Security Hub-, and VPC Flow-like JSON records. The same scenario version and seed must always produce equivalent records and identifiers.

The first scenario models credential compromise:

1. Console login from an unusual IP.
2. New IAM access key creation.
3. S3 enumeration.
4. Abnormal outbound traffic.
5. Unrelated noise and at least one benign lookalike.

### 2. Ingestion and normalization

Each source adapter validates its raw record and maps it to `SecurityEvent`. Malformed records are quarantined with validation errors; they are never silently discarded.

```ts
interface SecurityEvent {
  id: string;
  scenarioId: string;
  occurredAt: string;
  ingestedAt: string;
  source: "cloudtrail" | "guardduty" | "securityhub" | "vpc_flow";
  accountId: string;
  region?: string;
  eventType: string;
  action?: string;
  actor?: EntityRef;
  target?: EntityRef;
  sourceIp?: string;
  severity: number;
  attributes: Record<string, unknown>;
  rawEventRef: string;
}
```

`rawEventRef` preserves provenance so the dashboard and evaluator can trace normalized facts to their original records.

### 3. Correlation and rules baseline

Correlation is deterministic and explainable. It links events using actor, target resource, access key, source IP, account, and bounded time windows. Every link stores a machine-readable reason and score.

The baseline detector uses explicit rules, for example:

```text
unusual login
AND access-key creation by the same principal
AND S3 enumeration within 15 minutes
=> high-risk incident candidate
```

The output is an `Incident` with ordered event IDs, entity IDs, time bounds, severity, and correlation reasons. No generative model participates in this stage.

### 4. Timeline and dashboard

The dashboard initially provides:

- Scenario generation and replay by seed.
- Incident queue with severity and status.
- Incident timeline with raw-event provenance.
- Entity and correlation-reason inspection.
- Ground-truth comparison and baseline metrics.

### 5. Evaluation

The evaluator consumes saved predictions rather than UI state. It calculates related-event precision/recall/F1 and timeline-order accuracy against versioned ground truth. Each run records scenario version, seed, strategy version, latency, and code revision when available.

The deterministic slice is complete when a scenario replay produces the same canonical events and incident, the UI exposes all provenance, and the offline evaluator scores the result.

## Future Evidence-Grounded Agent Workflow

Agents communicate through validated structured records, not unrestricted shared chat. They receive only evidence returned by the retrieval boundary.

### Investigator

The Investigator builds a hypothesis, timeline, MITRE ATT&CK mappings, unknowns, and typed claims. Every observation must cite existing event IDs. Inferences must state uncertainty and cite their supporting observations.

```ts
interface Claim {
  id: string;
  text: string;
  type: "observation" | "inference" | "hypothesis";
  evidenceEventIds: string[];
  confidence: number;
  mitreTechniqueIds?: string[];
}
```

Schema validation rejects citations to nonexistent or unretrieved events.

### Skeptic

The Skeptic independently checks each claim against the evidence, searches for contradictions and benign explanations, and returns `supported`, `partially_supported`, `unsupported`, or `contradicted`. It cannot propose or approve actions.

The Investigator receives one bounded revision opportunity. Limiting the loop controls cost, prevents endless debate, and makes experiments reproducible.

### Judge

The Judge receives the original evidence, investigation, and skeptic verdicts. It may `accept`, request `revise`, `abstain`, or `escalate`. It cannot execute actions. Missing, conflicting, or insufficient evidence should lead to abstention or escalation.

### Response planner

The Planner receives only Judge-accepted claims. It proposes the least-disruptive action from an allow-list and includes target, supporting claim IDs, operational risk, and rollback guidance.

## Policy and Approval Gate

The policy package is deterministic and has final authority over action eligibility. An LLM cannot override it.

```text
Action is eligible for simulated execution only if:
- the action type is allow-listed;
- the target is unambiguous;
- required claims are Judge-supported;
- confidence meets the configured threshold;
- the Judge disposition is accept;
- an analyst has explicitly approved it; and
- action mode is simulation.
```

Initial allow-listed actions are `disable_access_key`, `isolate_instance`, `open_ticket`, and `escalate`, but all return simulated receipts only. Rejection, abstention, policy failure, and approval decisions are retained in the audit trail.

## Research Strategy Boundary

All analysis approaches implement the same contract so they can be evaluated fairly:

```ts
interface TriageStrategy {
  analyze(input: IncidentEvidence, config: RunConfig): Promise<StrategyResult>;
}
```

Planned strategies are:

1. Deterministic rules only.
2. Single LLM without retrieval.
3. Evidence-grounded Investigator.
4. Evidence-grounded Investigator with Skeptic and Judge.
5. Verified workflow with Planner and policy gate.

Each run persists inputs, retrieved event IDs, prompt and strategy versions, model configuration, structured outputs, token usage, latency, cost estimate, and ground-truth version. This supports measurement of evidence validity, unsupported claims, correct abstention, unsafe recommendations, detection quality, latency, and cost.

## Delivery Phases

1. Freeze the scenario schema, canonical event schema, ground truth, and evaluation metrics.
2. Deliver the deterministic credential-compromise slice from simulation through dashboard and scoring.
3. Add evidence retrieval and the rules-only experiment harness.
4. Add the structured, cited Investigator.
5. Add Skeptic, one revision, Judge, and abstention behavior.
6. Add Planner, deterministic policy checks, analyst approval, and simulated receipts.
7. Expand to malicious, benign, incomplete, conflicting, noisy, and prompt-injection scenario families.
8. Run controlled comparisons and publish the dataset card, threat model, protocol, results, and limitations.
