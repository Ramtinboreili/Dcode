# Benchmark report

> Partial: stopped by the owner before it finished.

190 runs of 19 tasks, 10 arms, 1 model(s): 121 pass, 66 fail, 3 timeout, 0 error, 0 skipped.

## Read this first

- 2 model call(s) have estimated tokens: 2 were stopped by a timeout or an interrupt. Where the server did report, it counted (median, against the estimate): prompt -9%, completion +2%.
- The server reported no cached tokens, so the cached columns are empty. The prefix table comes from the requests and still holds.

## Pass rate and cost

`Counted` leaves out skipped and error runs. The interval is 95%, by resampling whole tasks. Token and time columns are means per counted run, with the median after the slash.

| Model | Arm | Window | Counted | Pass rate | 95% CI | Prompt tokens | Completion | Cached | Cached share | Calls | Steps | Wall s | Model s | Tool s | Tokens per pass |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| gemma4 | baseline | 16,384 | 19 | 68% | 47%–89% | 49,776 / 31,375 | 1,458 / 1,018 | – / – | – | 12.6 / 10.0 | 9.4 / 9.0 | 219.1 / 151.2 | 217.1 / 149.8 | 0.2 / 0.0 | 74,881 |
| gemma4 | no_delegation | 16,384 | 19 | 53% | 32%–74% | 35,109 / 28,033 | 1,229 / 1,035 | – / – | – | 10.4 / 9.0 | 9.4 / 8.0 | 188.0 / 158.6 | 186.5 / 157.2 | 0.2 / 0.0 | 69,042 |
| gemma4 | no_earlier_elision | 16,384 | 19 | 63% | 42%–84% | 41,388 / 31,369 | 1,324 / 1,018 | – / – | – | 11.2 / 10.0 | 9.9 / 9.0 | 211.3 / 153.5 | 209.7 / 152.1 | 0.2 / 0.0 | 67,627 |
| gemma4 | no_payload_stub | 16,384 | 19 | 68% | 47%–89% | 37,652 / 31,375 | 1,242 / 1,018 | – / – | – | 10.9 / 10.0 | 8.8 / 9.0 | 189.9 / 151.8 | 188.3 / 150.4 | 0.2 / 0.0 | 56,845 |
| gemma4 | no_reasoning_cutoff | 16,384 | 19 | 63% | 42%–84% | 50,526 / 31,375 | 1,439 / 1,019 | – / – | – | 12.7 / 10.0 | 9.6 / 9.0 | 236.0 / 156.1 | 234.4 / 154.7 | 0.2 / 0.0 | 82,279 |
| gemma4 | no_summarize | 16,384 | 19 | 68% | 47%–89% | 47,207 / 32,662 | 1,448 / 1,018 | – / – | – | 12.0 / 10.0 | 10.6 / 9.0 | 225.1 / 152.5 | 223.5 / 151.1 | 0.2 / 0.0 | 71,112 |
| gemma4 | recall_system | 16,384 | 19 | 63% | 37%–84% | 42,178 / 30,288 | 1,172 / 850 | – / – | – | 11.1 / 9.0 | 9.7 / 8.0 | 179.6 / 140.0 | 178.1 / 138.5 | 0.2 / 0.0 | 68,638 |
| gemma4 | recall_user | 16,384 | 19 | 63% | 42%–84% | 47,799 / 37,014 | 1,381 / 1,081 | – / – | – | 12.2 / 10.0 | 10.7 / 9.0 | 217.7 / 162.4 | 216.2 / 161.0 | 0.2 / 0.0 | 77,868 |
| gemma4 | small_output_caps | 16,384 | 19 | 63% | 42%–84% | 42,924 / 31,367 | 1,293 / 984 | – / – | – | 11.3 / 10.0 | 9.9 / 9.0 | 189.1 / 145.7 | 187.5 / 144.3 | 0.2 / 0.0 | 70,011 |
| gemma4 | stub_write_args | 16,384 | 19 | 63% | 42%–84% | 50,062 / 31,373 | 1,400 / 1,018 | – / – | – | 12.6 / 10.0 | 10.4 / 9.0 | 229.1 / 163.4 | 227.5 / 162.0 | 0.2 / 0.0 | 81,481 |

## How runs ended

| Model | Arm | Window | Timeouts | Errors | Skipped | End reasons |
|---|---|---|---|---|---|---|
| gemma4 | baseline | 16,384 | 1 | 0 | 0 | error 1, final_answer 18 |
| gemma4 | no_delegation | 16,384 | 0 | 0 | 0 | final_answer 19 |
| gemma4 | no_earlier_elision | 16,384 | 0 | 0 | 0 | final_answer 19 |
| gemma4 | no_payload_stub | 16,384 | 0 | 0 | 0 | final_answer 19 |
| gemma4 | no_reasoning_cutoff | 16,384 | 1 | 0 | 0 | final_answer 18, interrupted 1 |
| gemma4 | no_summarize | 16,384 | 1 | 0 | 0 | final_answer 18, interrupted 1 |
| gemma4 | recall_system | 16,384 | 0 | 0 | 0 | final_answer 19 |
| gemma4 | recall_user | 16,384 | 0 | 0 | 0 | final_answer 19 |
| gemma4 | small_output_caps | 16,384 | 0 | 0 | 0 | final_answer 19 |
| gemma4 | stub_write_args | 16,384 | 0 | 0 | 0 | final_answer 19 |

## Against the control

Each arm minus its control on the same task and repeat. An interval that includes 0 doesn't show a difference.

| Model | Arm | Control | Pairs | Tasks | Δ pass (points) | 95% CI | Δ tokens | Δ % | 95% CI |
|---|---|---|---|---|---|---|---|---|---|
| gemma4 | no_delegation | baseline | 19 | 19 | -15.8 | -32 to +0 | -14,896 | -29% | -39,012 to +878 |
| gemma4 | no_earlier_elision | baseline | 19 | 19 | -5.3 | -16 to +0 | -8,522 | -17% | -30,014 to +4,404 |
| gemma4 | no_payload_stub | baseline | 19 | 19 | +0.0 | +0 to +0 | -12,340 | -24% | -34,442 to +14 |
| gemma4 | no_reasoning_cutoff | baseline | 19 | 19 | -5.3 | -16 to +0 | +732 | +1% | -2,885 to +5,356 |
| gemma4 | no_summarize | baseline | 19 | 19 | +0.0 | -16 to +16 | -2,579 | -5% | -8,783 to +2,332 |
| gemma4 | recall_system | baseline | 19 | 19 | -5.3 | -16 to +0 | -7,884 | -15% | -32,629 to +7,950 |
| gemma4 | recall_user | recall_system | 19 | 19 | +0.0 | +0 to +0 | +5,830 | +13% | -1,566 to +13,695 |
| gemma4 | small_output_caps | baseline | 19 | 19 | -5.3 | -16 to +0 | -7,016 | -14% | -21,786 to +896 |
| gemma4 | stub_write_args | baseline | 19 | 19 | -5.3 | -16 to +0 | +228 | +0% | -6,120 to +8,832 |

## Prefix stability

The share of each request that matches the one before it, as a one-slot prefix cache would see it. First calls aren't included. `Breaks` names the role of the first message that changed.

| Model | Arm | Calls | Mean LCP ratio | Prefix intact | Tools changed | Breaks |
|---|---|---|---|---|---|---|
| gemma4 | baseline | 215 | 92% | 98% | 2 | tool 3, user 1 |
| gemma4 | no_delegation | 179 | 95% | 99% | 0 | system 1, assistant 1 |
| gemma4 | no_earlier_elision | 191 | 94% | 97% | 0 | system 2, user 1, tool 1, assistant 1 |
| gemma4 | no_payload_stub | 184 | 94% | 98% | 0 | tool 2, user 1 |
| gemma4 | no_reasoning_cutoff | 218 | 93% | 98% | 2 | tool 3, user 1 |
| gemma4 | no_summarize | 207 | 94% | 98% | 0 | tool 3, system 1, assistant 1 |
| gemma4 | recall_system | 191 | 95% | 99% | 0 | system 2 |
| gemma4 | recall_user | 212 | 95% | 99% | 0 | tool 3 |
| gemma4 | small_output_caps | 193 | 95% | 99% | 0 | system 1, tool 1 |
| gemma4 | stub_write_args | 217 | 95% | 99% | 1 | user 1, system 1 |

## Elision regret

How often the model asked again for an output that had left its context. The rate is regrets per stubbed output.

| Model | Arm | Runs | Stubbed outputs | Regrets | Regret rate | Per run | Runs with a regret |
|---|---|---|---|---|---|---|---|
| gemma4 | baseline | 19 | 9 | 0 | 0% | 0.00 | 0 |
| gemma4 | no_delegation | 19 | 2 | 0 | 0% | 0.00 | 0 |
| gemma4 | no_earlier_elision | 19 | 5 | 0 | 0% | 0.00 | 0 |
| gemma4 | no_payload_stub | 19 | 4 | 0 | 0% | 0.00 | 0 |
| gemma4 | no_reasoning_cutoff | 19 | 7 | 0 | 0% | 0.00 | 0 |
| gemma4 | no_summarize | 19 | 5 | 1 | 20% | 0.05 | 1 |
| gemma4 | recall_system | 19 | 5 | 0 | 0% | 0.00 | 0 |
| gemma4 | recall_user | 19 | 6 | 0 | 0% | 0.00 | 0 |
| gemma4 | small_output_caps | 19 | 5 | 0 | 0% | 0.00 | 0 |
| gemma4 | stub_write_args | 19 | 6 | 1 | 17% | 0.05 | 1 |

## Pass rate by category

| Model | Arm | coding | devops |
|---|---|---|---|
| gemma4 | baseline | 75% | 67% |
| gemma4 | no_delegation | 25% | 60% |
| gemma4 | no_earlier_elision | 75% | 60% |
| gemma4 | no_payload_stub | 75% | 67% |
| gemma4 | no_reasoning_cutoff | 75% | 60% |
| gemma4 | no_summarize | 100% | 60% |
| gemma4 | recall_system | 75% | 60% |
| gemma4 | recall_user | 75% | 60% |
| gemma4 | small_output_caps | 75% | 60% |
| gemma4 | stub_write_args | 75% | 60% |

No plots: matplotlib isn't installed, or there was nothing to draw.
