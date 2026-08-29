import { describe, expect, it } from "vitest";
import {
  judgeEvidence,
  reviewClaimAsSkeptic,
  verifyClaim,
  type EvidenceDocument,
  type VerifiableClaim
} from "../src/evidence-verification.js";

const evidence: readonly EvidenceDocument[] = [
  {
    id: "evt-login",
    text: "CloudTrail recorded ConsoleLogin by alice from 203.0.113.10 without MFA."
  },
  {
    id: "evt-key",
    text: "CloudTrail recorded CreateAccessKey by alice from 203.0.113.10."
  },
  {
    id: "evt-benign-change",
    text: "Change ticket CHG-42 authorized alice to create the access key during the maintenance window."
  }
];

function claim(
  id: string,
  text: string,
  citedDocumentIds: readonly string[]
): VerifiableClaim {
  return { id, text, citedDocumentIds };
}

describe("B3-B6 evidence verification", () => {
  it("accepts a claim only when its cited document directly supports it", () => {
    const result = verifyClaim(
      claim("claim-login", "Alice logged in from 203.0.113.10 without MFA.", ["evt-login"]),
      evidence
    );

    expect(result).toMatchObject({
      claimId: "claim-login",
      decision: "accepted",
      supportingDocumentIds: ["evt-login"],
      invalidCitationIds: []
    });
    expect(result.reasons).toEqual([]);
  });

  it("rejects fabricated and uncited claims rather than treating fluent text as evidence", () => {
    const fabricated = verifyClaim(
      claim("claim-delete", "Alice deleted the production database.", ["evt-missing"]),
      evidence
    );
    const uncited = verifyClaim(
      claim("claim-admin", "Alice attached the AdministratorAccess policy.", []),
      evidence
    );

    expect(fabricated).toMatchObject({
      decision: "rejected",
      supportingDocumentIds: [],
      invalidCitationIds: ["evt-missing"]
    });
    expect(fabricated.reasons).toContain("invalid-citation");
    expect(uncited).toMatchObject({
      decision: "rejected",
      supportingDocumentIds: [],
      invalidCitationIds: []
    });
    expect(uncited.reasons).toContain("missing-citation");
  });

  it("has the skeptic expose counterevidence and claims stronger than their citations", () => {
    const contradicted = claim(
      "claim-unauthorized",
      "Alice created an unauthorized access key.",
      ["evt-key"]
    );
    const weak = claim(
      "claim-compromise",
      "Alice's credentials were definitely compromised.",
      ["evt-login", "evt-key"]
    );

    const contradictedReview = reviewClaimAsSkeptic(contradicted, evidence);
    const weakReview = reviewClaimAsSkeptic(weak, evidence);

    expect(contradictedReview.challenged).toBe(true);
    expect(contradictedReview.findings).toContainEqual({
      kind: "counterevidence",
      documentIds: ["evt-benign-change"]
    });
    expect(weakReview.challenged).toBe(true);
    expect(weakReview.findings).toContainEqual({
      kind: "weak-support",
      documentIds: ["evt-login", "evt-key"]
    });
  });

  it("treats a C2-server label as an inference unless it appears directly in the cited evidence", () => {
    const review = reviewClaimAsSkeptic(
      claim("claim-c2", "203.0.113.10 is a C2 server.", ["evt-login"]),
      evidence
    );

    expect(review).toMatchObject({ challenged: true });
    expect(review.findings).toContainEqual({ kind: "weak-support", documentIds: ["evt-login"] });
  });

  it("makes the judge abstain when no claim has valid supporting evidence", () => {
    const claims = [
      claim("claim-delete", "Alice deleted the production database.", ["evt-missing"]),
      claim("claim-admin", "Alice attached the AdministratorAccess policy.", [])
    ] as const;
    const verifications = claims.map((candidate) => verifyClaim(candidate, evidence));
    const skepticReviews = claims.map((candidate) => reviewClaimAsSkeptic(candidate, evidence));

    const verdict = judgeEvidence({ claims, verifications, skepticReviews });

    expect(verdict).toMatchObject({
      decision: "abstain",
      acceptedClaimIds: [],
      rejectedClaimIds: ["claim-delete", "claim-admin"]
    });
    expect(verdict.reason).toBe("no-valid-evidence");
    expect(verdict.recommendedAction).toBe("escalate-to-human");
  });
});
