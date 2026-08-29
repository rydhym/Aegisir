# Milestone 0: deterministic evidence pipeline

## Purpose

Before adding an LLM, retrieval, or multiple agents, establish a reproducible system boundary and an evaluator that cannot be changed to favor later experiments.

## Frozen acceptance criteria

- A seed reproduces byte-equivalent scenario data.
- Every raw event is schema-validated at ingestion.
- Every incident claim cites one or more existing event IDs.
- Benign distractor events are not included in the reconstructed incident.
- Event-level precision, recall, and F1 are computed against machine-readable ground truth.
- No action is executed against AWS or any other external system.

## Current scenario

The pilot models stolen IAM credentials used for a console login without MFA, IAM enumeration, administrative policy attachment, and sensitive S3 access. Two benign events are included as distractors. The expected incident timeline contains four event IDs in chronological order.

## Next gate

Milestone 1 reproduces one public scenario from Cadet et al. without changing its query library, chunking, embedding model, retrieval value, prompt, or scoring. That reproduction remains isolated from the AegisIR extension.
