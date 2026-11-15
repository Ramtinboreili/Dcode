# Benchmark report

168 runs of 42 tasks, 4 arms, 1 model(s): 134 pass, 34 fail, 0 timeout, 0 error, 0 skipped.

## Read this first

- 147 model call(s) have estimated tokens: 147 were replies Dcode cut off for reasoning too long, so the stream closed before the server sent usage. Where the server did report, it counted (median, against the estimate): prompt +5%, completion +2%.

## Pass rate and cost

`Counted` leaves out skipped and error runs. The interval is 95%, by resampling whole tasks. Token and time columns are means per counted run, with the median after the slash.

| Model | Arm | Window | Counted | Pass rate | 95% CI | Prompt tokens | Completion | Cached | Cached share | Calls | Steps | Wall s | Model s | Tool s | Tokens per pass |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| or-deepseek | baseline | 32,768 | 42 | 81% | 69%–93% | 153,165 / 26,390 | 11,996 / 2,495 | 118,559 / 20,992 | 77% | 15.7 / 7.0 | 13.0 / 6.0 | 78.4 / 19.1 | 73.7 / 17.3 | 3.3 / 0.5 | 204,022 |
| or-deepseek | no_delegation | 32,768 | 42 | 83% | 71%–93% | 159,864 / 28,454 | 9,331 / 2,072 | 129,271 / 19,008 | 81% | 15.6 / 7.5 | 14.0 / 6.5 | 71.9 / 18.1 | 64.4 / 16.7 | 6.0 / 0.4 | 203,035 |
| or-deepseek | window_16k | 16,384 | 42 | 71% | 57%–83% | 158,814 / 25,147 | 8,214 / 1,737 | 106,782 / 17,856 | 67% | 22.3 / 6.5 | 19.1 / 5.5 | 69.8 / 17.6 | 66.7 / 14.7 | 1.6 / 0.4 | 233,839 |
| or-deepseek | window_64k | 65,536 | 42 | 83% | 71%–93% | 224,863 / 25,339 | 12,871 / 1,904 | 183,499 / 16,896 | 82% | 15.6 / 7.0 | 11.9 / 6.0 | 96.6 / 21.2 | 80.8 / 19.2 | 14.3 / 0.4 | 285,281 |

## How runs ended

| Model | Arm | Window | Timeouts | Errors | Skipped | End reasons |
|---|---|---|---|---|---|---|
| or-deepseek | baseline | 32,768 | 0 | 0 | 0 | final_answer 41, step_limit 1 |
| or-deepseek | no_delegation | 32,768 | 0 | 0 | 0 | final_answer 41, step_limit 1 |
| or-deepseek | window_16k | 16,384 | 0 | 0 | 0 | final_answer 40, step_limit 2 |
| or-deepseek | window_64k | 65,536 | 0 | 0 | 0 | final_answer 42 |

## Against the control

Each arm minus its control on the same task and repeat. An interval that includes 0 doesn't show a difference.

| Model | Arm | Control | Pairs | Tasks | Δ pass (points) | 95% CI | Δ tokens | Δ % | 95% CI |
|---|---|---|---|---|---|---|---|---|---|
| or-deepseek | no_delegation | baseline | 42 | 42 | +2.4 | -7 to +12 | +4,035 | +2% | -112,209 to +159,592 |
| or-deepseek | window_16k | baseline | 42 | 42 | -9.5 | -19 to -2 | +1,867 | +1% | -89,837 to +95,365 |
| or-deepseek | window_64k | baseline | 42 | 42 | +2.4 | -7 to +12 | +72,573 | +44% | -14,822 to +193,191 |

## Prefix stability

The share of each request that matches the one before it, as a one-slot prefix cache would see it. First calls aren't included. `Breaks` names the role of the first message that changed.

| Model | Arm | Calls | Mean LCP ratio | Prefix intact | Tools changed | Breaks |
|---|---|---|---|---|---|---|
| or-deepseek | baseline | 614 | 91% | 92% | 2 | tool 44, system 2, assistant 2, user 1 |
| or-deepseek | no_delegation | 612 | 92% | 90% | 1 | tool 44, assistant 14, system 3, user 1 |
| or-deepseek | window_16k | 886 | 78% | 57% | 4 | tool 334, user 30, assistant 15, system 6 |
| or-deepseek | window_64k | 607 | 94% | 100% | 2 | system 1, tool 1 |

## Elision regret

How often the model asked again for an output that had left its context. The rate is regrets per stubbed output.

| Model | Arm | Runs | Stubbed outputs | Regrets | Regret rate | Per run | Runs with a regret |
|---|---|---|---|---|---|---|---|
| or-deepseek | baseline | 42 | 147 | 15 | 10% | 0.36 | 3 |
| or-deepseek | no_delegation | 42 | 121 | 37 | 31% | 0.88 | 3 |
| or-deepseek | window_16k | 42 | 492 | 105 | 21% | 2.50 | 5 |
| or-deepseek | window_64k | 42 | 26 | 3 | 12% | 0.07 | 1 |

## Pass rate by category

| Model | Arm | coding | devops | long |
|---|---|---|---|---|
| or-deepseek | baseline | 81% | 72% | 100% |
| or-deepseek | no_delegation | 88% | 78% | 88% |
| or-deepseek | window_16k | 81% | 72% | 50% |
| or-deepseek | window_64k | 94% | 78% | 75% |

No plots: matplotlib isn't installed, or there was nothing to draw.
