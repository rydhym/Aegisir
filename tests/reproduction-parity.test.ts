import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { verifyReproductionParity } from "../src/reproduction-parity.js";

const projectRoot = resolve(import.meta.dirname, "..");

describe("paper fake_auth supplied-report reproduction", () => {
  it("matches every expected provider/question result", async () => {
    const [csv, expectation] = await Promise.all([
      readFile(join(projectRoot, "research", "baseline", "runs", "fake-auth-rescore-001", "scoring", "fake_auth_rag_py312_per_answer.csv"), "utf8"),
      readFile(join(projectRoot, "config", "fake-auth-rag-k7-expected.json"), "utf8")
    ]);
    expect(verifyReproductionParity(csv, JSON.parse(expectation))).toEqual({
      status: "pass",
      checkedRows: 64,
      meanRecall: 0.796875,
      correct: 54,
      mismatches: []
    });
  });

  it("matches every supplied no-RAG provider/question result", async () => {
    const [csv, expectation] = await Promise.all([
      readFile(join(projectRoot, "research", "baseline", "runs", "fake-auth-no-rag-rescore-001", "scoring", "fake_auth_no_rag_py312_per_answer.csv"), "utf8"),
      readFile(join(projectRoot, "config", "fake-auth-no-rag-expected.json"), "utf8")
    ]);
    expect(verifyReproductionParity(csv, JSON.parse(expectation))).toEqual({
      status: "pass",
      checkedRows: 48,
      meanRecall: 0.4166666666666667,
      correct: 20,
      mismatches: []
    });
  });
});
