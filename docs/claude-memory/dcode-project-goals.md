---
name: dcode-project-goals
description: "Dcode (ex code-one) goals — air-gapped coding agent for ≤32K open models, CLI + localhost web UI, phased roadmap"
metadata:
  node_type: memory
  type: project
  originSessionId: 8ea51d4c-aca8-475a-be52-47f40c3dac22
  modified: 2026-12-02T12:00:00.000Z
---

Dcode (renamed from code-one on 2026-10-03, Phase 1) is a coding agent mostly used in air-gapped environments against open-source models with ≤32K context.

Status 2026-10-05: v0.3.1 released on dev (Phase 2 = artifacts done); full docs in repo `docs/` + `CLAUDE.md`; user wanted v1.0.0, Claude recommended 1.0.0-rc.1 + Linux/local-model validation first (user: "don't build it yet").

2026-10-07: user asked to push everything to continue on another device — main fast-forwarded to dev and pushed with dev, tags v0.3.0/v0.3.1, a macOS arm64 binary in `builds/`, and these memory files in `docs/claude-memory/` (restore steps in its README).

Phase 3 (2026-10-05, on main and dev, still unreleased as a version — binary reports 0.3.1): user picked Tier 1+2 of an opencode comparison — post-edit checks, @file mentions, todo checklist, /init, helper model, custom helpers (.dcode/agents) + @name, custom commands (.dcode/commands), allow/ask/deny rules, hooks, ask_user. Tier 3–4 ideas are in docs/roadmap.md backlog.

Status 2026-10-09: v0.5.0 released (commit 1da2edc "Release 0.5.0"); main == dev == origin. Work continues on the Linux bastion host `data-gpu-cluster-n4-gpu1` (Ubuntu 24.04, Python 3.12.3, docker + kubectl), repo at ~/dev/Dcode. That host reaches a k8s cluster serving models with vLLM (namespace `vllm`), so the roadmap's "real local model" check could be done there. See ~/CLAUDE.md for the cluster.

2026-10-13: released as v0.6.0 (commit 3f9b373 on local `dev`, tag v0.6.0, packages in builds/linux-amd64; pushed on request the same day: origin/dev == origin/main == 3f9b373, tag v0.6.0 on GitHub). It also holds two fixes from real use: edit_file accepting the copied space after `N|`, and stopping a model that repeats a failing call. Note: `.gitignore` excludes *.deb and *.vsix, so release packages in builds/ need `git add -f`.

2026-10-09, built on local `dev`: more than one model (`dcode/models.py`). The owner's choices: a router sends a task to a better "reasoning" model when it needs reasoning (decided per task); planning stays on the main model. Profiles can have their own server URL because each vLLM deployment is one model. First real-model test done the same day: gemma4:31b (main, cluster NodePort 31000) + diffusiongemma-26B-A4B-it (reasoning, :31002), both 16K. Routing, edits, plan mode and helpers worked; one bug found and fixed (edit_file and the space after `N|`). Measured gemma4 at ~7 tok/s vs diffusiongemma ~240 tok/s on that cluster. Test setup lived in a throwaway DCODE_HOME; the owner's real ~/.dcode is not configured yet.

Phase 4 (2026-10-08, released as 0.5.0): the owner said "going for phase 3" after 0.4.0 shipped; asked what was meant, they chose Tier 3 and Tier 4 of the opencode comparison. Built: `!command`, `/editor`, `/thinking`, `/details`, `/notify`, `/redo`, `/sessions` + `--continue`/`--resume`, export/import, `dcode stats`, helper sessions in the web UI, MCP stdio servers with a names-only tool index, `dcode attach`, `/api/openapi.json`, `dcode acp` (Zed), a VS Code extension, and `.rpm`/tarball/Docker packages from a glibc-2.28 binary (`make packages`). Not yet run in a real Zed or VS Code, nor with a real local model. My interpretation: when the owner names a phase that is already done, ask which work they mean rather than guess.

2026-11-19: the owner said they had validated the three earlier phases themselves ("i pass all the 3 phase") and asked for one more feature, then UI refinement, docs and a 1.0.0 build. Built on local `dev`: the Jira watcher (`dcode/jira.py`; new issues → read-only plan → subtasks in Jira → work only on the owner's go: UI, `/jira go`, or a `dcode go` comment from their own account), one design system for both web UIs (`theme.SCALE`), version 1.0.0. Jira was tested only against an in-process stand-in: the owner tests it against their real Jira and will report back.

Status 2026-12-02: v1.0.0 is built and tagged on local `dev` only, **nothing pushed** (origin has v0.8.0 = b04e2bc; dev is 28 commits ahead; pushing dev/main/the tag is the owner's call). After the release the owner reported finished commands collapsing to titles in the web UI; fixed (ee05b27) and the 1.0.0 packages were rebuilt the same version (94aecdc; tag `v1.0.0` moved there with `-f`, safe because it was never pushed). `make bundle` (9c8d8db) makes one offline tar of every package + installer + guide + checksums: `dist/dcode-1.0.0-bundle-linux-x86_64.tar`. Installed on the bastion: `/usr/bin/dcode` 1.0.0 from the .deb and the VS Code extension `dcode.dcode@1.0.0` in VS Code Server. `DCODE_SPEC.md` in the repo root (a spec checked against the code) stays uncommitted on purpose. Open: the owner's real-Jira test results.

Phase 1 asks (delivered 2026-10-03): rename to Dcode, blue theme, small-context performance, sub-agents/multi-agent, memory architecture, localhost web UI per user that controls live sessions (URL printed in CLI, hub stops when last session exits, history persists), CLI and UI share one design system.

**Why:** targets have no internet — no CDNs, no new pip deps, stdlib HTTP only.
**How to apply:** keep web assets self-contained, prefer stdlib, keep prompt/tool-schema tokens lean, and expect later phases ("PHASE 2", …) to build on engine/session/server split. See [[macos-editable-install-hidden-pth]].
