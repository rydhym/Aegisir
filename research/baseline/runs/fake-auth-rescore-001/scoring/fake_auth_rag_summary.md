# Analysis Summary

- Reports parsed: **64** rows
- Scored against reference answers: **64**
- Mean recall: **79.7%**
- Correct (≥1 token matched): **54** (84.4%)

## Per-provider

| Provider | Scored | Recall | Correct |
|----------|--------|--------|---------|
| Cisco 8B | 8 | 81.2% | 7 |
| Claude Sonnet 4 | 8 | 100.0% | 8 |
| DeepSeek V3 | 8 | 100.0% | 8 |
| GPT-4 | 8 | 68.8% | 6 |
| GPT-4o | 8 | 68.8% | 6 |
| GPT-5-mini | 8 | 56.2% | 5 |
| GPT-5.2 | 8 | 68.8% | 6 |
| Ollama 3.1:70b | 8 | 93.8% | 8 |

## Per-scenario

| Scenario | Reports | Scored | Recall | Correct |
|----------|---------|--------|--------|---------|
| fake_auth | 64 | 64 | 79.7% | 54 |

## Recall (%) by scenario and provider

| Scenario | Claude | DeepSeek | Ollama | Cisco | GPT-4 | GPT-4o | GPT-5m | GPT-5.2 |
|---|---|---|---|---|---|---|---|---|
| fake_auth | 100 | 100 | 94 | 81 | 69 | 69 | 56 | 69 |
| **Average** | **100** | **100** | **94** | **81** | **69** | **69** | **56** | **69** |

