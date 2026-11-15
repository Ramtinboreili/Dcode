# Benchmark report

126 runs of 42 tasks, 3 arms, 1 model(s): 83 pass, 42 fail, 1 timeout, 0 error, 0 skipped.

## Read this first

- 27 model call(s) have estimated tokens: 26 were replies Dcode cut off for reasoning too long, so the stream closed before the server sent usage; 1 were stopped by a timeout or an interrupt. Where the server did report, it counted (median, against the estimate): prompt -4%, completion +6%.

## Pass rate and cost

`Counted` leaves out skipped and error runs. The interval is 95%, by resampling whole tasks. Token and time columns are means per counted run, with the median after the slash.

| Model | Arm | Window | Counted | Pass rate | 95% CI | Prompt tokens | Completion | Cached | Cached share | Calls | Steps | Wall s | Model s | Tool s | Tokens per pass |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| or-gemma4 | baseline | 32,768 | 42 | 67% | 52%–81% | 152,333 / 42,816 | 7,311 / 4,442 | 121,419 / 33,824 | 80% | 19.9 / 12.5 | 17.7 / 11.5 | 147.1 / 82.6 | 144.0 / 80.2 | 1.7 / 0.4 | 239,466 |
| or-gemma4 | no_delegation | 32,768 | 42 | 67% | 52%–81% | 177,965 / 43,502 | 8,142 / 4,262 | 146,878 / 32,832 | 83% | 22.1 / 13.5 | 20.8 / 12.0 | 172.2 / 88.3 | 164.2 / 86.0 | 6.5 / 0.3 | 279,160 |
| or-gemma4 | window_16k | 16,384 | 42 | 64% | 50%–79% | 118,382 / 45,667 | 10,148 / 4,316 | 80,769 / 34,480 | 68% | 22.9 / 12.5 | 17.2 / 11.5 | 191.8 / 101.2 | 189.5 / 99.7 | 0.9 / 0.3 | 199,936 |

## How runs ended

| Model | Arm | Window | Timeouts | Errors | Skipped | End reasons |
|---|---|---|---|---|---|---|
| or-gemma4 | baseline | 32,768 | 0 | 0 | 0 | final_answer 41, stuck_guard 1 |
| or-gemma4 | no_delegation | 32,768 | 0 | 0 | 0 | final_answer 40, step_limit 1, stuck_guard 1 |
| or-gemma4 | window_16k | 16,384 | 1 | 0 | 0 | final_answer 40, interrupted 1, step_limit 1 |

## Against the control

Each arm minus its control on the same task and repeat. An interval that includes 0 doesn't show a difference.

| Model | Arm | Control | Pairs | Tasks | Δ pass (points) | 95% CI | Δ tokens | Δ % | 95% CI |
|---|---|---|---|---|---|---|---|---|---|
| or-gemma4 | no_delegation | baseline | 42 | 42 | +0.0 | -12 to +12 | +26,463 | +17% | -49,752 to +111,388 |
| or-gemma4 | window_16k | baseline | 42 | 42 | -2.4 | -12 to +7 | -31,114 | -19% | -126,278 to +46,239 |

## Prefix stability

The share of each request that matches the one before it, as a one-slot prefix cache would see it. First calls aren't included. `Breaks` names the role of the first message that changed.

| Model | Arm | Calls | Mean LCP ratio | Prefix intact | Tools changed | Breaks |
|---|---|---|---|---|---|---|
| or-gemma4 | baseline | 787 | 94% | 98% | 3 | system 10, tool 1, assistant 1 |
| or-gemma4 | no_delegation | 885 | 95% | 98% | 3 | assistant 8, system 5, tool 2 |
| or-gemma4 | window_16k | 901 | 90% | 91% | 9 | tool 39, assistant 22, system 15, user 3 |

## Elision regret

How often the model asked again for an output that had left its context. The rate is regrets per stubbed output.

| Model | Arm | Runs | Stubbed outputs | Regrets | Regret rate | Per run | Runs with a regret |
|---|---|---|---|---|---|---|---|
| or-gemma4 | baseline | 42 | 20 | 6 | 30% | 0.14 | 2 |
| or-gemma4 | no_delegation | 42 | 44 | 14 | 32% | 0.33 | 3 |
| or-gemma4 | window_16k | 42 | 99 | 56 | 57% | 1.33 | 6 |

## Pass rate by category

| Model | Arm | coding | devops | long |
|---|---|---|---|---|
| or-gemma4 | baseline | 75% | 67% | 50% |
| or-gemma4 | no_delegation | 75% | 67% | 50% |
| or-gemma4 | window_16k | 62% | 72% | 50% |

No plots: matplotlib isn't installed, or there was nothing to draw.
