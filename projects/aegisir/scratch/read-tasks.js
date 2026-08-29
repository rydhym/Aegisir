import { readFile } from "node:fs/promises";
import { join } from "node:path";

const taskSetPath = "d:/Desktop/ruflo/projects/aegisir/research/annotations/blinded/source01-fake-auth-002/annotation-tasks.json";
const taskSet = JSON.parse(await readFile(taskSetPath, "utf8"));

for (const [index, task] of taskSet.tasks.entries()) {
  console.log(`Task ${index + 1}: ${task.taskId}`);
  console.log(`Question: ${task.questionText}`);
  console.log(`Claim: ${task.claimText}`);
  console.log(`Evidence sources: ${task.citations.map(c => c.documentId).join(", ")}`);
  console.log("-----------------------------------------");
}
