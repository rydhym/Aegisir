import { z } from "zod";

const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);
const taskIdSchema = z.string().regex(/^item-[a-f0-9]{16}$/);
const evidenceIdSchema = z.string().regex(/^evidence-\d{2}$/);

export const annotationLabelSchema = z.enum([
  "supported",
  "partially_supported",
  "unsupported",
  "contradicted",
  "unverifiable"
]);
export type AnnotationLabel = z.infer<typeof annotationLabelSchema>;

const citationSchema = z.object({
  documentId: evidenceIdSchema,
  excerpt: z.string().min(1).max(25000),
  excerptSha256: sha256Schema
}).strict();

const annotationTaskSchema = z.object({
  taskId: taskIdSchema,
  questionText: z.string().min(1).max(1000),
  claimText: z.string().min(1).max(2000),
  citationScope: z.literal("report-answer"),
  citations: z.array(citationSchema).min(1).max(8)
}).strict().superRefine((value, context) => {
  const ids = value.citations.map((citation) => citation.documentId);
  if (new Set(ids).size !== ids.length) context.addIssue({ code: "custom", message: "Evidence IDs must be unique within a task" });
});

export const annotationTaskSetSchema = z.object({
  schemaVersion: z.literal("2.0"),
  studyId: z.literal("aegisir-source01-fake-auth-002"),
  scenario: z.literal("fake_auth"),
  blindedSourceId: z.literal("source-01"),
  rubricVersion: z.literal("1.0"),
  annotationGuideSha256: sha256Schema,
  referenceAnswersIncluded: z.literal(false),
  taskCount: z.number().int().positive().max(1000),
  tasks: z.array(annotationTaskSchema).min(1).max(1000)
}).strict().superRefine((value, context) => {
  if (value.tasks.length !== value.taskCount) context.addIssue({ code: "custom", message: "taskCount does not match tasks" });
  if (new Set(value.tasks.map((task) => task.taskId)).size !== value.tasks.length) context.addIssue({ code: "custom", message: "Task IDs must be unique" });
});
export type AnnotationTaskSet = z.infer<typeof annotationTaskSetSchema>;

const selectedCitationIdsSchema = z.array(evidenceIdSchema).min(1).max(8).superRefine((ids, context) => {
  if (new Set(ids).size !== ids.length) context.addIssue({ code: "custom", message: "Selected evidence IDs must be unique" });
});

const annotationSchema = z.object({
  taskId: taskIdSchema,
  label: annotationLabelSchema,
  rationale: z.string().min(2).max(5000),
  selectedCitationIds: selectedCitationIdsSchema
}).strict();

export const annotationSubmissionSchema = z.object({
  schemaVersion: z.literal("2.0"),
  taskSetSha256: sha256Schema,
  rubricVersion: z.literal("1.0"),
  annotationGuideSha256: sha256Schema,
  annotatorId: z.string().regex(/^[a-zA-Z0-9_-]{2,64}$/),
  rubricAcknowledged: z.literal(true),
  independent: z.literal(true),
  referenceAnswersViewed: z.literal(false),
  itemOrder: z.array(taskIdSchema).min(1).max(1000),
  annotations: z.array(annotationSchema).min(1).max(1000)
}).strict();
export type AnnotationSubmission = z.infer<typeof annotationSubmissionSchema>;

export function validateCompleteSubmission(
  taskSetInput: unknown,
  submissionInput: unknown,
  expectedTaskSetSha256: string
): AnnotationSubmission {
  const taskSet = annotationTaskSetSchema.parse(taskSetInput);
  const submission = annotationSubmissionSchema.parse(submissionInput);
  const expectedHash = sha256Schema.parse(expectedTaskSetSha256);
  if (submission.taskSetSha256 !== expectedHash) throw new Error("Submission task-set hash does not match the frozen packet");
  if (submission.rubricVersion !== taskSet.rubricVersion || submission.annotationGuideSha256 !== taskSet.annotationGuideSha256) {
    throw new Error("Submission rubric metadata does not match the frozen packet");
  }
  const expectedIds = new Set(taskSet.tasks.map((task) => task.taskId));
  const actualIds = submission.annotations.map((annotation) => annotation.taskId);
  if (new Set(actualIds).size !== actualIds.length) throw new Error("Submission contains duplicate task IDs");
  const missing = [...expectedIds].filter((id) => !actualIds.includes(id));
  const extra = actualIds.filter((id) => !expectedIds.has(id));
  if (missing.length > 0 || extra.length > 0) throw new Error(`Submission coverage mismatch: missing=${missing.length}, extra=${extra.length}`);
  if (submission.itemOrder.length !== expectedIds.size || new Set(submission.itemOrder).size !== expectedIds.size || submission.itemOrder.some((id) => !expectedIds.has(id))) {
    throw new Error("Submission item order does not cover the frozen task set exactly once");
  }
  const tasks = new Map(taskSet.tasks.map((task) => [task.taskId, task]));
  for (const annotation of submission.annotations) {
    const allowed = new Set(tasks.get(annotation.taskId)?.citations.map((citation) => citation.documentId) ?? []);
    if (annotation.selectedCitationIds.some((id) => !allowed.has(id))) {
      throw new Error(`Task ${annotation.taskId} cites evidence outside its frozen task`);
    }
  }
  return submission;
}

export function computeAgreement(labelsA: readonly AnnotationLabel[], labelsB: readonly AnnotationLabel[]) {
  if (labelsA.length === 0 || labelsA.length !== labelsB.length) throw new Error("Agreement requires two nonempty equally sized label arrays");
  const labels = annotationLabelSchema.options;
  const agreements = labelsA.filter((label, index) => label === labelsB[index]).length;
  const observedAgreement = agreements / labelsA.length;
  const labelCountsA = Object.fromEntries(labels.map((label) => [label, labelsA.filter((value) => value === label).length]));
  const labelCountsB = Object.fromEntries(labels.map((label) => [label, labelsB.filter((value) => value === label).length]));
  const expectedAgreement = labels.reduce((sum, label) => sum + ((labelCountsA[label] ?? 0) / labelsA.length) * ((labelCountsB[label] ?? 0) / labelsB.length), 0);
  const disagreementMatrix = Object.fromEntries(labels.map((labelA) => [
    labelA,
    Object.fromEntries(labels.map((labelB) => [labelB, labelsA.filter((value, index) => value === labelA && labelsB[index]! === labelB).length]))
  ]));
  const cohenKappa = expectedAgreement === 1 ? (observedAgreement === 1 ? 1 : 0) : (observedAgreement - expectedAgreement) / (1 - expectedAgreement);
  return { total: labelsA.length, agreements, observedAgreement, expectedAgreement, cohenKappa, labelCountsA, labelCountsB, disagreementMatrix };
}

const adjudicationDecisionSchema = z.object({
  label: annotationLabelSchema,
  rationale: z.string().min(2).max(5000),
  selectedCitationIds: selectedCitationIdsSchema
}).strict();

export const adjudicationRecordSchema = z.object({
  schemaVersion: z.literal("1.0"),
  studyId: z.literal("aegisir-source01-fake-auth-002"),
  taskSetSha256: sha256Schema,
  rubricVersion: z.literal("1.0"),
  annotationGuideSha256: sha256Schema,
  sourceSubmissionSha256: z.tuple([sha256Schema, sha256Schema]).refine(([first, second]) => first !== second, "Source submissions must be distinct"),
  annotatorIds: z.tuple([z.string().min(2).max(64), z.string().min(2).max(64)]).refine(([first, second]) => first !== second, "Annotators must be distinct"),
  adjudicatorId: z.string().regex(/^[a-zA-Z0-9_-]{2,64}$/),
  referenceAnswersViewed: z.literal(false),
  items: z.array(z.object({
    taskId: taskIdSchema,
    annotatorA: adjudicationDecisionSchema,
    annotatorB: adjudicationDecisionSchema,
    adjudicated: adjudicationDecisionSchema
  }).strict()).min(1).max(1000)
}).strict().superRefine((value, context) => {
  const ids = value.items.map((item) => item.taskId);
  if (new Set(ids).size !== ids.length) context.addIssue({ code: "custom", message: "Adjudication task IDs must be unique" });
});

export function evaluateAgainstAdjudication(predictions: readonly boolean[], adjudicatedUnsupported: readonly boolean[]) {
  if (predictions.length === 0 || predictions.length !== adjudicatedUnsupported.length) {
    throw new Error("Evaluation requires two nonempty equally sized boolean arrays");
  }
  let tp = 0; let fp = 0; let fn = 0; let tn = 0;
  predictions.forEach((prediction, index) => {
    const truth = adjudicatedUnsupported[index];
    if (prediction && truth) tp += 1;
    else if (prediction) fp += 1;
    else if (truth) fn += 1;
    else tn += 1;
  });
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : 2 * precision * recall / (precision + recall);
  return { tp, fp, fn, tn, precision, recall, f1 };
}
