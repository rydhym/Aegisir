# Phase A: Baseline Reproduction Protocol

This phase reproduces the released results for **Cadet et al., “Retrieval-Augmented LLMs for Security Incident Analysis,” CAIS 2026, arXiv:2603.18196v3** before AegisIR introduces any new dataset, prompt, agent, verifier, or response policy.

The purpose is to establish an unchanged, auditable single-agent RAG baseline. Results produced after changing the baseline belong to Phase B experiments and must not be reported as a reproduction.

## Reproduction boundary

Phase A has two levels:

1. **Artifact verification:** re-score the authors’ included LLM reports against their included reference answers. This requires no model API key or GPU and verifies the released result tables.
2. **Fresh inference reproduction:** run the released pipeline again on a declared subset or all public scenarios. LLM output is nondeterministic, so the repository warns that fresh results may differ by approximately ±3%.

The paper’s Active Directory experiment is not independently reproducible from the public artifact because its raw logs originate from a private red-team exercise. We may report and cite the paper’s published Active Directory results, but we must not present them as results reproduced by AegisIR. A future public or synthetic cloud dataset is a separate AegisIR extension.

## Frozen baseline

Record the upstream Git commit hash before running anything. Preserve the following without modification:

- Released scenario directories, questions, reference answers, network context, extracted Elasticsearch JSON, embedding caches, and precomputed reports.
- Elasticsearch query library and its MITRE ATT&CK associations.
- Chunk construction and retrieval implementation.
- Embedding model: `all-mpnet-base-v2`.
- Vector index/retrieval implementation: FAISS.
- Retrieval count: `k = 7` (`--max-chunks 7`).
- Base prompt and the requirement to answer with specific evidence or state that the information was not found.
- Per-scenario question and network-context files.
- Output schema, including `FINAL ANSWER = [...]`.
- Released answer parser and scoring scripts.
- Temperature: `0.1`.
- Maximum response tokens: `4000`.
- Maximum prompt length: `60000` characters.
- Exact provider and model identifier used for each run, where the provider exposes it.

Do not silently replace a retired model with a newer one. If the original model is unavailable, label the run a **model-substitution replication**, record the substitute and access date, and keep it separate from artifact verification.

For cost comparisons, retain the paper’s baked-in early-2026 prices only when verifying its table. Any new cost estimate must use separately documented prices and an explicit pricing date.

## Public evaluation data

The released artifact contains 17 malware-traffic scenarios from three public challenge sources:

- Malware-Traffic-Analysis.net: `fake_auth`, `koi_stealer`, `net_rat`, `dirty_rat`, `warmcookie`, `lumma_stealer`, `burnincandle`, `easy_123`.
- Palo Alto Unit 42 Wireshark quizzes: `iced_id`, `gozi`, `qakbot`, `redline_stlr`.
- SANS Internet Storm Center forensic contests: `dec21isc`, `apr21isc`, `may21isc`, `oct21isc`, `jun21isc`.

The repository supplies pre-extracted query results, reference answers, network context, cached embeddings, and generated reports. Re-analysis of a new PCAP requires Security Onion and Elasticsearch, but artifact verification and inference from the supplied extraction results do not.

Do not redistribute upstream packet captures merely because the analysis code is public. Record each dataset’s source URL and comply with the source’s own terms. Prefer scripts or documentation that tell users how to obtain source data themselves.

## Environment

Use Python 3.11 or 3.12. Python 3.13 and 3.14 are not supported by the pinned NumPy/FAISS wheels.

Install the exact released dependencies:

```text
requests==2.32.4
numpy==1.26.4
sentence-transformers==5.2.2
faiss-cpu==1.13.2
```

On Windows, enable UTF-8 mode before scoring:

```powershell
$env:PYTHONUTF8=1
```

Cloud inference requires the applicable provider API key. The local Llama 3.1:70B route requires approximately 48 GB VRAM. The optional Cisco Foundation-Sec-8B route requires approximately 16 GB VRAM and the additional dependencies documented upstream. API keys must remain outside source control.

## Exact first reproduction steps

1. Clone the authors’ repository into a location separate from the AegisIR implementation:

   ```powershell
   git clone https://github.com/neu-nds2/llm-sec-incident-analysis.git
   Set-Location llm-sec-incident-analysis
   git rev-parse HEAD
   ```

   Save the printed commit hash in the experiment record.

2. Create a Python 3.11 virtual environment and install the pinned requirements:

   ```powershell
   py -3.11 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r llm_analyzer\requirements.txt
   $env:PYTHONUTF8=1
   ```

3. Verify the authors’ main recall results from the included reports:

   ```powershell
   Set-Location scoring
   python analyze_cross_source.py
   ```

   Archive `per_answer.csv` and `summary.md`, then compare them with the repository’s `paper_results.md`. Record exact matches and discrepancies; do not edit reference answers to improve agreement.

4. Verify the retrieval-window ablation using the released report directories for `k = 1, 3, 5, 7, 14`:

   ```powershell
   python analyze_cross_source.py --reports-dir llm_reports_k1 --output-prefix k_ablation/k1_
   python analyze_cross_source.py --reports-dir llm_reports_k3 --output-prefix k_ablation/k3_
   python analyze_cross_source.py --reports-dir llm_reports_k5 --output-prefix k_ablation/k5_
   python analyze_cross_source.py --reports-dir llm_reports_k14 --output-prefix k_ablation/k14_
   ```

   Treat the normal `llm_reports` directory as the `k = 7` condition.

5. Verify the released RAG versus no-RAG comparison for `fake_auth`:

   ```powershell
   python analyze_cross_source.py --reports-dir no_rag_reports --output-prefix no_rag_
   ```

   Compare `no_rag_summary.md` and `no_rag_per_answer.csv` with the paper’s table. Preserve the same `FINAL ANSWER` scoring path for both conditions.

6. Verify timing and paper-era cost calculations:

   ```powershell
   python cost_effectiveness.py
   ```

   Archive `cost_effectiveness.md`. Label its monetary values as reproductions of the paper’s pricing assumptions, not current provider prices.

7. Only after steps 1–6 pass, run fresh inference on one declared scenario, preferably `fake_auth`, with an available original provider/model. Use the authors’ command shape and unchanged files:

   ```powershell
   Set-Location ..\llm_analyzer
   python analyze.py ..\evaluation\fake_auth\es_results `
     --provider <provider> `
     --model <exact-model-if-required> `
     --api-key-file keys\<provider>.txt `
     --questions-file ..\evaluation\fake_auth\config\questions.txt `
     --network-file ..\evaluation\fake_auth\config\network.txt `
     --cache ..\evaluation\fake_auth\cache_embeddings\fake_auth_embeddings.pkl `
     --max-chunks 7 `
     --max-tokens 4000 `
     --temperature 0.1 `
     --max-prompt 60000 `
     --output ..\evaluation\fake_auth\llm_reports\<new-run-name>.md
   ```

   Never overwrite an upstream report. Store the run date, model identifier, provider, latency, seed if supported, and code commit alongside the new report.

8. Re-score the fresh report using the unchanged scorer. Report it separately from the supplied-report verification and explain any variation.

## Phase A outputs

Phase A is complete when the project has an immutable experiment record containing:

- Upstream repository URL and commit hash.
- Python and dependency versions.
- Checksums or a manifest for evaluated scenario inputs.
- Reproduced main-recall, retrieval-ablation, no-RAG, timing, and cost outputs.
- A discrepancy log, including zero discrepancies if applicable.
- At least one fresh-inference report if credentials or hardware permit.
- A clear statement that the private Active Directory results were not independently reproduced.

## Attribution and licensing

The upstream code repository is published under the MIT License. Preserve its copyright and license notice in any copied or modified source file. The paper, code, prompts, result tables, and dataset sources must be cited; the MIT code license does not grant ownership of the paper or third-party datasets.

Use the citation supplied by the authors and identify Phase A as a reproduction of their method. Do not describe upstream code, prompts, data, or results as original AegisIR contributions. AegisIR’s later cloud benchmark, verification agents, abstention mechanism, and safe-action evaluation must be implemented and reported as an explicitly separate extension.

Primary references:

- Paper: <https://arxiv.org/abs/2603.18196>
- Artifact: <https://github.com/neu-nds2/llm-sec-incident-analysis>
- Artifact reproduction guide: <https://github.com/neu-nds2/llm-sec-incident-analysis/blob/main/REPRODUCIBILITY.md>
