import { createHash } from "node:crypto";
import { z } from "zod";

export const baselineConfigSchema = z.object({
  embeddingModel: z.literal("sentence-transformers/all-mpnet-base-v2"),
  retrievalTopK: z.number().int().min(1).max(20),
  temperature: z.literal(0.1),
  maxOutputTokens: z.literal(4000),
  maxPromptTokens: z.literal(60000)
}).strict();

export type BaselineConfig = z.infer<typeof baselineConfigSchema>;

export const baselineDocumentSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  source: z.string().min(1).max(128),
  text: z.string().min(1).max(12_000)
}).strict();

export type BaselineDocument = z.infer<typeof baselineDocumentSchema>;

export interface RetrievedDocument extends BaselineDocument {
  readonly score: number;
}

export interface GroundedAnswer {
  readonly answer: string;
  readonly citedDocumentIds: readonly string[];
  readonly abstained: boolean;
}

export interface BaselineRunManifest {
  readonly schemaVersion: 1;
  readonly mode: "offline-fixture";
  readonly retrievalEngine: "deterministic-token-baseline";
  readonly config: BaselineConfig;
  readonly corpusDigest: string;
  readonly questionDigest: string;
  readonly selectedDocumentIds: readonly string[];
  readonly runDigest: string;
}

export interface BaselineRun {
  readonly retrieved: readonly RetrievedDocument[];
  readonly answer: GroundedAnswer;
  readonly manifest: BaselineRunManifest;
}

const tokenPattern = /[a-z0-9]+/g;

export const publishedBaselineDefaults: BaselineConfig = {
  embeddingModel: "sentence-transformers/all-mpnet-base-v2",
  retrievalTopK: 7,
  temperature: 0.1,
  maxOutputTokens: 4000,
  maxPromptTokens: 60000
};

export function runOfflineBaseline(
  question: string,
  documents: readonly unknown[],
  config: BaselineConfig = publishedBaselineDefaults
): BaselineRun {
  const validatedConfig = baselineConfigSchema.parse(config);
  if (question.trim().length === 0) throw new Error("Question must not be empty");
  const validatedDocuments = documents.map((document) => baselineDocumentSchema.parse(document));
  if (new Set(validatedDocuments.map((document) => document.id)).size !== validatedDocuments.length) {
    throw new Error("Document IDs must be unique");
  }

  const retrieved = retrieve(question, validatedDocuments, validatedConfig.retrievalTopK);
  const answer = buildGroundedAnswer(question, retrieved);
  const corpusDigest = digest(JSON.stringify([...validatedDocuments].sort((a, b) => a.id.localeCompare(b.id))));
  const questionDigest = digest(question.trim());
  const selectedDocumentIds = retrieved.map((document) => document.id);
  const manifestWithoutDigest = {
    schemaVersion: 1 as const,
    mode: "offline-fixture" as const,
    retrievalEngine: "deterministic-token-baseline" as const,
    config: validatedConfig,
    corpusDigest,
    questionDigest,
    selectedDocumentIds
  };
  const manifest: BaselineRunManifest = { ...manifestWithoutDigest, runDigest: digest(JSON.stringify(manifestWithoutDigest)) };
  return { retrieved, answer, manifest };
}

function retrieve(question: string, documents: readonly BaselineDocument[], topK: number): RetrievedDocument[] {
  const queryTokens = new Set(tokens(question));
  return documents
    .map((document) => ({ ...document, score: cosineOverlap(queryTokens, new Set(tokens(document.text))) }))
    .filter((document) => document.score > 0)
    .sort((left, right) => right.score - left.score || left.id.localeCompare(right.id))
    .slice(0, topK);
}

function buildGroundedAnswer(question: string, retrieved: readonly RetrievedDocument[]): GroundedAnswer {
  if (retrieved.length === 0) {
    return { answer: "Not found in provided data.", citedDocumentIds: [], abstained: true };
  }
  const evidence = retrieved.map((document) => document.text).join(" ");
  const actor = evidence.match(/actor=([^;\s]+)/i)?.[1];
  const ip = evidence.match(/sourceIp=([^;\s]+)/i)?.[1];
  const resource = evidence.match(/resource=([^;\s]+)/i)?.[1];
  const facts = [actor && `actor ${actor}`, ip && `source IP ${ip}`, resource && `resource ${resource}`].filter(Boolean);
  const prefix = question.toLowerCase().includes("what") ? "Evidence indicates" : "Based on the provided evidence";
  return {
    answer: facts.length > 0 ? `${prefix}: ${facts.join(", ")}.` : "Not found in provided data.",
    citedDocumentIds: retrieved.map((document) => document.id),
    abstained: facts.length === 0
  };
}

function cosineOverlap(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
  const overlap = [...left].filter((token) => right.has(token)).length;
  return overlap === 0 ? 0 : overlap / Math.sqrt(left.size * right.size);
}

function tokens(input: string): string[] {
  return input.toLowerCase().match(tokenPattern) ?? [];
}

function digest(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}
