# Benchmark report

42 runs of 42 tasks, 1 arms, 1 model(s): 13 pass, 28 fail, 0 timeout, 1 error, 0 skipped.

## Read this first

- diffusion: 1 run(s) ended in `error` and aren't in the pass rates (most in `baseline`, 2%).
- 4 model call(s) have estimated tokens: 4 finished without the server sending usage. Where the server did report, it counted (median, against the estimate): prompt -8%, completion +10%.
- The server reported no cached tokens, so the cached columns are empty. The prefix table comes from the requests and still holds.

## Pass rate and cost

`Counted` leaves out skipped and error runs. The interval is 95%, by resampling whole tasks. Token and time columns are means per counted run, with the median after the slash.

| Model | Arm | Window | Counted | Pass rate | 95% CI | Prompt tokens | Completion | Cached | Cached share | Calls | Steps | Wall s | Model s | Tool s | Tokens per pass |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| diffusion | baseline | 16,384 | 41 | 32% | 17%–46% | 44,381 / 36,292 | 2,550 / 1,268 | – / – | – | 11.4 / 9.0 | 8.9 / 8.0 | 19.8 / 11.6 | 17.9 / 9.5 | 0.4 / 0.0 | 148,012 |

## How runs ended

| Model | Arm | Window | Timeouts | Errors | Skipped | End reasons |
|---|---|---|---|---|---|---|
| diffusion | baseline | 16,384 | 0 | 1 | 0 | final_answer 39, stuck_guard 2 |

## Against the control

Each arm minus its control on the same task and repeat. An interval that includes 0 doesn't show a difference.

(no data)

## Prefix stability

The share of each request that matches the one before it, as a one-slot prefix cache would see it. First calls aren't included. `Breaks` names the role of the first message that changed.

| Model | Arm | Calls | Mean LCP ratio | Prefix intact | Tools changed | Breaks |
|---|---|---|---|---|---|---|
| diffusion | baseline | 417 | 92% | 97% | 2 | system 5, assistant 5, tool 2, user 1 |

## Elision regret

How often the model asked again for an output that had left its context. The rate is regrets per stubbed output.

| Model | Arm | Runs | Stubbed outputs | Regrets | Regret rate | Per run | Runs with a regret |
|---|---|---|---|---|---|---|---|
| diffusion | baseline | 41 | 14 | 7 | 50% | 0.17 | 2 |

## Pass rate by category

| Model | Arm | coding | devops | long |
|---|---|---|---|---|
| diffusion | baseline | 31% | 44% | 0% |

No plots: matplotlib isn't installed, or there was nothing to draw.
