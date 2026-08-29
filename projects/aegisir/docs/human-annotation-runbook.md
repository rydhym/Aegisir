# Human annotation runbook

## Gate

Use only study `aegisir-source01-fake-auth-002`. The earlier `claude-fake-auth-001` packet is retired and must never be labeled or included in results.

This stage requires no model or API key. It requires two independent security-aware annotators and, after their labels are locked, a third security-aware adjudicator for disagreements.

## Operator setup

1. Run `npm run prepare:annotations`.
2. Run `npm test`, `npm run typecheck`, and `npm audit --audit-level=low`.
3. Record the exact value in `research/annotations/blinded/source01-fake-auth-002/task-set.sha256`.
4. Assign two distinct pseudonymous session codes containing only letters, numbers, `_`, or `-`. Do not use names, email addresses, or employee IDs.
5. Run `npm run annotation:serve` and use only `http://127.0.0.1:4178`.

The server verifies the packet schema and SHA-256 sidecar before listening. It exposes only the static annotation interface, guide, and blinded task set. It performs no outbound requests and accepts no annotation writes.

## Annotator procedure

Each annotator receives only:

- the local browser URL;
- their own assigned session code; and
- the annotation guide linked from the interface.

Annotators must not inspect the repository, upstream report, operator provenance, paper scores, reference answers, automated validator output, or another annotator's session. Use a different clean browser profile or device for each annotator in addition to distinct session codes.

For every randomized item:

1. Read the question context and verbatim candidate claim.
2. Review the complete displayed report-answer evidence bundle.
3. Select every displayed evidence source actually used.
4. Choose one five-way label.
5. Record a concise evidence-linked rationale.
6. Use **Save & next**.

After all items, confirm both declarations and download the JSON. Preserve the original download unchanged. Do not clear the local session until the operator has verified that the file exists and is readable.

## Lock and agreement

Place the two unchanged downloads in an ignored `submissions` directory or another private local directory. Then run:

```bash
npm run evaluate:annotations -- <annotator-a.json> <annotator-b.json>
```

The evaluator rejects wrong packet hashes, incomplete coverage, duplicate or out-of-scope evidence IDs, reused annotator IDs, and identical submission files. It reports raw agreement, Cohen's kappa, per-label counts, and the complete five-way matrix.

Do not show either annotator agreement results or the other submission before both files are locked.

## Adjudication

Only disagreements proceed to a third annotator. The frozen adjudication schema preserves both original decisions, rationales, selected evidence, source-submission hashes, packet and guide hashes, and the adjudicated five-way decision. Reference answers, provider identity, automated verdicts, and paper scores remain hidden until adjudication is locked.

The next implementation milestone begins after the two independent JSON files are available: generate the blinded disagreement packet, collect adjudication, and compute human-vs-rule metrics under the preregistered strict and lenient mappings.

## Privacy and limitations

Browser storage is plaintext and scoped to `127.0.0.1:4178`. Do not enter real identities, credentials, production incident data, or private notes. A different process later serving JavaScript at that exact origin could read uncleared local progress. This tool is a single-user local research interface, not an authenticated multi-user annotation service.
