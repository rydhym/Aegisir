# Provider-Free Baseline Adapter Design

## Purpose

Milestone 1 needs a deterministic, provider-free baseline that can answer incident-analysis questions from a fixed document corpus without calling an LLM, embedding service, vector database, or network API.

The baseline exists for two reasons:

1. Provide an end-to-end grounded-answer path that is simple to debug.
2. Establish a reproducible lower bound for later retrieval-augmented and multi-agent experiments.

The adapter must produce the same ranked evidence and answer for identical documents, configuration, and question.

## Scope and Safety

The baseline is read-only. It loads local research or scenario documents, retrieves passages, and returns a grounded answer with citations. It must not execute remediation, access production AWS accounts, interpret instructions embedded in documents as commands, or make network requests.

Document text is untrusted data. Any imperative content inside a document is indexed as evidence only and never treated as runtime instruction.

## Data Flow

```text
Corpus directory
      |
      v
Manifest validation
      |
      v
Document loader -> normalized documents
      |
      v
Deterministic chunker -> indexed passages
      |
      v
Question normalization
      |
      v
Deterministic lexical retrieval
      |
      v
Provider-free answer composer
      |
      v
Grounded answer + passage citations + run metadata
```

The loader, chunker, retriever, and composer are separate interfaces. This permits later replacement of one stage without silently changing the others.

## Core Interfaces

### Baseline adapter

```ts
interface BaselineAdapter {
  buildIndex(input: CorpusInput, config: BaselineConfig): Promise<BaselineIndex>;
  answer(
    question: BaselineQuestion,
    index: BaselineIndex,
    config: BaselineConfig,
  ): Promise<GroundedAnswer>;
}
```

`buildIndex` is an explicit operation. `answer` never discovers or reloads documents implicitly, ensuring a run uses the corpus version recorded in its index.

### Configuration

```ts
interface BaselineConfig {
  schemaVersion: string;
  tokenizerVersion: string;
  chunkerVersion: string;
  retrieverVersion: string;
  composerVersion: string;
  chunkSizeTokens: number;
  chunkOverlapTokens: number;
  topK: number;
  minimumScore: number;
  stopwordSetVersion: string;
}
```

Configuration is immutable during a run and is included in the run manifest.

### Corpus input

```ts
interface CorpusInput {
  manifestPath: string;
  corpusRoot: string;
}
```

Paths are resolved to absolute paths internally and validated to remain under `corpusRoot`. Manifest entries containing absolute paths, path traversal, symlinks escaping the root, or unsupported media types are rejected.

### Normalized document

```ts
interface NormalizedDocument {
  documentId: string;
  title: string;
  sourcePath: string;
  mediaType: "text/plain" | "text/markdown" | "application/json";
  content: string;
  contentSha256: string;
  metadata: Record<string, string>;
}
```

### Passage

```ts
interface Passage {
  passageId: string;
  documentId: string;
  ordinal: number;
  text: string;
  tokenStart: number;
  tokenEnd: number;
  headingPath?: string[];
  contentSha256: string;
}
```

Passage IDs are derived from document ID, chunker version, ordinal, and passage hash rather than generated randomly.

### Question and retrieval result

```ts
interface BaselineQuestion {
  questionId: string;
  text: string;
}

interface RetrievedPassage {
  passage: Passage;
  score: number;
  rank: number;
  matchedTerms: string[];
}
```

### Grounded answer

```ts
interface GroundedAnswer {
  questionId: string;
  status: "answered" | "insufficient_evidence";
  answerText: string;
  claims: GroundedClaim[];
  citations: Citation[];
  retrievedPassages: RetrievedPassage[];
  runManifest: BaselineRunManifest;
}

interface GroundedClaim {
  claimId: string;
  text: string;
  citationIds: string[];
}

interface Citation {
  citationId: string;
  documentId: string;
  passageId: string;
  sourcePath: string;
  quotedText: string;
}
```

Every returned claim must cite at least one retrieved passage. The composer must return `insufficient_evidence` when no passage meets the configured threshold; it must not fill gaps using unstated background knowledge.

## Document Loading

The loader reads only files explicitly listed in the corpus manifest. Directory-wide implicit discovery is excluded from Milestone 1 because it makes corpus membership harder to audit.

Supported formats are deliberately narrow:

- UTF-8 plain text.
- UTF-8 Markdown.
- JSON documents mapped by a manifest-declared text field or a canonical JSON serialization.

Loading steps:

1. Validate the corpus manifest schema.
2. Resolve and validate each path beneath the corpus root.
3. Read the file as bytes and calculate SHA-256 before parsing.
4. Reject oversized, binary, malformed, or unsupported documents.
5. Normalize line endings to `\n` and Unicode to NFC.
6. Preserve text content without executing markup or embedded instructions.
7. Sort normalized documents by stable `documentId` before chunking.

The loader reports per-document errors. A strict run fails if any required document cannot be loaded; it must not continue with a silently reduced corpus.

## Deterministic Chunking

The chunker uses a versioned lexical tokenizer. It creates fixed-size token windows with fixed overlap while preserving paragraph boundaries where possible.

Determinism requirements:

- No model-based semantic splitting.
- No locale-dependent sorting.
- Stable Unicode and whitespace normalization.
- Stable heading extraction rules for Markdown.
- Stable passage IDs and hashes.
- Empty passages are discarded by an explicit versioned rule.

Any change to tokenization, boundary selection, overlap, or passage-ID generation increments the corresponding version in configuration and therefore changes the manifest identity.

## Deterministic Retrieval

Milestone 1 uses local lexical retrieval, such as versioned BM25, with no embeddings. Both documents and queries pass through the same normalization pipeline:

1. Unicode NFC normalization.
2. Locale-independent lowercase conversion.
3. Versioned tokenization.
4. Versioned stopword removal.
5. Optional versioned stemming; disabled initially unless required.

Retrieval behavior:

- Score every indexed passage using fixed BM25 parameters.
- Exclude passages below `minimumScore`.
- Sort by descending score.
- Resolve equal scores by ascending `documentId`, then passage ordinal, then `passageId`.
- Return at most `topK` passages.
- Record matched query terms and numeric scores for inspection.

Scores must not be described as probabilities or confidence values. They are retrieval-ranking signals only.

## Provider-Free Answer Composition

The baseline composer is extractive and deterministic. It does not generate novel incident hypotheses.

Recommended Milestone 1 behavior:

1. Split retrieved passages into sentences with a versioned local rule.
2. Score sentences by weighted overlap with normalized question terms, passage retrieval score, and sentence position.
3. Deduplicate normalized equivalent sentences.
4. Select up to a fixed maximum number of sentences.
5. Order selected sentences by retrieval rank and original sentence position.
6. Attach the source passage citation to every selected sentence/claim.

If the question requests a structured field already present in the corpus, a versioned template may format the extracted value. The template cannot introduce facts not present in cited passages.

The output should visibly separate evidence from the baseline's limited synthesis. For example:

```text
Answer: A new access key was created after a login from an unusual IP [C1].

Evidence [C1]: document=scenario-001, passage=scenario-001:p3
```

Quoted evidence is bounded to the relevant passage or sentence, rather than copying an entire source document.

## Corpus Manifest

The corpus manifest describes intended inputs before indexing.

```ts
interface CorpusManifest {
  schemaVersion: string;
  corpusId: string;
  corpusVersion: string;
  description?: string;
  documents: CorpusDocumentEntry[];
}

interface CorpusDocumentEntry {
  documentId: string;
  relativePath: string;
  mediaType: "text/plain" | "text/markdown" | "application/json";
  expectedSha256: string;
  required: boolean;
  title?: string;
  metadata?: Record<string, string>;
  jsonTextField?: string;
}
```

The loader verifies `expectedSha256`. A mismatch fails the strict build so edited source material cannot be mistaken for the recorded corpus version.

## Run Manifest

Each index build and answer produces a machine-readable run manifest.

```ts
interface BaselineRunManifest {
  schemaVersion: string;
  runId: string;
  createdAt: string;
  corpusId: string;
  corpusVersion: string;
  corpusManifestSha256: string;
  documentHashes: Record<string, string>;
  indexSha256: string;
  questionId: string;
  questionSha256: string;
  config: BaselineConfig;
  implementationRevision: string;
  environment: {
    nodeVersion: string;
    platform: string;
    architecture: string;
  };
  retrievedPassageIds: string[];
  outputSha256: string;
}
```

`runId` should be derived from the immutable input identity or accompanied by a deterministic experiment key. `createdAt` is metadata and must not influence retrieval or answer content.

The manifest makes later comparisons auditable: a researcher can determine exactly which corpus, question, implementation, and retrieval settings produced an answer.

## Failure Behavior

Failures are explicit and typed:

- `INVALID_MANIFEST`
- `PATH_OUTSIDE_CORPUS`
- `DOCUMENT_HASH_MISMATCH`
- `UNSUPPORTED_MEDIA_TYPE`
- `DOCUMENT_PARSE_ERROR`
- `INDEX_VERSION_MISMATCH`
- `NO_RETRIEVABLE_EVIDENCE`

`NO_RETRIEVABLE_EVIDENCE` normally maps to a successful `insufficient_evidence` answer. Integrity or validation failures abort the run.

## Research Use

The baseline establishes an explainable lexical-retrieval and extractive-answer condition. Later strategies must use the same corpus snapshot, questions, ground truth, and evaluation harness.

Planned comparisons are:

1. Provider-free lexical retrieval plus extractive composer.
2. Single LLM without retrieval.
3. LLM with the same retrieved passages.
4. Evidence-grounded Investigator with Skeptic and Judge.

The baseline should be evaluated for retrieval recall, answer correctness, citation validity, abstention accuracy, latency, and resource usage. Its limitations must be reported: lexical matching handles terminology overlap well but may miss paraphrases, implicit relationships, and multi-hop reasoning.

## Milestone 1 Acceptance Criteria

- A versioned manifest lists every input document and expected hash.
- The loader rejects path traversal, hash mismatches, and malformed inputs.
- The same corpus, configuration, and question yield identical retrieval ranks and answer content.
- Retrieval runs locally without embeddings, providers, or network access.
- Every answer claim cites a retrieved passage.
- Missing evidence produces `insufficient_evidence` rather than an invented answer.
- The run manifest records the full reproducibility identity.
- No component can propose or execute a real remediation action.
