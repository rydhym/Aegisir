import { createHash } from "node:crypto";
import { z } from "zod";

export const baselineDocumentSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  text: z.string().min(1).max(12_000)
}).strict();

export type BaselineDocument = z.infer<typeof baselineDocumentSchema>;

const retrievalConfigSchema = z.object({
  topK: z.number().int().min(1).max(20),
  scorer: z.literal("token-overlap"),
  tieBreaker: z.literal("document-id-asc")
}).strict();

const adapterConfigSchema = z.object({
  condition: z.literal("B2"),
  model: z.literal("deterministic-extractive-v1"),
  retrieval: retrievalConfigSchema,
  seed: z.number().int().nonnegative()
}).strict();

export const runManifestSchema = z.object({
  schemaVersion: z.literal("1.0"),
  runId: z.string().min(1),
  condition: z.literal("B2"),
  adapter: z.literal("deterministic-rag"),
  model: z.literal("deterministic-extractive-v1"),
  seed: z.number().int().nonnegative(),
  offline: z.literal(true),
  retrieval: retrievalConfigSchema,
  selectedDocumentIds: z.array(z.string()),
  configHash: z.string().regex(/^[a-f0-9]{64}$/),
  inputHash: z.string().regex(/^[a-f0-9]{64}$/)
}).strict();

export interface DeterministicRagAdapter {
  analyze(input: { readonly runId: string; readonly query: string; readonly documents: readonly BaselineDocument[] }): Promise<AdapterResult>;
}

export interface AdapterResult {
  readonly retrieval: readonly { readonly documentId: string; readonly score: number }[];
  readonly claims: readonly { readonly text: string; readonly citations: readonly { readonly documentId: string }[] }[];
  readonly manifest: z.infer<typeof runManifestSchema>;
}

export function createDeterministicRagAdapter(inputConfig: unknown): DeterministicRagAdapter {
  const config = adapterConfigSchema.parse(inputConfig);
  return {
    async analyze(input): Promise<AdapterResult> {
      if (input.runId.trim().length === 0) throw new Error("runId must not be empty");
      if (input.query.trim().length === 0) throw new Error("query must not be empty");
      const documents = input.documents.map((document) => baselineDocumentSchema.parse(document));
      const uniqueIds = new Set(documents.map((document) => document.id));
      if (uniqueIds.size !== documents.length) throw new Error("Document IDs must be unique");

      const queryTokens = new Set(tokens(input.query));
      const retrieval = documents
        .map((document) => ({ documentId: document.id, score: overlap(queryTokens, new Set(tokens(document.text))) }))
        .sort((left, right) => right.score - left.score || left.documentId.localeCompare(right.documentId))
        .slice(0, config.retrieval.topK);
      const byId = new Map(documents.map((document) => [document.id, document]));
      const claims = retrieval.map((item) => ({
        text: byId.get(item.documentId)?.text ?? "",
        citations: [{ documentId: item.documentId }]
      }));
      const manifest = runManifestSchema.parse({
        schemaVersion: "1.0",
        runId: input.runId,
        condition: config.condition,
        adapter: "deterministic-rag",
        model: config.model,
        seed: config.seed,
        offline: true,
        retrieval: config.retrieval,
        selectedDocumentIds: retrieval.map((item) => item.documentId),
        configHash: hash(canonical(config)),
        inputHash: hash(canonical({ query: input.query, documents }))
      });
      return { retrieval, claims, manifest };
    }
  };
}

function tokens(value: string): string[] {
  return value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function overlap(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
  return [...left].filter((token) => right.has(token)).length;
}

function canonical(value: unknown): string {
  return JSON.stringify(value);
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
