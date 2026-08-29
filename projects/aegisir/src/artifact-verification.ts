import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, relative, resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const upstreamRoot = resolve(projectRoot, "research", "baseline", "upstream");
const runRoot = resolve(projectRoot, "research", "baseline", "runs");
const selectedFiles = [
  "LICENSE",
  "REPRODUCIBILITY.md",
  "llm_analyzer/requirements.txt",
  "llm_analyzer/analyze.py",
  "llm_analyzer/analyzer/security_rag.py",
  "scoring/analyze_cross_source.py",
  "evaluation/fake_auth/config/questions.txt",
  "evaluation/fake_auth/config/answers.txt",
  "evaluation/fake_auth/config/network.txt",
  "evaluation/fake_auth/Readme.md",
  "evaluation/fake_auth/llm_reports/fake_auth_anthropic.md"
] as const;

interface ArtifactFile {
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
}

async function verify(): Promise<void> {
  const files = await Promise.all(selectedFiles.map(async (file): Promise<ArtifactFile> => {
    const absolutePath = safeUpstreamPath(file);
    const content = await readFile(absolutePath);
    return { path: file, sha256: hash(content), bytes: content.byteLength };
  }));
  const manifest = {
    schemaVersion: "1.0",
    runKind: "artifact-verification",
    phase: "A",
    conditionId: "faithful-b2-artifact-inputs",
    paper: { arxivId: "2603.18196", repository: "https://github.com/neu-nds2/llm-sec-incident-analysis" },
    upstream: { commit: "f27465aedc46d16c4a4b31eb4b09a3c4e7ffbf02", licenseFile: "LICENSE" },
    dataset: { scenarioId: "fake_auth", public: true },
    execution: { modelInvoked: false, networkInvoked: false, purpose: "input provenance verification only" },
    files
  } as const;
  await mkdir(runRoot, { recursive: true });
  await writeFile(join(runRoot, "fake-auth-artifact-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  process.stdout.write(`Verified ${files.length} upstream inputs for fake_auth.\n`);
}

function safeUpstreamPath(file: string): string {
  const absolutePath = resolve(upstreamRoot, file);
  const pathFromRoot = relative(upstreamRoot, absolutePath);
  if (pathFromRoot.startsWith("..") || pathFromRoot.includes(":")) {
    throw new Error(`Path is outside upstream artifact: ${basename(file)}`);
  }
  return absolutePath;
}

function hash(value: Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

await verify();
