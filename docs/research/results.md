# Results

Every benchmark run on a real model so far, from November 6 to 8, 2026. Each set's folder in [`results/`](results/) holds `results.csv` (one row per run), the analysis CSVs, the generated `report.md`, and `plan.json` (tasks, arms, models, seed; the cluster's host name removed). The per-run traces and workspaces stayed on the machine that ran them, so the prefix and regret tables can't be recomputed from the repo, but every pass rate and token count can.

How the numbers are computed (bootstrap over whole tasks, paired differences, prefix stability, regret) is in [benchmark.md](benchmark.md). An interval that includes 0 hasn't shown a difference. No correction for multiple comparisons is applied.

## The sets

| Set | Model | Server | Window | Arms × repeats | Runs | Dcode build | Complete? |
|---|---|---|---:|---|---:|---|---|
| [calibration, 0.8.0](results/2026-11-06-calibration-diffusiongemma-0.8.0/) | `diffusiongemma-26B-A4B-it` | vLLM (custom build), cluster | 16K | 1 × 1 | 42 | v0.8.0 | Yes |
| [calibration, fixes](results/2026-11-06-calibration-diffusiongemma-fixes/) | `diffusiongemma-26B-A4B-it` | vLLM (custom build), cluster | 16K | 1 × 1 | 42 | `f38c838` | Yes |
| [study, diffusiongemma](results/2026-11-06-study-diffusiongemma-16k/) | `diffusiongemma-26B-A4B-it` | vLLM (custom build), cluster | 16K | 10 × 3 | 1,173 of 1,260 | `5d6a8a3` | No: stopped by the owner |
| [study, gemma4](results/2026-11-06-study-gemma4-16k/) | `gemma4:31b` | vLLM, cluster | 16K | 10 × 3, coding and devops only | 190 of 1,020 | `5d6a8a3` | No: stopped after 19 tasks, one repeat |
| [OpenRouter, Gemma 4](results/2026-11-07-openrouter-gemma-4-31b/) | `google/gemma-4-31b-it` | OpenRouter | 32K | 3 × 1 | 126 | `5d6a8a3` | Yes |
| [OpenRouter, DeepSeek](results/2026-11-07-openrouter-deepseek-v4.1-flash/) | `deepseek/deepseek-v4.1-flash` | OpenRouter | 32K | 4 × 1 | 168 | `5d6a8a3` | Yes |

- `5d6a8a3` is v0.8.0 plus the three fixes in the changelog's "Unreleased" section and the relaxed checks. `f38c838` lacks only the repeat-guard fix. The two calibration sets used different checks (eight were relaxed in between), so their difference is the fixes and the checks together.
- **Cluster:** one NVIDIA A100-SXM4-80GB shared by time-slicing with other live workloads, no memory isolation. Neither vLLM deployment returned cached-token counts, so the cached columns are empty there. Timings from the cluster sets reflect a shared GPU.
- **OpenRouter:** `max_output_tokens` 4096, two runs in parallel, sampling seed 1. Which provider OpenRouter routed each request to wasn't recorded. Spend: $3.91 for the first 252 runs (both models, three arms), $0.68 for the 42 DeepSeek runs at 64K. Prices at the time, per million tokens: DeepSeek $0.051 in, $0.022 cached in, $0.41 out; Gemma 4 $0.20 in, $0.40 out.
- Not included: two 3-task pilots, a 9-run gemma4 calibration and a single long-task gemma4 run. The last one timed out after 4,800 s in the edit/read cycle described below.

## What the runs found in Dcode

The first real runs found bugs the mock server couldn't. All are fixed, with regression tests, in "Unreleased":

1. **Gemma 4's own tool-call tokens arrived as text** (`<|tool_call>call:name{…}`) and were taken for the final answer. On diffusiongemma, 16 of 42 tasks ended this way with no work done.
2. **One call with broken JSON arguments** made vLLM refuse every later request with 400, because it parses each call's arguments to render the chat template. The task died.
3. **An identical failed edit and a read alternated 15 times** on gemma4, past a repeat guard that only caught identical calls in a row.
4. **Eight checks failed correct answers** or asked for things no prompt states, and were relaxed. The oracle still passes all 42.
5. **"No usage from the server"** in the reports was Dcode's own doing: nearly all such calls were replies it cut off for reasoning too long, closing the stream before the usage chunk. The report now says so. Where servers did report, Dcode's estimates were within about 5% of their counts (median).

With items 1, 2 and 4, diffusiongemma's baseline went from 13 to 21 of 42 (one run each, so some of that is chance).

## Cluster: diffusiongemma at 16K, ten arms

1,173 of 1,260 runs: every arm has all 42 tasks, most with 3 repeats.

| Arm | Window | Runs | Pass rate (95% CI) | Δ pass vs control, points (95% CI) | Mean tokens per run | Δ tokens | Cached share | Prefix intact | Regret rate |
|---|---:|---:|---|---|---:|---:|---:|---:|---:|
| `baseline` | 16,384 | 117 | 53% (39 to 67) | control | 79,296 | – | – | 92% | 32% |
| `no_delegation` | 16,384 | 118 | 49% (35 to 63) | -4.3 (-14 to +6) vs `baseline` | 69,254 | -12% | – | 92% | 42% |
| `no_earlier_elision` | 16,384 | 117 | 46% (34 to 59) | -6.8 (-17 to +4) vs `baseline` | 76,818 | -3% | – | 92% | 41% |
| `no_payload_stub` | 16,384 | 117 | 52% (38 to 66) | -0.9 (-10 to +9) vs `baseline` | 74,993 | -5% | – | 93% | 39% |
| `no_reasoning_cutoff` | 16,384 | 117 | 48% (34 to 61) | -5.1 (-15 to +4) vs `baseline` | 73,766 | -7% | – | 90% | 36% |
| `no_summarize` | 16,384 | 117 | 46% (34 to 59) | -6.8 (-17 to +3) vs `baseline` | 74,760 | -6% | – | 92% | 22% |
| `recall_system` | 16,384 | 118 | 49% (35 to 63) | -4.3 (-14 to +5) vs `baseline` | 79,612 | +1% | – | 91% | 37% |
| `recall_user` | 16,384 | 118 | 43% (30 to 58) | -5.9 (-16 to +3) vs `recall_system` | 76,340 | -4% | – | 92% | 37% |
| `small_output_caps` | 16,384 | 117 | 43% (30 to 56) | -10.3 (-19 to -3) vs `baseline` | 73,466 | -7% | – | 94% | 27% |
| `stub_write_args` | 16,384 | 117 | 44% (33 to 56) | -8.5 (-18 to +2) vs `baseline` | 78,422 | -1% | – | 98% | 27% |

| Arm | coding | devops | long | End reasons |
|---|---:|---:|---:|---|
| `baseline` | 28/42 | 32/51 | 2/24 | final_answer 113, stuck_guard 4 |
| `no_delegation` | 26/43 | 29/51 | 3/24 | final_answer 113, stuck_guard 5 |
| `no_earlier_elision` | 26/42 | 25/51 | 3/24 | final_answer 113, step_limit 2, stuck_guard 2 |
| `no_payload_stub` | 30/42 | 29/51 | 2/24 | final_answer 114, stuck_guard 3 |
| `no_reasoning_cutoff` | 23/42 | 31/51 | 2/24 | final_answer 112, stuck_guard 5 |
| `no_summarize` | 22/42 | 30/51 | 2/24 | final_answer 112, stuck_guard 4, context_overflow 1 |
| `recall_system` | 23/43 | 32/51 | 3/24 | final_answer 116, stuck_guard 2 |
| `recall_user` | 23/43 | 24/51 | 4/24 | final_answer 117, stuck_guard 1 |
| `small_output_caps` | 23/42 | 26/51 | 1/24 | final_answer 116, stuck_guard 1 |
| `stub_write_args` | 20/42 | 29/51 | 3/24 | final_answer 93, stuck_guard 24 |

- **`no_earlier_elision` is an A/A comparison.** Earlier-turn elision acts when a second turn starts, and every benchmark run is one task in a fresh home, so it fired in no run of any arm (`elision_count` is 0 throughout). Its −6.8 points (interval −17 to +4) is therefore noise alone, a useful measure of how far an arm can drift by chance here.
- **Only one arm differs clearly: smaller tool-output caps** (4% of the window, 1,000 to 8,000 characters, against 12% and 3,000 to 60,000) cost 10 points.
- **Every arm switching a mechanism off passed less than baseline**, by 1 to 7 points, each inside its interval. The A/A arm drifted as far, so this pattern doesn't show the defaults helping either.
- **Stubbing file bodies right after the write (`stub_write_args`) backfired:** 24 runs ended on the stuck guard against 4 at baseline. In those runs, 44 of the 54 repeat-guard refusals were the same `write_file` again: with the body stubbed at once, the model apparently couldn't tell the write had happened.
- **Turning delegation off used 12% fewer tokens**, inside its interval.
- **Long tasks mostly fail on this model at 16K:** 2 of 24 at baseline.
- **Regret** (asking again for an output that had left the context) was 32% of stubbed outputs at baseline. It was lowest without summarizing (22%), where no output can be lost to a summary.

## Cluster: gemma4 at 16K, partial

19 coding and devops tasks, one repeat each, before the run was stopped. gemma4 wrote about 7 tokens a second, so a run took 219 s on average. With 19 pairs no difference can be shown: the widest effect, `no_delegation` at −15.8 points, has an interval reaching 0.

| Arm | Window | Runs | Pass rate (95% CI) | Δ pass vs control, points (95% CI) | Mean tokens per run | Δ tokens | Cached share | Prefix intact | Regret rate |
|---|---:|---:|---|---|---:|---:|---:|---:|---:|
| `baseline` | 16,384 | 19 | 68% (47 to 89) | control | 51,234 | – | – | 98% | 0% |
| `no_delegation` | 16,384 | 19 | 53% (32 to 74) | -15.8 (-32 to +0) vs `baseline` | 36,338 | -29% | – | 99% | 0% |
| `no_earlier_elision` | 16,384 | 19 | 63% (42 to 84) | -5.3 (-16 to +0) vs `baseline` | 42,712 | -17% | – | 97% | 0% |
| `no_payload_stub` | 16,384 | 19 | 68% (47 to 89) | +0.0 (+0 to +0) vs `baseline` | 38,894 | -24% | – | 98% | 0% |
| `no_reasoning_cutoff` | 16,384 | 19 | 63% (42 to 84) | -5.3 (-16 to +0) vs `baseline` | 51,966 | +1% | – | 98% | 0% |
| `no_summarize` | 16,384 | 19 | 68% (47 to 89) | +0.0 (-16 to +16) vs `baseline` | 48,655 | -5% | – | 98% | 20% |
| `recall_system` | 16,384 | 19 | 63% (37 to 84) | -5.3 (-16 to +0) vs `baseline` | 43,350 | -15% | – | 99% | 0% |
| `recall_user` | 16,384 | 19 | 63% (42 to 84) | +0.0 (+0 to +0) vs `recall_system` | 49,180 | +13% | – | 99% | 0% |
| `small_output_caps` | 16,384 | 19 | 63% (42 to 84) | -5.3 (-16 to +0) vs `baseline` | 44,218 | -14% | – | 99% | 0% |
| `stub_write_args` | 16,384 | 19 | 63% (42 to 84) | -5.3 (-16 to +0) vs `baseline` | 51,462 | +0% | – | 99% | 17% |

## OpenRouter: Gemma 4 31B and DeepSeek v4.1 flash at 32K

Every task, one repeat, plus a 16K arm for both and a 64K arm for DeepSeek. Arms set Dcode's own `context_window`; the servers' limits were much larger (DeepSeek 1M tokens, Gemma 4 262K), so the window arms measure Dcode's context management, not a server limit.

**DeepSeek v4.1 flash**

| Arm | Window | Runs | Pass rate (95% CI) | Δ pass vs control, points (95% CI) | Mean tokens per run | Δ tokens | Cached share | Prefix intact | Regret rate |
|---|---:|---:|---|---|---:|---:|---:|---:|---:|
| `baseline` | 32,768 | 42 | 81% (69 to 93) | control | 165,161 | – | 77% | 92% | 10% |
| `no_delegation` | 32,768 | 42 | 83% (71 to 93) | +2.4 (-7 to +12) vs `baseline` | 169,196 | +2% | 81% | 90% | 31% |
| `window_16k` | 16,384 | 42 | 71% (57 to 83) | -9.5 (-19 to -2) vs `baseline` | 167,028 | +1% | 67% | 57% | 21% |
| `window_64k` | 65,536 | 42 | 83% (71 to 93) | +2.4 (-7 to +12) vs `baseline` | 237,734 | +44% | 82% | 100% | 12% |

| Arm | coding | devops | long | End reasons |
|---|---:|---:|---:|---|
| `baseline` | 13/16 | 13/18 | 8/8 | final_answer 41, step_limit 1 |
| `no_delegation` | 14/16 | 14/18 | 7/8 | final_answer 41, step_limit 1 |
| `window_16k` | 13/16 | 13/18 | 4/8 | final_answer 40, step_limit 2 |
| `window_64k` | 15/16 | 14/18 | 6/8 | final_answer 42 |

**Gemma 4 31B**

| Arm | Window | Runs | Pass rate (95% CI) | Δ pass vs control, points (95% CI) | Mean tokens per run | Δ tokens | Cached share | Prefix intact | Regret rate |
|---|---:|---:|---|---|---:|---:|---:|---:|---:|
| `baseline` | 32,768 | 42 | 67% (52 to 81) | control | 159,644 | – | 80% | 98% | 30% |
| `no_delegation` | 32,768 | 42 | 67% (52 to 81) | +0.0 (-12 to +12) vs `baseline` | 186,107 | +17% | 83% | 98% | 32% |
| `window_16k` | 16,384 | 42 | 64% (50 to 79) | -2.4 (-12 to +7) vs `baseline` | 128,530 | -19% | 68% | 91% | 57% |

| Arm | coding | devops | long | End reasons |
|---|---:|---:|---:|---|
| `baseline` | 12/16 | 12/18 | 4/8 | final_answer 41, stuck_guard 1 |
| `no_delegation` | 12/16 | 12/18 | 4/8 | final_answer 40, stuck_guard 1, step_limit 1 |
| `window_16k` | 10/16 | 13/18 | 4/8 | final_answer 40, interrupted 1, step_limit 1 |

- **16K costs DeepSeek 9.5 points** (interval −19 to −2), the one clear window effect, and half its long tasks (8 of 8 at 32K, 4 of 8 at 16K). Gemma 4 shows no clear difference.
- **16K breaks the prompt prefix far more often:** for DeepSeek the previous request survived intact 92% of the time at 32K and 57% at 16K, and the cached share fell from 77% to 67%. Gemma 4's regret rate nearly doubled at 16K (30% to 57%).
- **64K didn't help DeepSeek:** 83% against 81%, inside the interval, for 44% more tokens. Compaction nearly stopped (41 of 42 runs never compacted; the largest prompt was 46K tokens). The two long tasks that failed at 64K each missed by one hidden test.
- **Delegation made no measurable difference** on either model. The 12% saving without it on diffusiongemma didn't repeat (DeepSeek +2%, Gemma 4 +17%).

## Reading these results

- **One owner wrote the tasks**, alongside the tool. Absolute pass rates belong to this task set.
- **Small n.** One repeat on OpenRouter, an incomplete study on gemma4, and 8 long tasks everywhere. Differences under about 10 points can't be told from chance at these sizes.
- **Models differ more than mechanisms.** The same 42 tasks at baseline: diffusiongemma 53% (16K), gemma4 68% on its 19 (16K), Gemma 4 on OpenRouter 67% and DeepSeek 81% (32K). Long tasks: 8%, not run, 50% and 100%.
- **Hosted is not local.** OpenRouter's Gemma 4 31B need not behave like the cluster's `gemma4:31b`; the window, the server and possibly the weights or quantization differ.
- **Single-task runs can't test multi-turn mechanisms.** Earlier-turn elision never fires, and recall placement can only change where the memories sit within one task, not keep the prompt stable across tasks, which is what it is for. Both need multi-turn tasks.
- **Cached tokens** came only from OpenRouter. The prefix columns come from Dcode's own request hashes, so they hold everywhere.
