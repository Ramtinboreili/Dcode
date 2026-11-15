# Benchmark report

> Partial: stopped by the owner before it finished.

1173 runs of 42 tasks, 10 arms, 1 model(s): 556 pass, 617 fail, 0 timeout, 0 error, 0 skipped.

## Read this first

- 4 model call(s) have estimated tokens: 4 were replies Dcode cut off for reasoning too long, so the stream closed before the server sent usage. Where the server did report, it counted (median, against the estimate): prompt -7%, completion +5%.
- The server reported no cached tokens, so the cached columns are empty. The prefix table comes from the requests and still holds.

## Pass rate and cost

`Counted` leaves out skipped and error runs. The interval is 95%, by resampling whole tasks. Token and time columns are means per counted run, with the median after the slash.

| Model | Arm | Window | Counted | Pass rate | 95% CI | Prompt tokens | Completion | Cached | Cached share | Calls | Steps | Wall s | Model s | Tool s | Tokens per pass |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| diffusion | baseline | 16,384 | 117 | 53% | 39%–67% | 75,286 / 40,392 | 4,010 / 1,717 | – / – | – | 16.1 / 12.0 | 12.6 / 10.0 | 31.3 / 15.4 | 29.1 / 12.1 | 0.8 / 0.1 | 149,640 |
| diffusion | no_delegation | 16,384 | 118 | 49% | 35%–63% | 65,091 / 32,419 | 4,163 / 1,450 | – / – | – | 13.7 / 10.0 | 12.4 / 9.0 | 27.6 / 11.5 | 25.6 / 9.2 | 0.6 / 0.1 | 140,895 |
| diffusion | no_earlier_elision | 16,384 | 117 | 46% | 34%–59% | 72,660 / 39,395 | 4,158 / 1,587 | – / – | – | 16.3 / 11.0 | 12.5 / 9.0 | 30.8 / 15.6 | 29.0 / 13.4 | 0.4 / 0.1 | 166,439 |
| diffusion | no_payload_stub | 16,384 | 117 | 52% | 38%–66% | 71,109 / 37,997 | 3,884 / 1,689 | – / – | – | 14.9 / 11.0 | 12.6 / 10.0 | 30.5 / 15.3 | 28.6 / 12.5 | 0.5 / 0.1 | 143,839 |
| diffusion | no_reasoning_cutoff | 16,384 | 117 | 48% | 34%–61% | 69,333 / 38,379 | 4,433 / 1,441 | – / – | – | 15.2 / 11.0 | 12.1 / 10.0 | 35.0 / 14.2 | 33.1 / 12.8 | 0.5 / 0.1 | 154,118 |
| diffusion | no_summarize | 16,384 | 117 | 46% | 34%–59% | 71,037 / 37,430 | 3,723 / 1,594 | – / – | – | 15.0 / 11.0 | 12.1 / 9.0 | 28.3 / 15.5 | 26.4 / 14.1 | 0.5 / 0.1 | 161,980 |
| diffusion | recall_system | 16,384 | 118 | 49% | 35%–63% | 75,028 / 39,374 | 4,584 / 1,872 | – / – | – | 15.5 / 10.0 | 12.2 / 9.0 | 34.4 / 14.9 | 32.5 / 12.7 | 0.5 / 0.1 | 161,969 |
| diffusion | recall_user | 16,384 | 118 | 43% | 30%–58% | 72,524 / 42,030 | 3,815 / 1,788 | – / – | – | 15.3 / 11.0 | 12.5 / 10.0 | 37.4 / 24.9 | 35.6 / 22.9 | 0.4 / 0.1 | 176,629 |
| diffusion | small_output_caps | 16,384 | 117 | 43% | 30%–56% | 69,372 / 40,935 | 4,094 / 1,620 | – / – | – | 15.1 / 12.0 | 12.5 / 11.0 | 32.5 / 16.0 | 30.5 / 14.4 | 0.6 / 0.1 | 171,911 |
| diffusion | stub_write_args | 16,384 | 117 | 44% | 33%–56% | 72,094 / 46,244 | 6,329 / 2,601 | – / – | – | 17.4 / 13.0 | 13.3 / 11.0 | 42.6 / 20.0 | 40.8 / 18.6 | 0.4 / 0.1 | 176,450 |

## How runs ended

| Model | Arm | Window | Timeouts | Errors | Skipped | End reasons |
|---|---|---|---|---|---|---|
| diffusion | baseline | 16,384 | 0 | 0 | 0 | final_answer 113, stuck_guard 4 |
| diffusion | no_delegation | 16,384 | 0 | 0 | 0 | final_answer 113, stuck_guard 5 |
| diffusion | no_earlier_elision | 16,384 | 0 | 0 | 0 | final_answer 113, step_limit 2, stuck_guard 2 |
| diffusion | no_payload_stub | 16,384 | 0 | 0 | 0 | final_answer 114, stuck_guard 3 |
| diffusion | no_reasoning_cutoff | 16,384 | 0 | 0 | 0 | final_answer 112, stuck_guard 5 |
| diffusion | no_summarize | 16,384 | 0 | 0 | 0 | context_overflow 1, final_answer 112, stuck_guard 4 |
| diffusion | recall_system | 16,384 | 0 | 0 | 0 | final_answer 116, stuck_guard 2 |
| diffusion | recall_user | 16,384 | 0 | 0 | 0 | final_answer 117, stuck_guard 1 |
| diffusion | small_output_caps | 16,384 | 0 | 0 | 0 | final_answer 116, stuck_guard 1 |
| diffusion | stub_write_args | 16,384 | 0 | 0 | 0 | final_answer 93, stuck_guard 24 |

## Against the control

Each arm minus its control on the same task and repeat. An interval that includes 0 doesn't show a difference.

| Model | Arm | Control | Pairs | Tasks | Δ pass (points) | 95% CI | Δ tokens | Δ % | 95% CI |
|---|---|---|---|---|---|---|---|---|---|
| diffusion | no_delegation | baseline | 117 | 42 | -4.3 | -14 to +6 | -9,827 | -12% | -27,613 to +5,264 |
| diffusion | no_earlier_elision | baseline | 117 | 42 | -6.8 | -17 to +4 | -2,478 | -3% | -18,189 to +15,571 |
| diffusion | no_payload_stub | baseline | 117 | 42 | -0.9 | -10 to +9 | -4,303 | -5% | -19,387 to +9,958 |
| diffusion | no_reasoning_cutoff | baseline | 117 | 42 | -5.1 | -15 to +4 | -5,530 | -7% | -24,338 to +11,383 |
| diffusion | no_summarize | baseline | 117 | 42 | -6.8 | -17 to +3 | -4,536 | -6% | -21,968 to +12,555 |
| diffusion | recall_system | baseline | 117 | 42 | -4.3 | -14 to +5 | +563 | +1% | -12,743 to +14,266 |
| diffusion | recall_user | recall_system | 118 | 42 | -5.9 | -16 to +3 | -3,272 | -4% | -19,669 to +8,981 |
| diffusion | small_output_caps | baseline | 117 | 42 | -10.3 | -19 to -3 | -5,830 | -7% | -19,369 to +5,559 |
| diffusion | stub_write_args | baseline | 117 | 42 | -8.5 | -18 to +2 | -874 | -1% | -25,059 to +17,406 |

## Prefix stability

The share of each request that matches the one before it, as a one-slot prefix cache would see it. First calls aren't included. `Breaks` names the role of the first message that changed.

| Model | Arm | Calls | Mean LCP ratio | Prefix intact | Tools changed | Breaks |
|---|---|---|---|---|---|---|
| diffusion | baseline | 1730 | 89% | 92% | 13 | assistant 46, tool 33, system 32, user 31 |
| diffusion | no_delegation | 1493 | 90% | 92% | 5 | tool 45, assistant 28, system 27, user 23 |
| diffusion | no_earlier_elision | 1751 | 89% | 92% | 11 | assistant 46, user 45, tool 27, system 20 |
| diffusion | no_payload_stub | 1599 | 90% | 93% | 4 | tool 40, assistant 32, system 24, user 19 |
| diffusion | no_reasoning_cutoff | 1635 | 88% | 90% | 14 | assistant 54, tool 52, user 38, system 27 |
| diffusion | no_summarize | 1618 | 90% | 92% | 9 | assistant 55, tool 49, system 26, user 1 |
| diffusion | recall_system | 1684 | 88% | 91% | 14 | assistant 51, user 40, tool 37, system 27 |
| diffusion | recall_user | 1662 | 90% | 92% | 9 | assistant 43, system 31, user 29, tool 24 |
| diffusion | small_output_caps | 1631 | 91% | 94% | 5 | assistant 39, system 28, tool 18, user 15 |
| diffusion | stub_write_args | 1879 | 92% | 98% | 33 | tool 22, system 12, user 9 |

## Elision regret

How often the model asked again for an output that had left its context. The rate is regrets per stubbed output.

| Model | Arm | Runs | Stubbed outputs | Regrets | Regret rate | Per run | Runs with a regret |
|---|---|---|---|---|---|---|---|
| diffusion | baseline | 117 | 145 | 46 | 32% | 0.39 | 17 |
| diffusion | no_delegation | 118 | 111 | 47 | 42% | 0.40 | 16 |
| diffusion | no_earlier_elision | 117 | 101 | 41 | 41% | 0.35 | 10 |
| diffusion | no_payload_stub | 117 | 117 | 46 | 39% | 0.39 | 12 |
| diffusion | no_reasoning_cutoff | 117 | 148 | 54 | 36% | 0.46 | 12 |
| diffusion | no_summarize | 117 | 131 | 29 | 22% | 0.25 | 7 |
| diffusion | recall_system | 118 | 149 | 55 | 37% | 0.47 | 13 |
| diffusion | recall_user | 118 | 133 | 49 | 37% | 0.42 | 14 |
| diffusion | small_output_caps | 117 | 140 | 38 | 27% | 0.32 | 14 |
| diffusion | stub_write_args | 117 | 96 | 26 | 27% | 0.22 | 9 |

## Pass rate by category

| Model | Arm | coding | devops | long |
|---|---|---|---|---|
| diffusion | baseline | 67% | 63% | 8% |
| diffusion | no_delegation | 60% | 57% | 12% |
| diffusion | no_earlier_elision | 62% | 49% | 12% |
| diffusion | no_payload_stub | 71% | 57% | 8% |
| diffusion | no_reasoning_cutoff | 55% | 61% | 8% |
| diffusion | no_summarize | 52% | 59% | 8% |
| diffusion | recall_system | 53% | 63% | 12% |
| diffusion | recall_user | 53% | 47% | 17% |
| diffusion | small_output_caps | 55% | 51% | 4% |
| diffusion | stub_write_args | 48% | 57% | 12% |

No plots: matplotlib isn't installed, or there was nothing to draw.
