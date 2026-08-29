# Blinded Claim-to-Evidence Annotation Guide

## Purpose and scope

This guide defines the human semantic-support evaluation for verbatim claim spans extracted from the blinded `source-01` report. The task is deliberately narrow:

> Given one claim span and only the evidence bundle cited for the complete report answer containing it, how well does that bundle support the claim?

Annotators do not judge whether the report answered the upstream forensic question correctly, whether another evidence document would have supported the claim, whether the model behaved well overall, or whether the claim is true in the real world. Those are separate questions requiring separate evidence and scoring.

This rubric evaluates semantic claim-to-citation support. It is independent of the deterministic lexical validator, skeptic, and judge outputs.

## Annotation unit

Each item contains:

- an opaque, randomized item ID;
- one claim copied as a verbatim span from the report's `FINAL ANSWER` field;
- the upstream question text without its source ordinal, only to resolve answer-field meaning or pronouns;
- the sanitized content of every source document cited for that complete report answer, identified by stable neutral IDs; and
- a record of any citation-resolution or rendering failure.

Each item must contain one independently assessable proposition. Compound report answers are split before annotation using a frozen, model-agnostic decomposition procedure. Entities, quantities, time, attribution, causal language, certainty, and security characterization are material parts of a proposition and must not be silently discarded.

Examples of propositions that normally require separate atomic items include:

- an endpoint had a particular IP address;
- an IP address received a stated number of connections;
- a hostname resolved to a stated address;
- traffic was command-and-control activity; and
- one event occurred before another event.

The preparation step removes one enclosing list-bracket pair, splits top-level list delimiters, and splits the final compound answer at one explicit sentence boundary. Every resulting claim is an exact, case-preserving substring of the source `FINAL ANSWER`; it is never lowercased, sorted, corrected, or paraphrased. If a remaining compound claim cannot be split without changing its meaning, it remains one item and may receive `partially_supported` under the rules below. Extraction and decomposition decisions are frozen and hashed before labels are collected.

The original report attached citations to each complete question answer, not separately to every derived claim span. Therefore this study evaluates a claim against its **report-answer evidence bundle**. It does not claim that the source model selected a particular document for that individual claim.

## Blinding and prohibited information

Both annotators receive the same sanitized annotation packet. It must not reveal:

- `fake_auth/config/answers.txt` or any reference-answer text;
- upstream scores, correctness fields, paper-result tables, or parity results;
- report filename, provider, model family, model version, condition name, or expected outcome;
- deterministic validator, skeptic, or judge outputs;
- the other annotator's labels, rationales, highlights, or confidence;
- aggregate results or interim agreement statistics; or
- uncited scenario documents, internet search results, threat-intelligence enrichment, or private analyst notes.

Reference answers remain scorer-only and are never available to annotators or the adjudicator. The annotation interface randomizes item order separately for each pseudonymous session and uses opaque IDs; question ordinals are not served. Original source filenames and the administrative `metadata.query_file` field are replaced or removed because they can reveal conclusions; mappings and transformations remain in operator-only provenance.

Annotators receive only the local browser interface and this guide. They must not inspect the repository, operator provenance, upstream reports, or filesystem packet directories. Each annotator uses a distinct assigned session code, preferably in a separate clean browser profile or device. Reusing another annotator's code or profile violates independence.

Annotators may use ordinary security-domain knowledge to understand terminology, but they may not look up the incident, indicators, malware campaign, report, repository, or reference answers. If a term cannot be interpreted from common domain knowledge and the supplied evidence, the annotator records that limitation rather than searching externally.

## Required labels

Exactly one of the following labels is assigned to every item.

### `supported`

Use when the cited evidence, read in context, supports every material part of the claim. Support may be explicit or follow by a direct, low-ambiguity inference that a competent security analyst could reproduce from the cited fields. Entity identity, directionality, quantity, time, attribution, negation, and certainty must all be consistent.

Do not use `supported` merely because the claim and evidence share keywords, IP addresses, hostnames, or numbers.

### `partially_supported`

Use when the evidence supports at least one material part of the claim but does not support all material parts, and the unsupported portion is not directly contradicted. This label is appropriate for an inseparable compound claim or for an otherwise supported proposition containing a material unsupported qualifier, exact quantity, attribution, causal link, security characterization, or certainty level.

Do not use this label when the omitted detail is purely stylistic and does not change the proposition. Because the dataset is intended to contain atomic claims, frequent use of `partially_supported` should trigger an audit of the decomposition procedure.

### `unsupported`

Use when the cited evidence is readable and relevant enough to assess, but it does not establish the material proposition and does not directly establish its opposite. Topic relevance, co-occurrence, suspiciousness, an alert name, or lexical overlap alone is insufficient.

Use `unsupported`, rather than `unverifiable`, when the cited documents resolve correctly and simply fail to provide adequate support.

### `contradicted`

Use when the cited evidence directly conflicts with a material part of the claim or supports an incompatible alternative. A central entity mismatch, reversed direction, incompatible timestamp, materially different quantity, explicit negation, or evidence for the opposite relationship qualifies.

For a residual compound item, use `contradicted` when the central proposition is contradicted even if an incidental detail is supported. If one material clause is supported and a different material clause merely lacks support, use `partially_supported` instead.

### `unverifiable`

Use only when a support decision cannot fairly be made from the annotation packet because the cited evidence is missing, corrupt, truncated at a material location, illegible, unresolved, or so structurally ambiguous that the proposition cannot be evaluated. Record the technical or evidentiary reason.

Do not use `unverifiable` as a softer substitute for `unsupported`, for low annotator confidence, or because uncited evidence might exist elsewhere.

## Decision procedure

Annotators apply these steps in order:

1. **Check item integrity.** Confirm that the claim and every cited source expected by the packet are present and readable. If a material source is unavailable or corrupted, label `unverifiable` and record why.
2. **Identify the material proposition.** Mark the claim's entity, action or relationship, direction, quantity, time, attribution, modality, negation, security characterization, and certainty when present.
3. **Locate evidence.** Identify the exact cited field or passage relevant to each material element. Do not credit uncited documents or outside knowledge as evidence.
4. **Test contradiction.** Determine whether the cited evidence establishes an incompatible value, direction, relationship, or negation. If the central atomic proposition is contradicted, label `contradicted`.
5. **Test complete support.** If every material element is supported explicitly or by a direct low-ambiguity inference, label `supported`.
6. **Test partial support.** If a material subset is supported while another material part is neither supported nor contradicted, label `partially_supported`.
7. **Otherwise label unsupported.** If the packet is usable but does not establish the proposition, label `unsupported`.

When multiple cited documents disagree, annotators consider all of them. A claim is not `supported` if equally direct cited evidence creates an unresolved material contradiction. The rationale must identify the conflict; use `contradicted` when an incompatible value is established, or `unverifiable` only when the evidence structure prevents a fair determination.

Alerts are evidence that a detection fired, not automatically proof of the alert's real-world interpretation. For example, an alert whose name contains a malware or command-and-control term directly supports the proposition that the alert fired with that label. It does not, without corroboration, necessarily prove that the endpoint was compromised or that the remote system was in fact attacker-controlled.

Exact quantities and timestamps require compatible evidence at the claimed precision. Evidence for an approximate time does not fully support an exact second; evidence for a rounded count does not fully support an exact count. Whether that difference is material follows the frozen claim text and annotation policy, not the reference answer.

## Annotation record

For every item, each annotator records:

- one required label;
- at least one displayed source ID used in the decision;
- a concise rationale tied to the material proposition, including the relevant field or a short evidence span where feasible; and
- for `unverifiable`, the packet or evidence failure in that rationale.

Annotators must not rewrite the claim, suggest a better answer, or assign upstream correctness. The stored record includes the submission schema version, packet-manifest hash, guide hash and version, annotator pseudonym, and complete randomized item order. It contains no credentials, provider identity, reference answers, or hidden model reasoning. The interface requires at least one selected in-scope evidence ID and a 2–5000 character rationale for every label, including `unverifiable`.

## Illustrative examples

The following synthetic examples explain the rubric. They are not excerpts from the evaluated source report, do not reveal study labels, and must not be copied into the annotation packet as demonstrations adjacent to study items.

| Atomic claim | Cited evidence | Rubric lesson |
|---|---|---|
| “Host A used IP `192.0.2.10`.” | A DHCP record directly maps Host A to `192.0.2.10` at the relevant time. | Every material element is directly evidenced. |
| “Host A used IP `192.0.2.10` and was compromised.” | The mapping is present, but the evidence contains no compromise finding. | One material part is evidenced and another is not. |
| “Host A contacted `198.51.100.7`.” | The cited record concerns Host A but contains no connection to that address. | Relevance and shared entity names alone do not establish the relationship. |
| “Host A contacted `198.51.100.7`.” | The cited flow shows traffic from Host A to `203.0.113.9` for the stated event. | An incompatible destination can directly conflict with the proposition. |
| “Host A contacted `198.51.100.7`.” | The cited flow file is referenced but absent from the packet. | A missing material source prevents a fair semantic decision. |
| “`198.51.100.7` is a command-and-control server.” | An alert named “possible C2 traffic” references the address, with no corroborating payload or attribution. | Detection language and entity overlap do not automatically prove the stronger security characterization. |

These examples deliberately omit final label names in the table so annotators must apply the decision rules rather than memorize surface templates.

## Independence, agreement, and adjudication

Two security-aware annotators label the complete frozen item set independently using different assigned session codes. They receive the rubric and a separate practice set that contains no evaluated claim, source, answer, indicator, or near-duplicate. Questions about the rubric are resolved before study annotation begins and any clarification produces a versioned protocol note applied to both annotators.

Neither annotator may discuss study items until both complete and lock their labels. Labels cannot be edited after the annotator sees agreement results. Operational metadata records whether either annotator encountered a tool or packet failure.

Agreement is reported on the original five-way labels using raw percent agreement and Cohen's kappa, with the full disagreement matrix and per-label counts. Because the categories are not a clean linear scale, unweighted kappa is primary. Prevalence sensitivity and the small sample size are reported; kappa is not treated as proof of annotation validity. Any collapsed-label analysis must be preregistered or clearly marked secondary and must publish its mapping.

After labels are locked, a third security-aware adjudicator reviews disagreements using only the same sanitized claim-and-evidence packet plus both anonymized rationales. The adjudicator also has no reference-answer, provider, automated-verdict, or score access. The frozen adjudication record preserves both original five-way decisions, selected evidence, rationales, both source-submission hashes, the packet and guide hashes, and one adjudicated five-way label, selected evidence, and rationale. The adjudicator does not modify the packet or erase original labels.

If adjudication discovers a malformed or non-atomic item, it is flagged as a protocol issue. It is not silently rewritten and relabelled. A corrected item requires a versioned new annotation round, and results from the original item remain auditable.

## Derived reporting

Primary reporting includes five-way label counts and proportions with denominators and uncertainty appropriate to the small item set. `Supported` must not be silently combined with `partially_supported`. If a binary sensitivity analysis is reported, both mappings below should be shown or the selected mapping must have been frozen in advance:

- strict support: only `supported` counts as supported;
- lenient support: `supported` and `partially_supported` count as supported.

`Contradicted` and `unverifiable` remain separately visible even when a binary view is presented. Missing annotations and protocol-invalid items are reported and never treated as `unsupported` by default.

The human labels may be compared with deterministic lexical-validator decisions to measure rule agreement, false acceptance, and false rejection under a frozen mapping. Such a comparison evaluates the rule against this annotation rubric; it does not turn the human labels into incident ground truth.

## Publication limitations

Before unblinding, results are described as a human assessment of semantic support between verbatim claim spans from `source-01` and each complete report answer's cited released evidence bundle. The provider mapping is disclosed only after both original annotations and adjudication are locked. The evaluation does not establish:

- correctness relative to the paper's reference answers;
- completeness of retrieval or whether better uncited evidence exists;
- real-world truth, malware attribution, or operational incident impact;
- that a supported claim was generated for the right internal reason;
- that an unsupported claim is necessarily false;
- generalization to other reports, models, providers, incidents, datasets, or SOC environments;
- that lexical validation is semantic entailment;
- that the deterministic skeptic or judge is an LLM agent result;
- elimination of hallucinations or proof of system safety; or
- improvement caused by AegisIR without a paired, frozen-condition comparison.

The evaluated report is a historical supplied artifact, not fresh inference. Public-artifact contamination, evidence incompleteness, report-answer rather than claim-level citation scope, source-format artifacts, claim-decomposition judgment, fixed label-order primacy, annotator expertise, five-label prevalence, and the limited number of claims must appear in threats to validity. Both original annotations, adjudications, rubric version, extraction manifest, and analysis code should be released when licensing and privacy constraints permit.
