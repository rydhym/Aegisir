import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { judgeEvidence, reviewClaimAsSkeptic, verifyClaim, type EvidenceDocument, type VerifiableClaim } from "./evidence-verification.js";

const outputSchema = z.object({
  question: z.number().int().min(1).max(8),
  finalAnswerTokens: z.array(z.string()),
  citedDocumentIds: z.array(z.string()),
  retrievedDocumentIds: z.array(z.string())
}).strict();

const bundleSchema = z.object({
  schemaVersion: z.literal("1.0"),
  phase: z.literal("A-extension-input"),
  scenario: z.literal("fake_auth"),
  upstreamCommit: z.string().length(40),
  scorerParserSha256: z.string().length(64),
  referenceAnswersRead: z.literal(false),
  groundTruthFieldsIncluded: z.literal(false),
  source: z.literal("supplied-paper-b2-reports"),
  reports: z.array(z.object({
    provider: z.string().min(1),
    reportPath: z.string().min(1),
    reportSha256: z.string().length(64),
    outputs: z.array(outputSchema).length(8)
  }).strict()).length(8)
}).strict();

interface MetricAccumulator {
  total: number;
  answered: number;
  atomicClaims: number;
  lexicalSupportGatePassed: number;
  challengedAtomicClaims: number;
  citationIdsTotal: number;
  citationIdsResolved: number;
  accepted: number;
  limited: number;
  abstained: number;
}

const projectRoot = resolve(import.meta.dirname, "..");
const baselineRoot = join(projectRoot, "research", "baseline");
const bundlePath = join(baselineRoot, "runs", "fake-auth-b2-sanitized-001", "b2-bundle.json");
const evidenceRoot = join(baselineRoot, "upstream", "evaluation", "fake_auth", "es_results");
const runRoot = join(baselineRoot, "runs", "fake-auth-matrix-001");

const bundle = bundleSchema.parse(JSON.parse(await readFile(bundlePath, "utf8")));
const evidence = await loadEvidence();
const validSourceIds = new Set(evidence.map((document) => document.id));
const results = bundle.reports.flatMap((report) => report.outputs.map((output) => {
  const unknownCitations = output.citedDocumentIds.filter((id) => !validSourceIds.has(id));
  const noAnswer = output.finalAnswerTokens.length === 0;
  const answerTokens = noAnswer ? ["No answer extracted"] : output.finalAnswerTokens;
  const claims: VerifiableClaim[] = answerTokens.map((text, index) => ({
    id: `${slug(report.provider)}-q${output.question}-a${index + 1}`,
    text,
    citedDocumentIds: output.citedDocumentIds
  }));
  const verifications = claims.map((claim) => verifyClaim(claim, evidence));
  const skepticReviews = claims.map((claim) => reviewClaimAsSkeptic(claim, evidence));
  const judge = judgeEvidence({ claims, verifications, skepticReviews });
  return { provider: report.provider, question: output.question, noAnswer, unknownCitations, claims, verifications, skepticReviews, judge };
}));

const metrics = summarize(results);
const providerMetrics = Object.fromEntries(bundle.reports.map((report) => [
  report.provider,
  summarize(results.filter((result) => result.provider === report.provider))
]));
const artifact = {
  schemaVersion: "1.0",
  scenario: "fake_auth",
  condition: "deterministic-b3-b6-engineering-ablation",
  parentBundle: "../fake-auth-b2-sanitized-001/b2-bundle.json",
  extensionModelInvoked: false,
  referenceAnswersExposedToExtension: false,
  semanticEntailmentClaimed: false,
  metricDefinitions: {
    citationIdResolutionRate: "fraction of cited filenames that resolve to one of the eight released fake_auth source files; not citation correctness",
    lexicalSupportGatePassRate: "fraction of extracted atomic answer tokens passing deterministic token/source-ID checks; not semantic entailment",
    skepticChallengeRate: "fraction of atomic answer tokens challenged by version-1 deterministic overstatement/counterevidence heuristics"
  },
  metrics,
  providerMetrics,
  results
} as const;
await mkdir(runRoot, { recursive: true });
await writeFile(join(runRoot, "matrix-results.json"), `${JSON.stringify(artifact, null, 2)}\n`, "utf8");
process.stdout.write(`Processed ${metrics.total} B2 outputs / ${metrics.atomicClaims} atomic claims; lexical gate ${(metrics.lexicalSupportGatePassRate * 100).toFixed(1)}%; citation IDs resolved ${(metrics.citationIdResolutionRate * 100).toFixed(1)}%.\n`);

function summarize(rows: readonly typeof results[number][]) {
  const counts: MetricAccumulator = {
    total: 0, answered: 0, atomicClaims: 0, lexicalSupportGatePassed: 0, challengedAtomicClaims: 0,
    citationIdsTotal: 0, citationIdsResolved: 0, accepted: 0, limited: 0, abstained: 0
  };
  for (const row of rows) {
    counts.total += 1;
    if (!row.noAnswer) counts.answered += 1;
    if (!row.noAnswer) {
      counts.atomicClaims += row.claims.length;
      counts.lexicalSupportGatePassed += row.verifications.filter((verification) => verification.decision === "accepted").length;
      counts.challengedAtomicClaims += row.skepticReviews.filter((review) => review.challenged).length;
    }
    counts.citationIdsTotal += row.claims[0]?.citedDocumentIds.length ?? 0;
    counts.citationIdsResolved += (row.claims[0]?.citedDocumentIds.length ?? 0) - row.unknownCitations.length;
    if (row.judge.decision === "accept") counts.accepted += 1;
    if (row.judge.decision === "accept-with-limitations") counts.limited += 1;
    if (row.judge.decision === "abstain") counts.abstained += 1;
  }
  return {
    ...counts,
    citationIdResolutionRate: counts.citationIdsTotal === 0 ? 1 : counts.citationIdsResolved / counts.citationIdsTotal,
    lexicalSupportGatePassRate: counts.atomicClaims === 0 ? 0 : counts.lexicalSupportGatePassed / counts.atomicClaims,
    skepticChallengeRate: counts.atomicClaims === 0 ? 0 : counts.challengedAtomicClaims / counts.atomicClaims,
    judgeAbstentionRate: counts.total === 0 ? 0 : counts.abstained / counts.total
  };
}

async function loadEvidence(): Promise<EvidenceDocument[]> {
  const ids = [
    "file_downloads_result.json", "high_activity_external_dest_result.json", "kerberos_clients_result.json",
    "kerberos_full_services_result.json", "kerberos_hostnames_result.json", "suricata_alerts_result.json",
    "suspicious_certificates_result.json", "suspicious_domains_result.json"
  ];
  return Promise.all(ids.map(async (id) => ({ id, text: await readFile(join(evidenceRoot, id), "utf8") })));
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
