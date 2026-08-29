import { z } from "zod";

const providerExpectationSchema = z.object({
  recall: z.array(z.number().min(0).max(1)).length(8),
  correct: z.number().int().min(0).max(8)
}).strict();

export const parityExpectationSchema = z.object({
  schemaVersion: z.literal(1),
  scenario: z.literal("fake_auth"),
  condition: z.enum(["rag-k7-supplied-reports", "no-rag-supplied-reports"]),
  rows: z.number().int().positive(),
  meanRecall: z.number(),
  correct: z.number().int(),
  providers: z.record(z.string(), providerExpectationSchema)
}).strict();

export interface ParityResult {
  readonly status: "pass" | "fail";
  readonly checkedRows: number;
  readonly meanRecall: number;
  readonly correct: number;
  readonly mismatches: readonly string[];
}

export function verifyReproductionParity(csv: string, rawExpectation: unknown): ParityResult {
  const expectation = parityExpectationSchema.parse(rawExpectation);
  const table = parseCsv(csv);
  const mismatches: string[] = [];
  const rows = table.filter((row) => row.scenario === expectation.scenario);
  const identities = new Set<string>();
  let recallSum = 0;
  let correct = 0;

  for (const row of rows) {
    const question = Number(row.question);
    const identity = `${row.provider}:${question}`;
    if (identities.has(identity)) mismatches.push(`duplicate row ${identity}`);
    identities.add(identity);
    const provider = row.provider ? expectation.providers[row.provider] : undefined;
    if (!provider) {
      mismatches.push(`unexpected provider ${row.provider ?? "(missing)"}`);
      continue;
    }
    if (!Number.isInteger(question) || question < 1 || question > 8) {
      mismatches.push(`invalid question ${row.question ?? "(missing)"} for ${row.provider}`);
      continue;
    }
    const actualRecall = Number(row.recall);
    const expectedRecall = provider.recall[question - 1];
    if (actualRecall !== expectedRecall) mismatches.push(`${identity} recall expected ${expectedRecall}, got ${actualRecall}`);
    const actualCorrect = Number(row.correct);
    recallSum += actualRecall;
    correct += actualCorrect;
  }

  if (rows.length !== expectation.rows) mismatches.push(`rows expected ${expectation.rows}, got ${rows.length}`);
  for (const [providerName, provider] of Object.entries(expectation.providers)) {
    const providerRows = rows.filter((row) => row.provider === providerName);
    const providerCorrect = providerRows.reduce((sum, row) => sum + Number(row.correct), 0);
    if (providerRows.length !== 8) mismatches.push(`${providerName} rows expected 8, got ${providerRows.length}`);
    if (providerCorrect !== provider.correct) mismatches.push(`${providerName} correct expected ${provider.correct}, got ${providerCorrect}`);
  }
  const meanRecall = rows.length === 0 ? 0 : recallSum / rows.length;
  if (meanRecall !== expectation.meanRecall) mismatches.push(`mean recall expected ${expectation.meanRecall}, got ${meanRecall}`);
  if (correct !== expectation.correct) mismatches.push(`correct expected ${expectation.correct}, got ${correct}`);
  return { status: mismatches.length === 0 ? "pass" : "fail", checkedRows: rows.length, meanRecall, correct, mismatches };
}

function parseCsv(csv: string): Record<string, string>[] {
  const lines = csv.trim().split(/\r?\n/);
  const header = parseCsvLine(lines.shift() ?? "");
  return lines.map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(header.map((name, index) => [name, values[index] ?? ""]));
  });
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value);
  return values;
}
