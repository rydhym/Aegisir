import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { verifyReproductionParity } from "./reproduction-parity.js";

const projectRoot = resolve(import.meta.dirname, "..");
const conditions = [
  {
    runRoot: join(projectRoot, "research", "baseline", "runs", "fake-auth-rescore-001", "scoring"),
    csv: "fake_auth_rag_py312_per_answer.csv",
    expectation: "fake-auth-rag-k7-expected.json",
    output: "parity-result-py312.json"
  },
  {
    runRoot: join(projectRoot, "research", "baseline", "runs", "fake-auth-no-rag-rescore-001", "scoring"),
    csv: "fake_auth_no_rag_py312_per_answer.csv",
    expectation: "fake-auth-no-rag-expected.json",
    output: "parity-result-py312.json"
  }
] as const;

for (const condition of conditions) {
  const [csv, expectationText] = await Promise.all([
    readFile(join(condition.runRoot, condition.csv), "utf8"),
    readFile(join(projectRoot, "config", condition.expectation), "utf8")
  ]);
  const result = verifyReproductionParity(csv, JSON.parse(expectationText));
  await writeFile(join(condition.runRoot, condition.output), `${JSON.stringify(result, null, 2)}\n`, "utf8");
  process.stdout.write(`${condition.expectation}: ${result.status}, ${result.checkedRows} rows, ${(result.meanRecall * 100).toFixed(1)}% recall.\n`);
  if (result.status === "fail") process.exitCode = 1;
}
