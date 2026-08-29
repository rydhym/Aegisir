import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  judgeEvidence,
  reviewClaimAsSkeptic,
  verifyClaim,
  type EvidenceDocument,
  type VerifiableClaim
} from "./evidence-verification.js";

const projectRoot = resolve(import.meta.dirname, "..");
const upstream = join(projectRoot, "research", "baseline", "upstream", "evaluation", "fake_auth");
const runDirectory = join(projectRoot, "research", "baseline", "runs");

async function run(): Promise<void> {
  const report = await readFile(join(upstream, "llm_reports", "fake_auth_anthropic.md"), "utf8");
  const answers = parseFrozenB2Answers(report);
  if (answers.length !== 8) throw new Error(`Expected 8 frozen B2 answers, found ${answers.length}`);
  const results = await Promise.all(answers.map(async ({ question, answerText, citedDocumentIds }) => {
    const evidence: EvidenceDocument[] = await Promise.all(citedDocumentIds.map(async (id) => ({
      id,
      text: await readFile(join(upstream, "es_results", id), "utf8")
    })));
    // B3 begins with an extractive claim from the B2 final-answer field. No
    // paper reference answer is ever read or supplied to this pipeline.
    const claim: VerifiableClaim = { id: `fake-auth-q${question}-final-answer`, text: answerText, citedDocumentIds };
    const verification = verifyClaim(claim, evidence);
    const skepticReview = reviewClaimAsSkeptic(claim, evidence);
    return { question, claim, verification, skepticReview, judge: judgeEvidence({ claims: [claim], verifications: [verification], skepticReviews: [skepticReview] }) };
  }));
  const artifact = {
    schemaVersion: "1.0",
    condition: "B6-extension-over-frozen-b2",
    parentArtifact: "evaluation/fake_auth/llm_reports/fake_auth_anthropic.md",
    questionsProcessed: results.length,
    modelInvoked: false,
    referenceAnswersExposed: false,
    actionMode: "analysis-only",
    results
  } as const;
  await mkdir(runDirectory, { recursive: true });
  await writeFile(join(runDirectory, "fake-auth-b6-report-artifact.json"), `${JSON.stringify(artifact, null, 2)}\n`, "utf8");
  const counts = results.reduce((accumulator, result) => {
    accumulator[result.judge.decision] = (accumulator[result.judge.decision] ?? 0) + 1;
    return accumulator;
  }, {} as Record<string, number>);
  process.stdout.write(`Processed ${results.length} frozen B2 answers: ${JSON.stringify(counts)}.\n`);
}

function parseFrozenB2Answers(report: string): { question: number; answerText: string; citedDocumentIds: string[] }[] {
  const pattern = /\*\*(\d+)\.[\s\S]*?FINAL ANSWER = ([^\n]+)\n\s*CITED CHUNKS = \[([^\]]+)\]/g;
  return [...report.matchAll(pattern)].map((match) => {
    const question = Number(match[1]);
    const answerText = match[2]?.trim().replace(/^\[/, "").replace(/\]$/, "");
    const citedDocumentIds = match[3]?.split(",").map((value) => value.trim()).filter(Boolean);
    if (!Number.isInteger(question) || !answerText || !citedDocumentIds || citedDocumentIds.length === 0) {
      throw new Error("Frozen B2 report contains an invalid answer/citation block");
    }
    return { question, answerText, citedDocumentIds };
  });
}

await run();
