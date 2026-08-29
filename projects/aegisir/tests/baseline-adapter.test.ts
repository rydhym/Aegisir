import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createDeterministicRagAdapter,
  runManifestSchema,
  type BaselineDocument
} from "../src/baseline-adapter.js";

const documents: readonly BaselineDocument[] = [
  {
    id: "doc-cloudtrail-login",
    text: "CloudTrail records a successful ConsoleLogin for alice from 203.0.113.10."
  },
  {
    id: "doc-cloudtrail-key",
    text: "CloudTrail records CreateAccessKey by alice from 203.0.113.10."
  },
  {
    id: "doc-unrelated",
    text: "A routine backup completed successfully for the finance database."
  }
];

const tiedDocuments: readonly BaselineDocument[] = [
  { id: "doc-z", text: "alice created access key" },
  { id: "doc-a", text: "alice created access key" },
  { id: "doc-m", text: "alice created access key" }
];

function createAdapter(topK = 2) {
  return createDeterministicRagAdapter({
    condition: "B2",
    model: "deterministic-extractive-v1",
    retrieval: {
      topK,
      scorer: "token-overlap",
      tieBreaker: "document-id-asc"
    },
    seed: 17
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("config-driven deterministic RAG baseline adapter", () => {
  it("selects exactly top-k documents in stable score and document-ID order", async () => {
    const adapter = createAdapter(2);
    const input = {
      runId: "run-top-k",
      query: "Did alice create an access key?",
      documents: tiedDocuments
    } as const;

    const first = await adapter.analyze(input);
    const second = await adapter.analyze(input);

    expect(first.retrieval.map(({ documentId }) => documentId)).toEqual(["doc-a", "doc-m"]);
    expect(first.retrieval).toEqual(second.retrieval);
    expect(first).toEqual(second);
  });

  it("cites only selected document IDs and cites every selected document", async () => {
    const result = await createAdapter().analyze({
      runId: "run-citations",
      query: "What suspicious actions did alice perform?",
      documents
    });

    const selectedIds = result.retrieval.map(({ documentId }) => documentId);
    const citedIds = result.claims.flatMap(({ citations }) => citations.map(({ documentId }) => documentId));

    expect(selectedIds).toHaveLength(2);
    expect(new Set(citedIds)).toEqual(new Set(selectedIds));
    expect(citedIds.every((id) => selectedIds.includes(id))).toBe(true);
    expect(result.claims.every((claim) => claim.citations.length > 0)).toBe(true);
  });

  it("emits a schema-valid manifest that freezes the effective run configuration", async () => {
    const result = await createAdapter(2).analyze({
      runId: "run-manifest",
      query: "What suspicious actions did alice perform?",
      documents
    });

    expect(() => runManifestSchema.parse(result.manifest)).not.toThrow();
    expect(result.manifest).toMatchObject({
      schemaVersion: "1.0",
      runId: "run-manifest",
      condition: "B2",
      adapter: "deterministic-rag",
      model: "deterministic-extractive-v1",
      seed: 17,
      offline: true,
      retrieval: {
        topK: 2,
        scorer: "token-overlap",
        tieBreaker: "document-id-asc"
      }
    });
    expect(result.manifest.selectedDocumentIds).toEqual(
      result.retrieval.map(({ documentId }) => documentId)
    );
    expect(result.manifest.configHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.manifest.inputHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("runs offline without an API key or network request", async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("network access is forbidden for the deterministic baseline");
    });
    vi.stubGlobal("fetch", fetchSpy);

    await expect(
      createAdapter(1).analyze({
        runId: "run-offline",
        query: "Did alice create an access key?",
        documents
      })
    ).resolves.toMatchObject({ manifest: { offline: true } });

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
