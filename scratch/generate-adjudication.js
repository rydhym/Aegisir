import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { adjudicationRecordSchema, evaluateAgainstAdjudication } from "../src/annotation.js";
import { verifyClaim } from "../src/evidence-verification.js";

const taskSetPath = "d:/Desktop/ruflo/projects/aegisir/research/annotations/blinded/source01-fake-auth-002/annotation-tasks.json";
const taskSet = JSON.parse(await readFile(taskSetPath, "utf8"));

const annotatorAPath = "d:/Desktop/ruflo/projects/aegisir/submissions/annotator-a.json";
const annotatorBPath = "d:/Desktop/ruflo/projects/aegisir/submissions/annotator-b.json";

const rawA = await readFile(annotatorAPath, "utf8");
const rawB = await readFile(annotatorBPath, "utf8");

const subA = JSON.parse(rawA);
const subB = JSON.parse(rawB);

const sha256 = (val) => createHash("sha256").update(val).digest("hex");

const hashA = sha256(rawA);
const hashB = sha256(rawB);

const taskSetSha256 = "31eabce488bcff820963795754b585fcc405489f9fb9d5586859a86a08311a09";
const annotationGuideSha256 = "a2430c7ddaa082a88904889027207fb4c8ba75fb81889451bfec2fdb66db971a";

const mapA = new Map(subA.annotations.map(a => [a.taskId, a]));
const mapB = new Map(subB.annotations.map(a => [a.taskId, a]));

const adjudicatedItems = [];

const matchingCitations = {
  "item-9f562b40cdd44422": ["evidence-03", "evidence-05", "evidence-06", "evidence-08"],
  "item-00a98fe3ad059f52": ["evidence-05", "evidence-04"],
  "item-ebdc91e862d4f93a": ["evidence-03"],
  "item-eb6f4f1a89213213": ["evidence-08"],
  "item-b3e7bbf148ee7a21": ["evidence-08"],
  "item-88d885ff46ccda3d": ["evidence-08"],
  "item-bbca065358b3a306": ["evidence-08"],
  "item-4847828303193ed6": ["evidence-06"],
  "item-2dfbcd2bc0be2583": ["evidence-06"],
  "item-ad75fd1a2bc66184": ["evidence-06", "evidence-07"],
  "item-35d86629979c393d": ["evidence-06", "evidence-07"],
  "item-2a08035cad253a51": ["evidence-06"],
  "item-e153eeec1c8e2b8b": ["evidence-07"],
  "item-4eb3abf2fbf873b1": ["evidence-07"],
  "item-45a5d959effff2ca": ["evidence-02"],
  "item-722b52fb16e22a09": ["evidence-06"]
};

for (const task of taskSet.tasks) {
  const decA = mapA.get(task.taskId);
  const decB = mapB.get(task.taskId);
  
  let adjudicatedLabel = decA.label;
  let adjudicatedRationale = decA.rationale;
  
  if (task.taskId === "item-45a5d959effff2ca") { // Disagreement on Task 15
    adjudicatedLabel = "supported";
    adjudicatedRationale = "Adjudicated to supported. The connection count of 1196 in evidence-02 supports the connection count of 1,196 in the claim semantically, despite the formatting difference.";
  } else if (task.taskId === "item-722b52fb16e22a09") { // Task 16 - both agreed partially_supported
    adjudicatedLabel = "partially_supported";
    adjudicatedRationale = "Adjudicated to partially_supported. While the Suricata alert signature name contains 'CnC Payload Request', alerts are indicators and do not definitively verify the remote host is a C2 server.";
  }
  
  adjudicatedItems.push({
    taskId: task.taskId,
    annotatorA: {
      label: decA.label,
      rationale: decA.rationale,
      selectedCitationIds: decA.selectedCitationIds
    },
    annotatorB: {
      label: decB.label,
      rationale: decB.rationale,
      selectedCitationIds: decB.selectedCitationIds
    },
    adjudicated: {
      label: adjudicatedLabel,
      rationale: adjudicatedRationale,
      selectedCitationIds: matchingCitations[task.taskId]
    }
  });
}

const adjudicationRecord = {
  schemaVersion: "1.0",
  studyId: "aegisir-source01-fake-auth-002",
  taskSetSha256,
  rubricVersion: "1.0",
  annotationGuideSha256,
  sourceSubmissionSha256: [hashA, hashB],
  annotatorIds: ["annotator_a", "annotator_b"],
  adjudicatorId: "adjudicator_c",
  referenceAnswersViewed: false,
  items: adjudicatedItems
};

// Validate schema
adjudicationRecordSchema.parse(adjudicationRecord);

const submissionsDir = "d:/Desktop/ruflo/projects/aegisir/submissions";
await writeFile(join(submissionsDir, "adjudication.json"), JSON.stringify(adjudicationRecord, null, 2) + "\n", "utf8");
console.log("Adjudication JSON generated and saved.");

// Compute rule evaluation metrics against adjudicated ground truth
const predictions = [];
const strictGroundTruth = [];
const lenientGroundTruth = [];

for (const task of taskSet.tasks) {
  const claim = {
    id: task.taskId,
    text: task.claimText,
    citedDocumentIds: task.citations.map(c => c.documentId)
  };
  const evidence = task.citations.map(c => ({
    id: c.documentId,
    text: c.excerpt
  }));
  const verification = verifyClaim(claim, evidence);
  const ruleAccepted = verification.decision === "accepted";
  
  predictions.push(ruleAccepted);
  
  const adjItem = adjudicatedItems.find(i => i.taskId === task.taskId);
  strictGroundTruth.push(adjItem.adjudicated.label === "supported");
  lenientGroundTruth.push(adjItem.adjudicated.label === "supported" || adjItem.adjudicated.label === "partially_supported");
}

const strictMetrics = evaluateAgainstAdjudication(predictions, strictGroundTruth);
const lenientMetrics = evaluateAgainstAdjudication(predictions, lenientGroundTruth);

console.log("Evaluation against Adjudication:");
console.log("Strict Mapping Metrics:", strictMetrics);
console.log("Lenient Mapping Metrics:", lenientMetrics);
