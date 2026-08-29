import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const projectRoot = resolve(import.meta.dirname, "..");
const bundlePath = join(
  projectRoot,
  "research",
  "baseline",
  "runs",
  "fake-auth-b2-sanitized-001",
  "b2-bundle.json"
);
const matrixPath = join(
  projectRoot,
  "research",
  "baseline",
  "runs",
  "fake-auth-matrix-001",
  "matrix-results.json"
);
const fakeAuthEvidenceDirectory = join(
  projectRoot,
  "research",
  "baseline",
  "upstream",
  "evaluation",
  "fake_auth",
  "es_results"
);

interface SanitizedOutput {
  readonly question: number;
  readonly citedDocumentIds: readonly string[];
}

interface SanitizedReport {
  readonly provider: string;
  readonly outputs: readonly SanitizedOutput[];
}

interface SanitizedBundle {
  readonly scenario: string;
  readonly referenceAnswersRead: boolean;
  readonly groundTruthFieldsIncluded: boolean;
  readonly reports: readonly SanitizedReport[];
}

interface MatrixResult {
  readonly provider: string;
  readonly question: number;
  readonly claims: readonly {
    readonly citedDocumentIds: readonly string[];
  }[];
  readonly unknownCitations: readonly string[];
}

interface ProviderMetrics {
  readonly total: number;
}

interface MatrixArtifact {
  readonly scenario: string;
  readonly extensionModelInvoked: boolean;
  readonly referenceAnswersExposedToExtension: boolean;
  readonly metrics: {
    readonly total: number;
  };
  readonly results: readonly MatrixResult[];
  readonly providerMetrics: Readonly<Record<string, ProviderMetrics>>;
}

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

function collectKeys(value: unknown, keys: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys);
    return keys;
  }
  if (value === null || typeof value !== "object") return keys;

  for (const [key, child] of Object.entries(value)) {
    keys.push(key);
    collectKeys(child, keys);
  }
  return keys;
}

function expectNoGroundTruthPayload(value: unknown): void {
  const forbiddenKeys = collectKeys(value).filter((key) => {
    const normalized = key.toLowerCase().replace(/[^a-z]/g, "");
    return (
      normalized === "groundtruth" ||
      normalized === "referenceanswer" ||
      normalized === "referenceanswers" ||
      normalized === "expectedanswer" ||
      normalized === "expectedanswers" ||
      normalized === "answerkey"
    );
  });

  expect(forbiddenKeys).toEqual([]);
}

describe("paper-only fake_auth B2-to-B6 matrix artifacts", () => {
  it("sanitizes all 64 paper B2 outputs without carrying answer ground truth", async () => {
    const bundle = await readJson<SanitizedBundle>(bundlePath);
    const outputs = bundle.reports.flatMap(({ provider, outputs: reportOutputs }) =>
      reportOutputs.map((output) => ({ provider, ...output }))
    );
    const providers = new Set(bundle.reports.map(({ provider }) => provider));
    const questions = new Set(outputs.map(({ question }) => question));
    const providerQuestionPairs = new Set(
      outputs.map(({ provider, question }) => `${provider}:${question}`)
    );

    expect(bundle).toMatchObject({
      scenario: "fake_auth",
      referenceAnswersRead: false,
      groundTruthFieldsIncluded: false
    });
    expect(bundle.reports).toHaveLength(8);
    expect(bundle.reports.every(({ outputs: reportOutputs }) => reportOutputs.length === 8)).toBe(true);
    expect(outputs).toHaveLength(64);
    expect(providers.size).toBe(8);
    expect([...questions].sort((left, right) => left - right)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(providerQuestionPairs.size).toBe(64);
    expectNoGroundTruthPayload(outputs);
  });

  it("accounts for every claim using only evidence IDs from the paper fake_auth dataset", async () => {
    const [bundle, matrix, evidenceFiles] = await Promise.all([
      readJson<SanitizedBundle>(bundlePath),
      readJson<MatrixArtifact>(matrixPath),
      readdir(fakeAuthEvidenceDirectory)
    ]);
    const allowedEvidenceIds = new Set(evidenceFiles.filter((name) => name.endsWith(".json")));
    const paperCitationIds = new Set(
      bundle.reports.flatMap(({ outputs }) => outputs.flatMap(({ citedDocumentIds }) => citedDocumentIds))
    );
    const bundlePairs = bundle.reports.flatMap(({ provider, outputs }) =>
      outputs.map(({ question }) => `${provider}:${question}`)
    );
    const resultPairs = new Set(
      matrix.results.map(({ provider, question }) => `${provider}:${question}`)
    );
    const citedDocumentIds = matrix.results.flatMap(({ claims }) =>
      claims.flatMap(({ citedDocumentIds: claimCitationIds }) => claimCitationIds)
    );
    const expectedUnknownCitations = matrix.results.flatMap(({ claims }) =>
      claims.flatMap(({ citedDocumentIds: claimCitationIds }) =>
        claimCitationIds.filter((id) => !allowedEvidenceIds.has(id))
      )
    );
    const reportedUnknownCitations = matrix.results.flatMap(({ unknownCitations }) => unknownCitations);

    expect(matrix).toMatchObject({
      scenario: "fake_auth",
      extensionModelInvoked: false,
      referenceAnswersExposedToExtension: false,
      metrics: { total: 64 }
    });
    expect(matrix.results).toHaveLength(64);
    expect(resultPairs.size).toBe(64);
    expect([...resultPairs].sort()).toEqual(bundlePairs.sort());
    expect(citedDocumentIds.length).toBeGreaterThan(0);
    expect(citedDocumentIds.every((id) => paperCitationIds.has(id))).toBe(true);
    expect(reportedUnknownCitations.sort()).toEqual(expectedUnknownCitations.sort());
    expect(Object.keys(matrix.providerMetrics)).toHaveLength(8);
    expect(Object.keys(matrix.providerMetrics).sort()).toEqual(
      bundle.reports.map(({ provider }) => provider).sort()
    );
    expect(
      Object.values(matrix.providerMetrics).reduce((sum, metrics) => sum + metrics.total, 0)
    ).toBe(matrix.metrics.total);
    expect(Object.values(matrix.providerMetrics).every(({ total }) => total === 8)).toBe(true);
    expectNoGroundTruthPayload(matrix.results);
  });
});
