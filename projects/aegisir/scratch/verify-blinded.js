import { readFile } from "node:fs/promises";
import { verifyClaim, reviewClaimAsSkeptic } from "../src/evidence-verification.js";

const taskSetPath = "d:/Desktop/ruflo/projects/aegisir/research/annotations/blinded/source01-fake-auth-002/annotation-tasks.json";
const taskSet = JSON.parse(await readFile(taskSetPath, "utf8"));

for (const [index, task] of taskSet.tasks.entries()) {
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
  const skeptic = reviewClaimAsSkeptic(claim, evidence);
  console.log(`Task ${index + 1} (${task.taskId}):`);
  console.log(`  Claim: "${task.claimText}"`);
  console.log(`  Verification: ${verification.decision}`);
  console.log(`  Skeptic: ${skeptic.challenged ? "Challenged" : "Not Challenged"}`);
  if (skeptic.challenged) {
    console.log(`    Findings: ${JSON.stringify(skeptic.findings)}`);
  }
}
