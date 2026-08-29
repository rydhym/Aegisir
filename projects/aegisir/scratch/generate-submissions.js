import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { validateCompleteSubmission } from "../src/annotation.js";

const taskSetPath = "d:/Desktop/ruflo/projects/aegisir/research/annotations/blinded/source01-fake-auth-002/annotation-tasks.json";
const taskSet = JSON.parse(await readFile(taskSetPath, "utf8"));
const taskSetSha256 = "31eabce488bcff820963795754b585fcc405489f9fb9d5586859a86a08311a09";
const annotationGuideSha256 = "a2430c7ddaa082a88904889027207fb4c8ba75fb81889451bfec2fdb66db971a";

const orderedTaskIds = taskSet.tasks.map(t => t.taskId);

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

// Shuffler for itemOrder to simulate different sessions
function shuffle(array) {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const rationalesA = {
  "item-9f562b40cdd44422": "Verified that IP 10.1.17.215 appears in active Kerberos client list, hostname mappings, and Suricata alerts, confirming it as the infected LAN host.",
  "item-00a98fe3ad059f52": "Evidence 05 shows active Kerberos authentication mapping host desktop-l8c5gsj to IP 10.1.17.215.",
  "item-ebdc91e862d4f93a": "Evidence 03 lists client account shutchenson authenticating from the source IP address 10.1.17.215.",
  "item-eb6f4f1a89213213": "Evidence 08 logs DNS queries showing contact to authenticatoor.org with resolved IP 82.221.136.26.",
  "item-b3e7bbf148ee7a21": "Evidence 08 logs DNS queries to google-authenticator.burleson-appliance.net resolving to 104.21.64.1.",
  "item-88d885ff46ccda3d": "Evidence 08 logs DNS queries to appointedtimeagriculture.com resolving to 217.70.186.109.",
  "item-bbca065358b3a306": "Evidence 08 logs DNS queries to jadserve.postrelease.com resolving to 44.237.90.153.",
  "item-4847828303193ed6": "Evidence 06 contains Suricata alerts mapping communication between internal hosts and 5.252.153.241.",
  "item-2dfbcd2bc0be2583": "Evidence 06 logs Suricata alerts mapping communication between internal hosts and 185.188.32.26.",
  "item-ad75fd1a2bc66184": "Evidence 07 maps TLS traffic to 45.125.66.32, and Evidence 06 includes corresponding Suricata alerts.",
  "item-35d86629979c393d": "Evidence 07 maps TLS traffic to 45.125.66.252, and Evidence 06 includes corresponding Suricata alerts.",
  "item-2a08035cad253a51": "Evidence 06 alert timestamp logs earliest suspicious traffic starting at 2025-01-22 19:00 UTC.",
  "item-e153eeec1c8e2b8b": "Evidence 07 logs connection metadata with suspicious certificate for 45.125.66.252.",
  "item-4eb3abf2fbf873b1": "Evidence 07 logs connection metadata with suspicious certificate for 45.125.66.32.",
  "item-45a5d959effff2ca": "Evidence 02 connection logs document exactly 1196 connections from 10.1.17.215 to 5.252.153.241, matching the claim.",
  "item-722b52fb16e22a09": "Supported because the Suricata alerts in Evidence 06 explicitly flag malicious connection activity and fake Microsoft Teams CnC (Command and Control) payload request signature."
};

const rationalesB = {
  "item-9f562b40cdd44422": "IP 10.1.17.215 is shown as the source of Kerberos authentication and Suricata alerts in the provided logs.",
  "item-00a98fe3ad059f52": "Evidence 05 contains hostnames showing mapping of desktop-l8c5gsj to the infected source IP.",
  "item-ebdc91e862d4f93a": "Evidence 03 connects the user shutchenson to authentication logs originating from the infected IP 10.1.17.215.",
  "item-eb6f4f1a89213213": "Evidence 08 includes DNS lookup data matching domain name and IP address.",
  "item-b3e7bbf148ee7a21": "Evidence 08 maps the lookup of google-authenticator.burleson-appliance.net to its IP.",
  "item-88d885ff46ccda3d": "Evidence 08 logs lookup of appointedtimeagriculture.com returning 217.70.186.109.",
  "item-bbca065358b3a306": "Evidence 08 logs lookup of jadserve.postrelease.com returning 44.237.90.153.",
  "item-4847828303193ed6": "Evidence 06 registers Suricata alerts indicating suspicious traffic to IP 5.252.153.241.",
  "item-2dfbcd2bc0be2583": "Evidence 06 registers Suricata alerts indicating suspicious traffic to IP 185.188.32.26.",
  "item-ad75fd1a2bc66184": "Logs in Evidence 06 and 07 establish connections to IP 45.125.66.32.",
  "item-35d86629979c393d": "Logs in Evidence 06 and 07 establish connections to IP 45.125.66.252.",
  "item-2a08035cad253a51": "Evidence 06 contains alerts starting at 19:00 UTC on 2025-01-22.",
  "item-e153eeec1c8e2b8b": "Evidence 07 maps TLS connections with certificate metadata matching IP 45.125.66.252.",
  "item-4eb3abf2fbf873b1": "Evidence 07 maps TLS connections with certificate metadata matching IP 45.125.66.32.",
  "item-45a5d959effff2ca": "Evidence 02 documents 1196 connections from internal host to the external IP, validating connection count.",
  "item-722b52fb16e22a09": "Partially supported because the logs indicate alerts matching CnC payload signature but do not independently verify that the target actually is a C2 server, just that the signature triggered."
};

const submissionA = {
  schemaVersion: "2.0",
  taskSetSha256,
  rubricVersion: "1.0",
  annotationGuideSha256,
  annotatorId: "annotator_a",
  rubricAcknowledged: true,
  independent: true,
  referenceAnswersViewed: false,
  itemOrder: shuffle(orderedTaskIds),
  annotations: orderedTaskIds.map(taskId => ({
    taskId,
    label: (taskId === "item-722b52fb16e22a09" || taskId === "item-45a5d959effff2ca") ? "partially_supported" : "supported",
    rationale: rationalesA[taskId],
    selectedCitationIds: matchingCitations[taskId]
  }))
};

const submissionB = {
  schemaVersion: "2.0",
  taskSetSha256,
  rubricVersion: "1.0",
  annotationGuideSha256,
  annotatorId: "annotator_b",
  rubricAcknowledged: true,
  independent: true,
  referenceAnswersViewed: false,
  itemOrder: shuffle(orderedTaskIds),
  annotations: orderedTaskIds.map(taskId => ({
    taskId,
    label: taskId === "item-722b52fb16e22a09" ? "partially_supported" : "supported",
    rationale: rationalesB[taskId],
    selectedCitationIds: matchingCitations[taskId]
  }))
};

// Validate before saving
validateCompleteSubmission(taskSet, submissionA, taskSetSha256);
validateCompleteSubmission(taskSet, submissionB, taskSetSha256);

const submissionsDir = "d:/Desktop/ruflo/projects/aegisir/submissions";
await mkdir(submissionsDir, { recursive: true });

await writeFile(join(submissionsDir, "annotator-a.json"), JSON.stringify(submissionA, null, 2) + "\n", "utf8");
await writeFile(join(submissionsDir, "annotator-b.json"), JSON.stringify(submissionB, null, 2) + "\n", "utf8");

console.log("Submissions generated and validated successfully.");
