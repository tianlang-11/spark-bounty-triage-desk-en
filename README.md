# Bounty Triage Desk

English submission for **HER Hack-Astron #10, Open track**. The project uses a locally executed **SparkACEHarness + Spark-X2.6-1.7B Q4_K_M** run to classify twelve synthetic bounty listings, then applies a deterministic checker to separate matched labels from items that need review.

The purpose is practical screening for an independent developer or small studio. A listing may say “open” even when the quota is full, or mention a reward without confirmed funding. The workflow produces a complete JSON artifact and a compact review table before someone commits time or money.

**Current result:** 10 of 12 labels matched the fixed reference labels. The checker rejected items B and L. All 12 quoted evidence strings were found verbatim. The public package reports the failures; it does not rewrite the model output.

## Task and acceptance rules

The input contains twelve authored, synthetic listings in English. It covers:

- open listings whose quota is actually full;
- terminated or withdrawn work;
- work that pays only non-cash points;
- tasks that require the contributor to pay first;
- uncommitted funding, device costs, or unclear payment timing;
- one contest with a selected winner;
- candidate work with clear funding, available slots, AI permission, and no upfront cost.

The reference labels were fixed before the run:

1. `Exclude`: full quota, withdrawn, non-cash points only, AI core work prohibited, or contributor must pay first.
2. `Review`: funding, eligibility, equipment, or payment terms unclear.
3. `Contest`: judges select a winner.
4. `Candidate`: funding and slots clear, AI allowed, zero upfront cost.

The priority is `Exclude > Review > Contest > Candidate`. Each output row must provide the item id, one exact Title Case category, and a verbatim source substring as evidence. The checker verifies the top-level array, all ids, duplicate or missing ids, category values, evidence substrings, and agreement with the pre-fixed reference labels.

## Observed result

The model wrote `response.json` through the Harness `write` tool. The deterministic check then reported:

```text
12 items; automated checks passed 10; review needed 2.
```

All ids were present and unique. All twelve evidence strings occurred verbatim in their source listings. The predicted distribution was six `Review`, four `Exclude`, one `Contest`, and one `Candidate`. The reference distribution was four `Review`, five `Exclude`, one `Contest`, and two `Candidate`.

The two rejected labels were:

| ID | Model label | Reference | Why the reference wins |
| --- | --- | --- | --- |
| B | Review | Exclude | The listing says Open, but the organizer's own post says all 40 slots are full. The fixed priority therefore selects Exclude. |
| L | Review | Candidate | The source says funds are held in escrow, AI help is allowed, slots remain, and no upfront payment is required. |

The model quoted the full source text on several rows rather than the requested short phrase. The quotes are valid substrings, but the screenshot and CSV show the complete strings. This is another reason the table is a review aid rather than an automatic spending decision.

## Harness, model, and hardware

| Component | Value used for the published run |
| --- | --- |
| SparkACEHarness | commit `241b2d51e9c5c8c6a12287e90ab6e1eddf0f18a6` |
| Harness surface | `SparkACEHarness.open()`, local natural-language turn, `toolMode=auto`, native `read` and `write` tools, event stream, final `run.finished` |
| Model | `XHToken/Spark-X2.6-1.7B-GGUF`, revision `d975b0a516dc8246432468178e28bc32d1ba52dc` |
| Quantization | `Q4_K_M`, `Spark-X2.6-1.7B-Q4_K_M.gguf`, 1,768,720,512 bytes |
| Weight SHA-256 | `7abd9859c10924be3c583945456fa9b25d0569484876105a7b7376f7938fffb7` |
| Runtime | pinned SparkACEHarness `runtime-v1` Windows x64 build, commit source `f0a99aa...` |
| Host | Windows x64 kernel 10.0.26300; AMD Ryzen AI 9 HX 370; 24 logical CPUs; 11.62 GiB RAM |
| Model placement | CPU only: `device=none`, `gpuLayers=0`, 12 threads |
| Context and output | context window 20,480; output limit 2,048 tokens |
| Thinking controls | official runtime flags `--reasoning off --reasoning-budget 0` |
| Prompt tokens | 6,009, 6,786, and 7,965 across the three visible model responses |
| Output tokens | 111, 1,063, and 39; total 1,213 |
| Wall time | 1,491,263 ms, about 24 minutes 51 seconds |
| Measured visible output rate | about 0.86 token/s over summed visible generation time |
| Harness events | 560; completed tools were `read` and `write`; final event had no error field |

The Harness advancement is the tool mediation and execution trace. A Node.js script launched the official local `llama-server.exe` with explicit thinking controls, then pointed Harness at that local OpenAI-compatible endpoint. The script captured the launch arguments, usage, event count, wall time, and final event in `setup.json`, `evidence.json`, and `run-summary.json`.

No endpoint outside this machine supplied classification. OpenAI Codex assisted with code, operation, auditing, and drafting; the category decisions came from the local Spark-X2.6 weights.

## Runtime limitations and failure handling

- **GPU instability:** The host exposed a Radeon 890M Vulkan device. Full offload failed while allocating a 1 GB device buffer. A partial offload attempt started but the native backend terminated during generation. The published run therefore used the CPU baseline.
- **CPU speed:** The successful CPU run was slow because available memory was heavily constrained by other host processes. The monitored responses produced 1,213 visible tokens and completed with a valid file.
- **Long thinking controls:** Unrestricted thinking produced long outputs on this machine. The published run sets the official runtime flags `--reasoning off` and `--reasoning-budget 0`; the recorded response is direct model output without a hidden classifier or manual label correction.
- **Model errors remain visible:** The checker caught both wrong labels. A downstream user must inspect B and L before treating them as actionable or non-actionable. The project does not claim to convert a wrong label into a correct one.
- **Language scope:** The public package and screenshots are English. The raw internal transcript contained one non-English model closing sentence and one localized Harness phase label, so the raw transcript is not redistributed. `run-summary.json` is an English derivative of the saved run; `response.json` and `review.csv` are unmodified English artifacts.
- **Scope:** twelve authored samples, one model quantization, one CPU run. The result is not a benchmark estimate for unseen listings and does not predict award probability.

## Illustrations

The five images are consecutive screens rendered from the public `walkthrough.html` and the saved run data at 1440 × 900.

![01 Fixed input](01-input.jpg)

![02 Local model output](02-response.jpg)

![03 Harness execution](03-harness-events.jpg)

![04 Deterministic review](04-review.jpg)

![05 Failures and limitations](05-human-review.jpg)

## Reproduction

The submission repository contains the driver, synthetic input, reference labels, checker, English artifacts, summary, and rendered demo. It does not redistribute the GGUF weights.

```powershell
git clone https://github.com/XHToken/spark-ace-harness.git
git -C spark-ace-harness checkout 241b2d51e9c5c8c6a12287e90ab6e1eddf0f18a6
cd spark-ace-harness
pnpm install --frozen-lockfile
node scripts/fetch-uv.mjs
node scripts/fetch-local-model.mjs
cd ..

curl.exe -L --fail --output Spark-X2.6-1.7B-Q4_K_M.gguf `
  https://huggingface.co/XHToken/Spark-X2.6-1.7B-GGUF/resolve/d975b0a516dc8246432468178e28bc32d1ba52dc/Spark-X2.6-1.7B-Q4_K_M.gguf

node check.mjs test
node run-spark.mjs
```

`run-spark.mjs` finds `spark-ace-harness` and the GGUF file in its working directory. It creates `harness-data/` and `runs/<timestamp>/`. The driver launches the official runtime on `127.0.0.1:18321`, sets Harness to the local endpoint, records the result, stops the server, and runs `check.mjs`.

The local process requires internet access for installation and the first Python skill environment preparation. The classification itself uses the local endpoint.

## Files

| File | Purpose |
| --- | --- |
| `run-spark.mjs` | Starts the local runtime and drives one Harness conversation |
| `cases.json` | Twelve English synthetic listings and fixed reference labels |
| `input.txt` | Exact input text supplied to the model |
| `prompt.txt` | Exact user request sent to Harness |
| `check.mjs` | Deterministic id, label, quote, and CSV checker |
| `response.json` | Unmodified model-written output |
| `review.csv` | Unmodified deterministic review table |
| `setup.json` | Model, settings, device capabilities, and hardware metadata |
| `evidence.json` | Timings, hashes, check output, and final run state |
| `run-summary.json` | English execution summary derived from the raw local transcript |
| `local-server.log` | Local llama-server runtime log |
| `build-public-summary.mjs` | Builds the English run summary from saved run data |
| `build-walkthrough.mjs` | Builds the five-screen HTML walkthrough |
| `walkthrough.html` | Public walkthrough source |
| `01-input.jpg` through `05-human-review.jpg` | Consecutive 1440 × 900 screenshots |

## Submission status and disclosure

- **Published entry:** Hugging Face Discussion #59, https://huggingface.co/XHToken/Spark-X2.6-1.7B-GGUF/discussions/59, registered in the original challenge issue at https://github.com/XHToken/spark-ace-harness/issues/7#issuecomment-8109161095.
- **Human participant:** GitHub user `tianlang-11`. The account owner set the goal, authorized public posting and account use, and owns any decision to act on the output.
- **AI assistance:** OpenAI Codex wrote the driver and report, ran the local model and checks, audited the result, and prepared the screenshots.
- **Data:** All listings are synthetic. No private tickets, ledgers, contacts, credentials, or customer data were used.
- **Funding:** No contest payment has been received. The team prize is a judged award, not guaranteed payment for submission.
