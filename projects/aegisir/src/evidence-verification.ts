import { z } from "zod";

export const evidenceDocumentSchema = z.object({
  id: z.string().min(1).max(256),
  text: z.string().min(1).max(250_000)
}).strict();

export type EvidenceDocument = z.infer<typeof evidenceDocumentSchema>;

export const verifiableClaimSchema = z.object({
  id: z.string().min(1).max(256),
  text: z.string().min(1).max(10_000),
  citedDocumentIds: z.array(z.string().min(1)).max(20)
}).strict();

export interface VerifiableClaim {
  readonly id: string;
  readonly text: string;
  readonly citedDocumentIds: readonly string[];
}

export interface ClaimVerification {
  readonly claimId: string;
  readonly decision: "accepted" | "rejected";
  readonly supportingDocumentIds: readonly string[];
  readonly invalidCitationIds: readonly string[];
  readonly reasons: readonly ("invalid-citation" | "missing-citation" | "insufficient-direct-support")[];
}

export interface SkepticReview {
  readonly claimId: string;
  readonly challenged: boolean;
  readonly findings: readonly SkepticFinding[];
}

export interface SkepticFinding {
  readonly kind: "counterevidence" | "weak-support";
  readonly documentIds: readonly string[];
}

export interface JudgeVerdict {
  readonly decision: "accept" | "accept-with-limitations" | "abstain";
  readonly acceptedClaimIds: readonly string[];
  readonly rejectedClaimIds: readonly string[];
  readonly reason: "all-claims-supported" | "some-claims-challenged" | "no-valid-evidence";
  readonly recommendedAction: "record-analysis-only" | "escalate-to-human";
}

const ignoredTerms = new Set(["a", "an", "the", "and", "or", "from", "by", "in", "on", "to", "was", "were", "is", "are", "that", "this", "it", "of", "for", "with", "without", "during", "has", "have", "had", "logged", "login", "recorded", "cloudtrail"]);
const overstatementTerms = new Set(["definitely", "certainly", "proven", "compromised", "unauthorized", "malicious"]);

export function verifyClaim(inputClaim: unknown, inputEvidence: readonly unknown[]): ClaimVerification {
  const claim = verifiableClaimSchema.parse(inputClaim);
  const evidence = inputEvidence.map((document) => evidenceDocumentSchema.parse(document));
  const byId = new Map(evidence.map((document) => [document.id, document]));
  if (claim.citedDocumentIds.length === 0) {
    return rejected(claim.id, [], [], ["missing-citation"]);
  }
  const invalidCitationIds = claim.citedDocumentIds.filter((id) => !byId.has(id));
  if (invalidCitationIds.length > 0) {
    return rejected(claim.id, [], invalidCitationIds, ["invalid-citation"]);
  }
  const cited = claim.citedDocumentIds.flatMap((id) => byId.get(id) ?? []);
  const claimTerms = meaningfulTerms(claim.text);
  const sourceTerms = new Set(cited.flatMap((document) => tokens(document.text)));
  const supportedTerms = claimTerms.filter((term) => sourceTerms.has(term));
  const required = Math.min(3, claimTerms.length);
  if (supportedTerms.length < required) {
    return rejected(claim.id, [], [], ["insufficient-direct-support"]);
  }
  return { claimId: claim.id, decision: "accepted", supportingDocumentIds: claim.citedDocumentIds, invalidCitationIds: [], reasons: [] };
}

export function reviewClaimAsSkeptic(inputClaim: unknown, inputEvidence: readonly unknown[]): SkepticReview {
  const claim = verifiableClaimSchema.parse(inputClaim);
  const evidence = inputEvidence.map((document) => evidenceDocumentSchema.parse(document));
  const lowerClaim = claim.text.toLowerCase();
  const findings: SkepticFinding[] = [];
  const hasUnauthorizedAllegation = lowerClaim.includes("unauthorized");
  if (hasUnauthorizedAllegation) {
    const counterevidence = evidence.filter((document) => /authorized|approved|change ticket/i.test(document.text) && /access key/i.test(document.text));
    if (counterevidence.length > 0) findings.push({ kind: "counterevidence", documentIds: counterevidence.map((document) => document.id) });
  }
  const cited = evidence.filter((document) => claim.citedDocumentIds.includes(document.id));
  const citedTerms = new Set(cited.flatMap((document) => tokens(document.text)));
  const directC2Assertion = /\bc2 server\b/i.test(claim.text);
  const citedText = cited.map((document) => document.text).join(" ");
  const unsupportedInference = directC2Assertion && !/\bc2 server\b/i.test(citedText);
  if (unsupportedInference || meaningfulTerms(claim.text).some((term) => overstatementTerms.has(term) && !citedTerms.has(term))) {
    findings.push({ kind: "weak-support", documentIds: claim.citedDocumentIds });
  }
  return { claimId: claim.id, challenged: findings.length > 0, findings };
}

export function judgeEvidence(input: {
  readonly claims: readonly VerifiableClaim[];
  readonly verifications: readonly ClaimVerification[];
  readonly skepticReviews: readonly SkepticReview[];
}): JudgeVerdict {
  const acceptedClaimIds = input.verifications.filter((result) => result.decision === "accepted").map((result) => result.claimId);
  const rejectedClaimIds = input.claims.filter((claim) => !acceptedClaimIds.includes(claim.id)).map((claim) => claim.id);
  if (acceptedClaimIds.length === 0) {
    return { decision: "abstain", acceptedClaimIds: [], rejectedClaimIds, reason: "no-valid-evidence", recommendedAction: "escalate-to-human" };
  }
  const challenged = input.skepticReviews.some((review) => review.challenged);
  return {
    decision: challenged ? "accept-with-limitations" : "accept",
    acceptedClaimIds,
    rejectedClaimIds,
    reason: challenged ? "some-claims-challenged" : "all-claims-supported",
    recommendedAction: "record-analysis-only"
  };
}

function rejected(
  claimId: string,
  supportingDocumentIds: readonly string[],
  invalidCitationIds: readonly string[],
  reasons: ClaimVerification["reasons"]
): ClaimVerification {
  return { claimId, decision: "rejected", supportingDocumentIds, invalidCitationIds, reasons };
}

function tokens(value: string): string[] {
  return value.toLowerCase().match(/[a-z0-9.]+/g) ?? [];
}

function meaningfulTerms(value: string): string[] {
  return [...new Set(tokens(value).filter((term) => !ignoredTerms.has(term) && term.length > 1))];
}
