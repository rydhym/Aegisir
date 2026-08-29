import { readFile } from "node:fs/promises";

const taskSetPath = "d:/Desktop/ruflo/projects/aegisir/research/annotations/blinded/source01-fake-auth-002/annotation-tasks.json";
const taskSet = JSON.parse(await readFile(taskSetPath, "utf8"));

for (const task of taskSet.tasks) {
  console.log(`=========================================`);
  console.log(`Task: ${task.taskId}`);
  console.log(`Question: ${task.questionText}`);
  console.log(`Claim: ${task.claimText}`);
  for (const citation of task.citations) {
    console.log(`--- Citation: ${citation.documentId} ---`);
    console.log(citation.excerpt.slice(0, 500) + (citation.excerpt.length > 500 ? "\n...[TRUNCATED]" : ""));
  }
}
