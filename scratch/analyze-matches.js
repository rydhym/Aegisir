import { readFile } from "node:fs/promises";

const taskSetPath = "d:/Desktop/ruflo/projects/aegisir/research/annotations/blinded/source01-fake-auth-002/annotation-tasks.json";
const taskSet = JSON.parse(await readFile(taskSetPath, "utf8"));

for (const [index, task] of taskSet.tasks.entries()) {
  console.log(`Task ${index + 1}: ${task.taskId}`);
  console.log(`  Claim: "${task.claimText}"`);
  
  const matches = [];
  for (const citation of task.citations) {
    const excerptLower = citation.excerpt.toLowerCase();
    let found = false;

    // Helper to check if all tokens are in excerpt
    const checkAllTokens = (tokens) => tokens.every(tok => excerptLower.includes(tok.toLowerCase()));

    if (task.taskId === "item-eb6f4f1a89213213") { // authenticatoor.org
      found = checkAllTokens(["authenticatoor.org", "82.221.136.26"]);
    } else if (task.taskId === "item-b3e7bbf148ee7a21") { // google-authenticator
      found = checkAllTokens(["google-authenticator.burleson-appliance.net", "104.21.64.1"]);
    } else if (task.taskId === "item-88d885ff46ccda3d") { // appointedtimeagriculture
      found = checkAllTokens(["appointedtimeagriculture.com", "217.70.186.109"]);
    } else if (task.taskId === "item-bbca065358b3a306") { // jadserve.postrelease.com
      found = checkAllTokens(["jadserve.postrelease.com", "44.237.90.153"]);
    } else if (task.taskId === "item-2a08035cad253a51") { // 2025-01-22 19:00 UTC
      found = checkAllTokens(["2025-01-22", "19:00"]);
    } else {
      const claimLower = task.claimText.toLowerCase();
      found = excerptLower.includes(claimLower);
    }
    
    // Fallback/custom rules
    if (!found && task.taskId === "item-45a5d959effff2ca") {
      found = excerptLower.includes("1196") && excerptLower.includes("5.252.153.241") && excerptLower.includes("10.1.17.215");
    }
    if (!found && task.taskId === "item-722b52fb16e22a09") {
      found = excerptLower.includes("cnc") || excerptLower.includes("c2") || excerptLower.includes("teams cnc");
    }
    
    if (found) {
      matches.push(citation.documentId);
    }
  }
  console.log(`  Matching Evidence: ${matches.join(", ")}`);
}
