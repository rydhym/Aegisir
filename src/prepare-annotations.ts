import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { basename, join, relative, resolve, sep } from "node:path";
import { annotationTaskSetSchema } from "./annotation.js";

const projectRoot = resolve(import.meta.dirname, "..");
const baselineRoot = join(projectRoot, "research", "baseline");
const scenarioRoot = join(baselineRoot, "upstream", "evaluation", "fake_auth");
const evidenceRoot = resolve(scenarioRoot, "es_results");
const sourceReportPath = join(scenarioRoot, "llm_reports", "fake_auth_anthropic.md");
const questionsPath = join(scenarioRoot, "config", "questions.txt");
const guidePath = join(projectRoot, "docs", "annotation-guide.md");
const blindedRoot = join(projectRoot, "research", "annotations", "blinded", "source01-fake-auth-002");
const operatorRoot = join(projectRoot, "research", "annotations", "operator", "source01-fake-auth-002");
const expectedReportSha256 = "82692bbdf488f286ac8c37f9a6a69794970681a8cd4cd37562c05adce1cf2907";
const upstreamCommit = "f27465aedc46d16c4a4b31eb4b09a3c4e7ffbf02";
const evidenceAllowlist = [
  "file_downloads_result.json",
  "high_activity_external_dest_result.json",
  "kerberos_clients_result.json",
  "kerberos_full_services_result.json",
  "kerberos_hostnames_result.json",
  "suricata_alerts_result.json",
  "suspicious_certificates_result.json",
  "suspicious_domains_result.json"
] as const;
const expectedClaimCounts = new Map([[1, 1], [2, 1], [3, 1], [4, 4], [5, 4], [6, 1], [7, 2], [8, 2]]);

const [reportText, questionsText, guideText] = await Promise.all([
  readFile(sourceReportPath, "utf8"),
  readFile(questionsPath, "utf8"),
  readFile(guidePath, "utf8")
]);
if (sha256(reportText) !== expectedReportSha256) throw new Error("Pinned source-01 report hash mismatch");
const questions = questionsText.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
if (questions.length !== 8) throw new Error(`Expected 8 paper questions, found ${questions.length}`);

const blocks = splitQuestionBlocks(reportText);
const reportAnswers = blocks.map(({ questionNumber, block }) => {
  const finalAnswer = extractRequiredLine(block, "FINAL ANSWER");
  const citedRaw = extractRequiredLine(block, "CITED CHUNKS");
  if (!citedRaw.startsWith("[") || !citedRaw.endsWith("]")) throw new Error(`Q${questionNumber} has malformed CITED CHUNKS`);
  const citedDocumentIds = citedRaw.slice(1, -1).split(",").map((value) => value.trim()).filter(Boolean);
  if (citedDocumentIds.length === 0 || new Set(citedDocumentIds).size !== citedDocumentIds.length) throw new Error(`Q${questionNumber} has invalid citations`);
  for (const documentId of citedDocumentIds) assertAllowedEvidence(documentId);
  const claims = decomposeFinalAnswer(questionNumber, finalAnswer);
  const expectedCount = expectedClaimCounts.get(questionNumber);
  if (claims.length !== expectedCount) throw new Error(`Q${questionNumber} expected ${expectedCount} claims, found ${claims.length}`);
  for (const claim of claims) if (!finalAnswer.includes(claim)) throw new Error(`Q${questionNumber} claim is not a verbatim final-answer span`);
  return { questionNumber, finalAnswer, citedDocumentIds, claims };
});

const originalDocumentIds = [...new Set(reportAnswers.flatMap((answer) => answer.citedDocumentIds))].sort();
if (originalDocumentIds.length !== evidenceAllowlist.length || evidenceAllowlist.some((id) => !originalDocumentIds.includes(id))) {
  throw new Error("Source-01 citation corpus does not match the frozen eight-document allowlist");
}
const blindedDocumentIds = new Map(originalDocumentIds.map((id, index) => [id, `evidence-${String(index + 1).padStart(2, "0")}`]));
const evidenceCache = new Map<string, string>();
const tasks = [];
const taskMappings = [];
for (const answer of reportAnswers) {
  const citations = await Promise.all(answer.citedDocumentIds.map(async (documentId) => {
    let excerpt = evidenceCache.get(documentId);
    if (!excerpt) {
      const documentPath = resolve(evidenceRoot, documentId);
      assertContained(evidenceRoot, documentPath);
      excerpt = sanitizeEvidence(await readFile(documentPath, "utf8"));
      evidenceCache.set(documentId, excerpt);
    }
    const blindedId = blindedDocumentIds.get(documentId);
    if (!blindedId) throw new Error(`Missing blinded evidence ID for ${documentId}`);
    return { documentId: blindedId, excerpt, excerptSha256: sha256(excerpt) };
  }));
  for (const [claimIndex, claimText] of answer.claims.entries()) {
    const sourceClaimKey = `source01-q${answer.questionNumber}-claim${claimIndex + 1}:${claimText}`;
    const taskId = `item-${sha256(sourceClaimKey).slice(0, 16)}`;
    tasks.push({
      taskId,
      questionText: questions[answer.questionNumber - 1],
      claimText,
      citationScope: "report-answer",
      citations
    });
    taskMappings.push({
      taskId,
      questionNumber: answer.questionNumber,
      claimIndex: claimIndex + 1,
      rawFinalAnswer: answer.finalAnswer,
      rawFinalAnswerSha256: sha256(answer.finalAnswer),
      verbatimStart: answer.finalAnswer.indexOf(claimText),
      verbatimLength: claimText.length,
      citedDocumentIds: answer.citedDocumentIds
    });
  }
}

const annotationGuideSha256 = sha256(guideText);
const taskSet = annotationTaskSetSchema.parse({
  schemaVersion: "2.0",
  studyId: "aegisir-source01-fake-auth-002",
  scenario: "fake_auth",
  blindedSourceId: "source-01",
  rubricVersion: "1.0",
  annotationGuideSha256,
  referenceAnswersIncluded: false,
  taskCount: tasks.length,
  tasks
});
const serialized = `${JSON.stringify(taskSet, null, 2)}\n`;
const taskSetSha256 = sha256(serialized);
await Promise.all([mkdir(blindedRoot, { recursive: true }), mkdir(operatorRoot, { recursive: true })]);
await Promise.all([
  writeFile(join(blindedRoot, "annotation-tasks.json"), serialized, "utf8"),
  writeFile(join(blindedRoot, "task-set.sha256"), `${taskSetSha256}\n`, "utf8"),
  writeFile(join(operatorRoot, "provenance.json"), `${JSON.stringify({
    schemaVersion: "2.0",
    studyId: taskSet.studyId,
    taskSetSha256,
    annotationGuideSha256,
    upstreamCommit,
    sourceProvider: "Claude Sonnet 4",
    sourceReportPath: relative(join(baselineRoot, "upstream"), sourceReportPath).replaceAll("\\", "/"),
    sourceReportSha256: expectedReportSha256,
    questionsSha256: sha256(questionsText),
    preparationSourceSha256: sha256(await readFile(fileURLToPath(import.meta.url), "utf8")),
    uiAssetSha256: Object.fromEntries(await Promise.all(["index.html", "app.js", "styles.css"].map(async (name) => [name, sha256(await readFile(join(projectRoot, "apps", "annotation", name), "utf8"))]))),
    decomposition: {
      version: "verbatim-spans-v2",
      transformations: ["remove one enclosing list bracket pair", "split top-level list delimiters", "split Q8 at its explicit sentence boundary"],
      lowercased: false,
      scorerTokensUsed: false,
      expectedClaimCounts: Object.fromEntries(expectedClaimCounts)
    },
    evidenceSanitization: "Remove metadata.query_file only; preserve query and response values; pretty-print JSON.",
    referenceAnswersIncluded: false,
    evidenceMappings: originalDocumentIds.map((originalDocumentId) => ({ blindedDocumentId: blindedDocumentIds.get(originalDocumentId), originalDocumentId })),
    taskMappings
  }, null, 2)}\n`, "utf8")
]);
process.stdout.write(`Prepared ${tasks.length} blinded source-01 verbatim claim/evidence tasks.\n`);

function splitQuestionBlocks(text: string) {
  const headings = [...text.matchAll(/^\*\*(\d+)\.\s.*\*\*\s*$/gm)];
  if (headings.length !== 8) throw new Error(`Expected 8 bounded source report blocks, found ${headings.length}`);
  return headings.map((heading, index) => {
    const questionNumber = Number(heading[1]);
    if (questionNumber !== index + 1 || heading.index === undefined) throw new Error("Source report question blocks are missing, duplicated, or out of order");
    const nextIndex = headings[index + 1]?.index ?? text.length;
    return { questionNumber, block: text.slice(heading.index, nextIndex) };
  });
}

function extractRequiredLine(block: string, field: string): string {
  const match = block.match(new RegExp(`^${field}\\s*=\\s*(.+?)\\r?$`, "m"));
  if (!match?.[1]) throw new Error(`Missing ${field} in bounded question block`);
  return match[1].trim();
}

function decomposeFinalAnswer(questionNumber: number, rawAnswer: string): string[] {
  const bracketed = rawAnswer.startsWith("[") && rawAnswer.endsWith("]");
  const content = bracketed ? rawAnswer.slice(1, -1) : rawAnswer;
  if (questionNumber === 8) {
    const boundary = content.indexOf(". This is ");
    if (boundary < 0 || content.indexOf(". This is ", boundary + 1) >= 0) throw new Error("Q8 sentence boundary is missing or ambiguous");
    return [content.slice(0, boundary + 1), content.slice(boundary + 2)];
  }
  if ([4, 5, 7].includes(questionNumber)) return splitTopLevelList(content);
  return [content.trim()];
}

function splitTopLevelList(value: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let parenthesisDepth = 0;
  let quote: string | undefined;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if ((character === '"' || character === "'" || character === "`") && value[index - 1] !== "\\") quote = quote === character ? undefined : quote ?? character;
    if (quote) continue;
    if (character === "(") parenthesisDepth += 1;
    if (character === ")") parenthesisDepth -= 1;
    if (parenthesisDepth < 0) throw new Error("Malformed parenthesized final answer");
    if (character === "," && parenthesisDepth === 0) {
      parts.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  if (parenthesisDepth !== 0 || quote) throw new Error("Unbalanced final-answer delimiter context");
  parts.push(value.slice(start).trim());
  if (parts.some((part) => !part)) throw new Error("Empty final-answer list item");
  return parts;
}

function assertAllowedEvidence(documentId: string): asserts documentId is typeof evidenceAllowlist[number] {
  if (!evidenceAllowlist.includes(documentId as typeof evidenceAllowlist[number]) || basename(documentId) !== documentId) {
    throw new Error(`Citation is outside the frozen evidence allowlist: ${documentId}`);
  }
}

function assertContained(root: string, target: string): void {
  const rootPrefix = root.endsWith(sep) ? root : `${root}${sep}`;
  if (!target.startsWith(rootPrefix)) throw new Error("Resolved evidence path escapes the frozen evidence root");
}

function sanitizeEvidence(document: string): string {
  const parsed: unknown = JSON.parse(document);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Evidence document must be a JSON object");
  const record = parsed as Record<string, unknown>;
  if (record.metadata && typeof record.metadata === "object" && !Array.isArray(record.metadata)) {
    delete (record.metadata as Record<string, unknown>).query_file;
  }
  return JSON.stringify(record, null, 2);
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
