# Benchmark report

42 runs of 42 tasks, 1 arms, 1 model(s): 21 pass, 21 fail, 0 timeout, 0 error, 0 skipped.

## Read this first

- The server reported no cached tokens, so the cached columns are empty. The prefix table comes from the requests and still holds.

## Pass rate and cost

`Counted` leaves out skipped and error runs. The interval is 95%, by resampling whole tasks. Token and time columns are means per counted run, with the median after the slash.

| Model | Arm | Window | Counted | Pass rate | 95% CI | Prompt tokens | Completion | Cached | Cached share | Calls | Steps | Wall s | Model s | Tool s | Tokens per pass |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| diffusion | baseline | 16,384 | 42 | 50% | 33%–64% | 74,984 / 37,142 | 4,457 / 1,813 | – / – | – | 15.2 / 10.0 | 12.3 / 9.0 | 31.8 / 15.3 | 29.7 / 12.9 | 0.7 / 0.1 | 158,882 |

## How runs ended

| Model | Arm | Window | Timeouts | Errors | Skipped | End reasons |
|---|---|---|---|---|---|---|
| diffusion | baseline | 16,384 | 0 | 0 | 0 | final_answer 41, stuck_guard 1 |

## Against the control

Each arm minus its control on the same task and repeat. An interval that includes 0 doesn't show a difference.

(no data)

## Prefix stability

The share of each request that matches the one before it, as a one-slot prefix cache would see it. First calls aren't included. `Breaks` names the role of the first message that changed.

| Model | Arm | Calls | Mean LCP ratio | Prefix intact | Tools changed | Breaks |
|---|---|---|---|---|---|---|
| diffusion | baseline | 586 | 88% | 91% | 4 | tool 17, assistant 15, system 12, user 9 |

## Elision regret

How often the model asked again for an output that had left its context. The rate is regrets per stubbed output.

| Model | Arm | Runs | Stubbed outputs | Regrets | Regret rate | Per run | Runs with a regret |
|---|---|---|---|---|---|---|---|
| diffusion | baseline | 42 | 74 | 25 | 34% | 0.60 | 5 |

## Pass rate by category

| Model | Arm | coding | devops | long |
|---|---|---|---|---|
| diffusion | baseline | 56% | 61% | 12% |

No plots: matplotlib isn't installed, or there was nothing to draw.
