import { describe, expect, it } from "vitest";
import {
  adjudicationRecordSchema,
  annotationSubmissionSchema,
  annotationTaskSetSchema,
  computeAgreement,
  evaluateAgainstAdjudication,
  validateCompleteSubmission
} from "../src/annotation.js";

const sha256 = "a".repeat(64);
const guideSha256 = "b".repeat(64);
const taskSetSha256 = "c".repeat(64);

function createTaskSet() {
  return {
    schemaVersion: "2.0",
    studyId: "aegisir-source01-fake-auth-002",
    scenario: "fake_auth",
    blindedSourceId: "source-01",
    rubricVersion: "1.0",
    annotationGuideSha256: guideSha256,
    referenceAnswersIncluded: false,
    taskCount: 2,
    tasks: [
      {
        taskId: "item-0000000000000001",
        questionText: "Which internal host was infected?",
        claimText: "10.1.17.215 was the infected internal host.",
        citationScope: "report-answer",
        citations: [
          {
            documentId: "evidence-01",
            excerpt: "10.1.17.215 generated six high-severity alerts.",
            excerptSha256: sha256
          }
        ]
      },
      {
        taskId: "item-0000000000000002",
        questionText: "What hostname was associated with the host?",
        claimText: "The hostname was desktop-l8c5gsj.",
        citationScope: "report-answer",
        citations: [
          {
            documentId: "evidence-02",
            excerpt: "The Kerberos hostname was desktop-l8c5gsj.",
            excerptSha256: "b".repeat(64)
          }
        ]
      }
    ]
  } as const;
}

function createSubmission() {
  return {
    schemaVersion: "2.0",
    taskSetSha256,
    rubricVersion: "1.0",
    annotationGuideSha256: guideSha256,
    annotatorId: "annotator-01",
    rubricAcknowledged: true,
    independent: true,
    referenceAnswersViewed: false,
    itemOrder: ["item-0000000000000002", "item-0000000000000001"],
    annotations: [
      {
        taskId: "item-0000000000000001",
        label: "supported",
        rationale: "The cited event directly names the host.",
        selectedCitationIds: ["evidence-01"]
      },
      {
        taskId: "item-0000000000000002",
        label: "partially_supported",
        rationale: "The hostname is present, but attribution context is limited.",
        selectedCitationIds: ["evidence-02"]
      }
    ]
  } as const;
}

describe("blinded annotation contracts and evaluation", () => {
  it("uses strict task-set and submission schemas", () => {
    const taskSet = createTaskSet();
    const submission = createSubmission();

    expect(annotationTaskSetSchema.safeParse(taskSet).success).toBe(true);
    expect(annotationSubmissionSchema.safeParse(submission).success).toBe(true);
    expect(
      annotationTaskSetSchema.safeParse({ ...taskSet, referenceAnswer: "10.1.17.215" }).success
    ).toBe(false);
    expect(
      annotationSubmissionSchema.safeParse({ ...submission, provider: "Claude Sonnet 4" }).success
    ).toBe(false);
  });

  it("rejects an otherwise valid submission when any assigned task is missing", () => {
    const taskSet = annotationTaskSetSchema.parse(createTaskSet());
    const submission = annotationSubmissionSchema.parse({
      ...createSubmission(),
      annotations: [createSubmission().annotations[0]]
    });

    expect(() => validateCompleteSubmission(taskSet, submission, taskSetSha256)).toThrow();
  });

  it("reports perfect Cohen agreement when both annotators assign identical labels", () => {
    const labels = [
      "supported",
      "partially_supported",
      "unsupported",
      "contradicted",
      "unverifiable"
    ] as const;

    const agreement = computeAgreement(labels, labels);

    expect(agreement).toMatchObject({
      total: 5,
      agreements: 5,
      observedAgreement: 1,
      cohenKappa: 1,
      labelCountsA: {
        supported: 1,
        partially_supported: 1,
        unsupported: 1,
        contradicted: 1,
        unverifiable: 1
      },
      labelCountsB: {
        supported: 1,
        partially_supported: 1,
        unsupported: 1,
        contradicted: 1,
        unverifiable: 1
      },
      disagreementMatrix: {
        supported: { supported: 1, partially_supported: 0, unsupported: 0, contradicted: 0, unverifiable: 0 },
        partially_supported: { supported: 0, partially_supported: 1, unsupported: 0, contradicted: 0, unverifiable: 0 },
        unsupported: { supported: 0, partially_supported: 0, unsupported: 1, contradicted: 0, unverifiable: 0 },
        contradicted: { supported: 0, partially_supported: 0, unsupported: 0, contradicted: 1, unverifiable: 0 },
        unverifiable: { supported: 0, partially_supported: 0, unsupported: 0, contradicted: 0, unverifiable: 1 }
      }
    });
    expect(agreement.expectedAgreement).toBeCloseTo(0.2);
  });

  it("reports negative kappa for systematic disagreement beyond chance", () => {
    const annotatorA = ["supported", "supported", "unsupported", "unsupported"] as const;
    const annotatorB = ["unsupported", "unsupported", "supported", "supported"] as const;

    expect(computeAgreement(annotatorA, annotatorB)).toEqual({
      total: 4,
      agreements: 0,
      observedAgreement: 0,
      expectedAgreement: 0.5,
      cohenKappa: -1,
      labelCountsA: { supported: 2, partially_supported: 0, unsupported: 2, contradicted: 0, unverifiable: 0 },
      labelCountsB: { supported: 2, partially_supported: 0, unsupported: 2, contradicted: 0, unverifiable: 0 },
      disagreementMatrix: {
        supported: { supported: 0, partially_supported: 0, unsupported: 2, contradicted: 0, unverifiable: 0 },
        partially_supported: { supported: 0, partially_supported: 0, unsupported: 0, contradicted: 0, unverifiable: 0 },
        unsupported: { supported: 2, partially_supported: 0, unsupported: 0, contradicted: 0, unverifiable: 0 },
        contradicted: { supported: 0, partially_supported: 0, unsupported: 0, contradicted: 0, unverifiable: 0 },
        unverifiable: { supported: 0, partially_supported: 0, unsupported: 0, contradicted: 0, unverifiable: 0 }
      }
    });
  });

  it("validates a blinded adjudication record with distinct annotators and submissions", () => {
    const selectedCitationIds = ["evidence-01"] as const;
    const decision = {
      label: "supported",
      rationale: "The selected evidence directly supports the complete proposition.",
      selectedCitationIds
    } as const;
    const record = {
      schemaVersion: "1.0",
      studyId: "aegisir-source01-fake-auth-002",
      taskSetSha256,
      rubricVersion: "1.0",
      annotationGuideSha256: guideSha256,
      sourceSubmissionSha256: ["d".repeat(64), "e".repeat(64)],
      annotatorIds: ["annotator-01", "annotator-02"],
      adjudicatorId: "adjudicator-01",
      referenceAnswersViewed: false,
      items: [{
        taskId: "item-0123456789abcdef",
        annotatorA: decision,
        annotatorB: { ...decision, label: "partially_supported" },
        adjudicated: decision
      }]
    } as const;

    expect(adjudicationRecordSchema.safeParse(record).success).toBe(true);
    expect(adjudicationRecordSchema.safeParse({
      ...record,
      sourceSubmissionSha256: ["d".repeat(64), "d".repeat(64)]
    }).success).toBe(false);
  });

  it("computes precision, recall, and F1 against adjudicated unsupported labels", () => {
    const predictions = [true, true, true, true, false, false] as const;
    const adjudicatedUnsupported = [true, false, true, false, true, false] as const;

    const metrics = evaluateAgainstAdjudication(predictions, adjudicatedUnsupported);

    expect(metrics).toMatchObject({
      tp: 2,
      fp: 2,
      fn: 1,
      tn: 1,
      precision: 0.5
    });
    expect(metrics.recall).toBeCloseTo(2 / 3);
    expect(metrics.f1).toBeCloseTo(4 / 7);
  });
});
